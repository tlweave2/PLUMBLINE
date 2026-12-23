import { enqueueJob, jobLabel, buildPlanAnswers, lockPlanRun, activeJob, activeRun, createDbStore, saveRunMeta, validateUploads, saveUpload, uploadPath, startDecisionChange } from "@onplan/server";
import { normaliseIntake, type IntakeForm } from "@onplan/planner";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { githubFor } from "../../../../../lib/services";
import { rateLimit } from "../../../../../lib/ratelimit";
import { formRoute, userMessage } from "../../../../../lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PHASE: Record<string, string> = { "intent-answer": "intent_answer", answer: "answer", "preview-answer": "preview_answer" };

export const POST = formRoute(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const { team, user } = m;
  const hub = await getHub();
  const back = (msg: string, err = false) => redirect(`/dashboard/${id}/plan?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req);
  const contentType = req.headers.get("content-type") ?? "";
  let f: URLSearchParams;
  let files: File[] = [];
  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData();
    f = new URLSearchParams();
    for (const [k, v] of fd.entries()) {
      if (typeof v === "string") f.append(k, v);
      else if (k === "images" && v.size > 0) files.push(v as File);
    }
  } else {
    f = new URLSearchParams(await req.text());
  }
  const step = f.get("step") ?? "";
  try {
    if (step === "start") {
      if (!process.env.ANTHROPIC_API_KEY) return back("AI plan generation needs ANTHROPIC_API_KEY on the server.", true);
      const idea = (f.get("idea") ?? "").trim();
      const useRepo = f.get("use_repo") === "1";
      if (!idea && !useRepo) return back("Write the idea first.", true);
      if (useRepo && !team.repo) return back("Link a GitHub repo first.", true);
      if (await activeJob(hub, id)) return back("A plan step is already running for this project.", true);
      const intake: IntakeForm = normaliseIntake({
        users: { who: f.get("users_who") ?? "", howMany: f.get("users_how_many") ?? "", technical: f.get("users_technical") ?? "" },
        mustHave: f.get("must_have") ?? "",
        mustNotHave: f.get("must_not_have") ?? "",
        stack: { language: f.get("stack_language") ?? "", framework: f.get("stack_framework") ?? "", database: f.get("stack_database") ?? "" },
        hosting: f.get("hosting") ?? "",
        budget: { hostingPerMonth: f.get("budget_hosting") ?? "", aiPerMonth: f.get("budget_ai") ?? "" },
        look: { references: f.get("look_references") ?? "", images: [] },
      });
      let uploads: Awaited<ReturnType<typeof validateUploads>>["accepted"] = [];
      if (files.length) {
        if (!rateLimit(`plan-upload:${id}`, 10, 60_000)) return back("Too many image uploads. Try again later.", true);
        const checked = await validateUploads(hub, id, await Promise.all(files.map(async (file) => ({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }))));
        if (checked.errors.length) return back(checked.errors.join(" "), true);
        uploads = checked.accepted;
      }
      const store = await createDbStore(hub.db, id);
      try {
        for (const u of uploads) await saveUpload(hub, id, store.runId, u);
        intake.look.images = uploads.map((u) => uploadPath(u.sha256));
        const job = await enqueueJob(hub, id, "plan-run", { start: true, runId: store.runId, idea, useRepo, intake });
        return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
      } catch (e) {
        await saveRunMeta(hub.db, id, store.runId, { phase: "intent", round: 0, spentUsd: 0, status: "archived" }).catch(() => {});
        throw e;
      }
    }
    if (step === "intent-answer" || step === "answer" || step === "preview-answer") {
      const phase = PHASE[step];
      const values: Record<string, string> = {};
      if (step === "intent-answer") {
        const ids = new Set<string>();
        for (const k of f.keys()) {
          const mm = /^intent_([A-Za-z0-9]+)_(ok|text)$/.exec(k);
          if (mm) ids.add(mm[1]);
        }
        for (const cid of ids) {
          const ok = f.get(`intent_${cid}_ok`) === "1";
          const text = (f.get(`intent_${cid}_text`) ?? "").trim();
          values[cid] = ok ? "ok" : text;
        }
      } else if (step === "preview-answer") {
        for (const [k, v] of f.entries()) {
          if (k.startsWith("preview_")) values[k.slice(8)] = v.trim();
        }
      } else {
        const ids = new Set<string>();
        for (const k of f.keys()) {
          if (k.startsWith("dismiss_")) ids.add(k.slice(8));
          else if (k.startsWith("accept_")) ids.add(k.slice(7));
          else if (k.startsWith("answer_")) ids.add(k.slice(7).replace(/_text$/, ""));
        }
        for (const cid of ids) {
          if (f.get(`dismiss_${cid}`) === "1") values[cid] = "dismiss";
          else if (f.get(`accept_${cid}`) === "accept") values[cid] = "accept";
          else {
            const text = (f.get(`answer_${cid}_text`) ?? "").trim();
            const direct = (f.get(`answer_${cid}`) ?? "").trim();
            values[cid] = text || direct;
          }
        }
      }
      const built = await buildPlanAnswers(hub, id, phase, values, { acceptAllOther: f.get("accept_all_other") === "1" });
      if (built.errors.length) return back(`Not sent yet. Still to answer: ${built.errors.map((e) => e.replace(/\.$/, "")).join("; ")}.`, true);
      const job = await enqueueJob(hub, id, "plan-apply", { phase, text: built.text });
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
    }
    if (step === "resume") {
      if (await activeJob(hub, id)) return back("A plan step is already running for this project.", true);
      const job = await enqueueJob(hub, id, "plan-run", {});
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
    }
    if (step === "start-over") {
      if (await activeJob(hub, id)) return back("Wait for the running step to finish, then start over.", true);
      const run = await activeRun(hub.db, id);
      if (run) await saveRunMeta(hub.db, id, run.id, { phase: run.phase, round: run.round, spentUsd: run.spentUsd, status: "archived" });
      return back("Ready for a new plan. The old run is kept but no longer shown.");
    }
    if (step === "change-decision") {
      await startDecisionChange(hub, team, user.id, (f.get("decision_id") ?? "").trim(), f.get("new_decision") ?? "", f.get("why") ?? "", { github: githubFor(team) });
      const job = await enqueueJob(hub, id, "plan-run", { adopted: true });
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
    }
    if (step === "lock") {
      const r = await lockPlanRun(hub, id, githubFor(team), { stopHook: f.get("stop_hook") === "1" });
      return back(r.message);
    }
    return back("This plan used the old workflow. Start a new run.", true);
  } catch (e: any) {
    return back(userMessage(e), true);
  }
});
