import { createPrivateRepo, finalPlanFiles, giveAppAccess, githubLogin, githubToken, parseRepoInput, RepoRefused, submitTask, enqueueJob, jobLabel, buildPlanAnswers, lockPlanRun, activeJob, activeRun, saveRunMeta, startDecisionChange, ANSWER_PHASE, isAnswerStep, readAnswerForm } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect, sessionSecret } from "../../../../../lib/auth";
import { appDeps, connectApp, githubFor } from "../../../../../lib/services";
import { readPlanForm, startPlan } from "../../../../../lib/startplan";
import { rateLimit } from "../../../../../lib/ratelimit";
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
  /** Save the plan in the repo. */
  const lock = async (before = "") => {
    const github = githubFor(await hub.teamById(id));
    const r = await lockPlanRun(hub, id, github, { stopHook: f.get("stop_hook") === "1" });
    return redirect(`/p/${id}?msg=${encodeURIComponent(before + r.message)}`, req);
  };
  try {
    if (step === "start") {
      const job = await startPlan(hub, team, { idea: (f.get("idea") ?? "").trim(), useRepo: f.get("use_repo") === "1", f, files });
      if (!job) return back("Your plan is started. Give the first step to your AI.");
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
    if (step === "paste") {
      const answer = (f.get("result") ?? "").trim();
      if (!answer) return back("Not sent yet. Paste your AI's whole answer first.", true);
      const r = await submitTask(hub, id, f.get("task_id") ?? "", answer, { github: githubFor(team) });
      return r.accepted ? back("Accepted. The plan moved on.") : back(`That answer wasn't accepted: ${r.errors[0].slice(0, 300)}${r.errors.length > 1 ? ` And ${r.errors.length - 1} more, listed below.` : ""}`, true);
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
      return redirect(`/p/${id}?plan=new&msg=${encodeURIComponent("Ready for a new plan. The old run is kept but no longer shown.")}`, req);
    }
    if (step === "change-decision") {
      await startDecisionChange(hub, team, user.id, (f.get("decision_id") ?? "").trim(), f.get("new_decision") ?? "", f.get("why") ?? "", { github: githubFor(team) });
      const job = await enqueueJob(hub, id, "plan-run", { adopted: true });
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
    }
    if (step === "create-repo") {
      const app = appDeps();
      const [login, token] = [await githubLogin(hub, user.id), await githubToken(hub, user.id, sessionSecret())];
      if (!app) return back("No repo created: the GitHub App is not set up on this server yet.", true);
      if (!login || !token) return back("No repo created: sign in with GitHub first.", true);
      if (team.repo) return back(`No repo created: this project already uses ${team.repo}.`, true);
      const name = (f.get("name") ?? "").trim();
      if (!/^[A-Za-z0-9._-]{1,100}$/.test(name) || /^\.+$/.test(name)) return back("No repo created: a repo name can only have letters, digits, dots, dashes and underscores.", true);
      if (!rateLimit(`newrepo:${user.id}`, 10, 3_600_000)) return back("No repo created: too many tries. Wait an hour, or create it on GitHub and pick it here.", true);
      await finalPlanFiles(hub, id); // no repo for a plan that can't be saved
      let repo;
      try {
        repo = await createPrivateRepo(app, token, name);
      } catch (e) {
        if (e instanceof RepoRefused) return redirect(`/p/${id}?name=${encodeURIComponent(name)}&err=${encodeURIComponent(e.message)}`, req);
        throw e;
      }
      await hub.setRepo(id, repo.fullName);
      try {
        const installation = await giveAppAccess(app, { userToken: token, login, repo });
        if (!installation) return back(`Created ${repo.fullName}. One step left: give onplan access to it.`);
        await hub.setInstallation(id, installation);
        return await lock(`Created ${repo.fullName}. `);
      } catch (e) {
        console.error(`[repo] ${repo.fullName}: ${e instanceof Error ? e.message : String(e)}`);
        return back(`Created ${repo.fullName}, but the plan is not saved in it yet: ${userMessage(e)}`, true);
      }
    }
    if (step === "use-repo") {
      const repo = parseRepoInput(f.get("repo") || f.get("repo_pick"));
      if (!repo) return back("No repo picked. Choose one, or type owner/name or a GitHub link.", true);
      await hub.setRepo(id, repo);
      await connectApp(hub, user.id, id, repo);
      return back(`This project now uses ${repo}.`);
    }
    if (step === "lock") return await lock();
    return back("This plan used the old workflow. Start a new run.", true);
  } catch (e: any) {
    return back(userMessage(e), true);
  }
});
