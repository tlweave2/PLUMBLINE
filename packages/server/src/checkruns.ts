import { parsePlan } from "@onplan/core";
import type { Hub } from "./hub.js";
import type { GithubApi } from "./github.js";
import { applyMilestoneResults, builtOnly, onDefaultBranch, type MilestoneResult } from "./milestones.js";

/**
 * The repo's own checks, read through the GitHub App: the workflow writes its results as annotations and GitHub tells
 * onplan when a check ends, so the repo needs no onplan token. The job names are in plan-check.yml.tmpl.
 */
export const PLAN_CHECK = "onplan plan check";
export const MILESTONE_CHECKS = "onplan milestone checks";

type Note = { level: string; title: string; message: string };

/** "M1 pass, M2 fail" in one note, and the end of the output of each failed check in its own. */
export function milestoneResults(notes: Note[]): MilestoneResult[] {
  const all = notes.find((n) => n.title === MILESTONE_CHECKS)?.message ?? "";
  return [...all.matchAll(/\b(M\d+) (pass|fail)\b/g)].map((m) => ({ milestone: m[1], passed: m[2] === "pass", outputTail: m[2] === "fail" ? (notes.find((n) => n.title === `${m[1]} failed`)?.message ?? "") : "" }));
}

/** One summary note, and a note per finding titled "<check> / <file to update>". */
export function planCheckReport(notes: Note[]): { summary: string; findings: { check: string; update: string; where: string; text: string }[] } | undefined {
  const summary = notes.find((n) => n.title === PLAN_CHECK)?.message;
  if (summary === undefined) return undefined;
  const findings = notes.filter((n) => n.title.includes(" / ")).map((n) => {
    const [check, update] = n.title.split(" / ");
    const at = n.message.indexOf(": ");
    return { check, update, where: at > 0 ? n.message.slice(0, at) : "", text: at > 0 ? n.message.slice(at + 2) : n.message };
  });
  return { summary, findings };
}

const json = (status: number, body: unknown) => Response.json(body, { status });

export async function handleCheckRun(hub: Hub, p: any, deps: { github: (installationId: number) => GithubApi }): Promise<Response> {
  const run = p.check_run;
  const name = run?.name;
  if (p.action !== "completed" || run?.app?.slug !== "github-actions" || (name !== PLAN_CHECK && name !== MILESTONE_CHECKS) || !["success", "failure"].includes(run.conclusion)) return json(200, { ignored: "check_run" });
  const repo: string | undefined = p.repository?.full_name;
  const installationId: number | undefined = p.installation?.id;
  const commit = String(run.head_sha ?? "");
  if (!repo || !installationId || !commit) return json(400, { error: "missing fields" });
  const team = await hub.teamByRepo(repo);
  if (!team) return json(200, { ignored: "no team linked to this repo" });
  if (team.installationId !== installationId) await hub.setInstallation(team.id, installationId);
  const gh = deps.github(installationId);
  try {
    // A fork can run its own copy of the workflow. GitHub lists a pull request on the run only when its branch is in this repo.
    if (name === PLAN_CHECK ? !run.pull_requests?.length : !(await onDefaultBranch(gh, repo, commit))) return json(200, { ignored: "not from this repo's own branches" });
    const notes = (await gh.getAnnotations?.(repo, Number(run.id))) ?? [];
    if (name === PLAN_CHECK) {
      const report = planCheckReport(notes);
      if (!report) return json(200, { ignored: "no report" });
      await hub.storePlanCheck(team.id, { repo, commit, ...report });
      await hub.event(team.id, "plan_check_report", { findings: report.findings.length });
      return json(200, { planCheck: true, findings: report.findings.length });
    }
    const plan = parsePlan(team.planMd);
    // Every push runs every check again: one that keeps passing is not news.
    const news = milestoneResults(notes).filter((r) => plan.milestones.some((m) => m.id === r.milestone && !(r.passed && m.done && m.checkPassed)));
    const results = await builtOnly(gh, repo, commit, plan, news);
    if (results.length) await applyMilestoneResults(hub, team, commit, results, hub.today(), "commit");
    return json(200, { milestones: results.length });
  } catch (e: any) {
    console.error(`[github] check run in ${repo}: ${String(e?.message ?? e).slice(0, 200)}`);
    await hub.event(team.id, "check_run_error", { message: String(e?.message ?? e).slice(0, 200) });
    return json(200, { error: "the check's results could not be read" });
  }
}
