import { randomBytes } from "node:crypto";
import { parsePlan, type Llm } from "@onplan/core";
import type { Hub, Team } from "./hub.js";
import type { GithubApi } from "./github.js";
import { checkDrift } from "./drift.js";
import { meteredLlm, overBudget } from "./usage.js";

export interface FirstReport { checked: number; flagged: number; note?: string }

/**
 * The first drift report: check the repo's most recent pull requests against the new plan, so a new project
 * sees how the check behaves on its own history. Advisory and silent: it stores results but never comments on GitHub.
 */
export async function firstReport(hub: Hub, team: Team, llm: Llm, github: GithubApi, limit = 3): Promise<FirstReport> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (!fresh.repo) return { checked: 0, flagged: 0, note: "No repo linked" };
  if (!fresh.planMd.trim()) return { checked: 0, flagged: 0, note: "No plan yet" };
  if (await overBudget(hub, fresh.id)) return { checked: 0, flagged: 0, note: "AI budget reached for this month" };
  if (!github.listRecentPulls) return { checked: 0, flagged: 0, note: "GitHub client cannot list pull requests" };
  const plan = parsePlan(fresh.planMd);
  let pulls;
  try {
    pulls = await github.listRecentPulls(fresh.repo, limit + 5);
  } catch (e: any) {
    return { checked: 0, flagged: 0, note: `Could not list pull requests: ${e.message}` };
  }
  if (!pulls.length) return { checked: 0, flagged: 0, note: "No pull requests yet. The check runs on each new one." };
  const seen = new Set((await hub.db.query(`select pr_number from drift_checks where team_id = $1`, [fresh.id])).map((r: any) => Number(r.pr_number)));
  const todo = pulls.filter((x) => !seen.has(x.number)).slice(0, limit);
  const results = await Promise.all(todo.map(async (p) => {
    try {
      const pr = await github.getPull(fresh.repo!, p.number);
      const r = await checkDrift(meteredLlm(hub, fresh.id, "drift", llm), plan, pr);
      await hub.db.query(
        `insert into drift_checks (team_id, repo, pr_number, head_sha, title, verdict, decision, confidence, reason, rating_token, created_at)
         values ($1,$2,$3,null,$4,$5,$6,$7,$8,$9,$10)`,
        [fresh.id, fresh.repo, p.number, pr.title.slice(0, 200), r.verdict, r.decision, r.confidence, r.reason, randomBytes(12).toString("base64url"), hub.now().toISOString().replace(/\.\d+Z$/, "Z")],
      );
      return r.verdict !== "ok" && r.verdict !== "skipped" && r.confidence === "high" ? "flagged" : "ok";
    } catch {
      return "failed"; // advisory: skip a PR we cannot read or judge
    }
  }));
  const checked = results.filter((r) => r !== "failed").length;
  const flagged = results.filter((r) => r === "flagged").length;
  await hub.event(fresh.id, "first_report", { checked, flagged });
  return { checked, flagged };
}
