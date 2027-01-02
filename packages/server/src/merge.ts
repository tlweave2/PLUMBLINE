import type { Plan } from "@onplan/core";
import type { Hub, Team } from "./hub.js";
import { milestoneFromTitle, type PrInfo } from "./drift.js";

/** After a merge: log it, so the project page and get_plan show it. The title names the milestone ("M2: ..."). */
export async function handleMerged(hub: Hub, team: Team, plan: Plan, pr: PrInfo, number: number): Promise<{ logged: boolean }> {
  const marker = `Merged PR #${number}:`;
  const dup = await hub.db.query(`select 1 from log_entries where team_id = $1 and summary like $2`, [team.id, `${marker}%`]);
  if (dup.length) return { logged: false }; // GitHub redelivered the webhook
  const named = milestoneFromTitle(pr.title);
  const milestone = plan.milestones.find((m) => m.id === named)?.id;
  await hub.insertLog(team.id, {
    time: hub.now().toISOString().replace(/\.\d+Z$/, "Z"),
    author: `${pr.author ?? "unknown"}/github`,
    milestone,
    summary: `${marker} ${pr.title.slice(0, 200)}`,
    files: pr.files.slice(0, 20).map((f) => f.filename),
  });
  await hub.event(team.id, "log_change", { author: "github", milestone: milestone ?? null });
  return { logged: true };
}
