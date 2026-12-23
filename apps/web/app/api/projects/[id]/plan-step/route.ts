import { enqueueJob, jobLabel, buildPlanAnswers, lockPlanRun, activeJob, activeRun, saveRunMeta, startDecisionChange } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { githubFor } from "../../../../../lib/services";
import { readPlanForm, startPlan } from "../../../../../lib/startplan";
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
  const back = (msg: string, err = false) => redirect(`/p/${id}?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req);
  const { f, files } = await readPlanForm(req);
  const step = f.get("step") ?? "";
  try {
    if (step === "start") {
      const job = await startPlan(hub, team, { idea: (f.get("idea") ?? "").trim(), useRepo: f.get("use_repo") === "1", f, files });
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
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
