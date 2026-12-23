import { enqueueJob, jobLabel, buildPlanAnswers, lockPlanRun, activeJob, activeRun, saveRunMeta, startDecisionChange, ANSWER_PHASE, isAnswerStep, readAnswerForm } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { githubFor } from "../../../../../lib/services";
import { readPlanForm, startPlan } from "../../../../../lib/startplan";
import { formRoute, userMessage } from "../../../../../lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    if (isAnswerStep(step)) {
      const phase = ANSWER_PHASE[step];
      const a = readAnswerForm(step, f);
      if (a.error) return back(a.error, true);
      const built = await buildPlanAnswers(hub, id, phase, a.values, a);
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
