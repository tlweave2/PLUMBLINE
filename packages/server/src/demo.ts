import { randomBytes } from "node:crypto";
import type { Hub, Team } from "./hub.js";

export const DEMO_SLUG = "demo";
const REFRESH_MS = 3 * 3600_000; // keeps "recent activity" and claims looking alive; claims last 4h

const ago = (hub: Hub, h: number) => new Date(hub.now().getTime() - h * 3600_000).toISOString().replace(/\.\d+Z$/, "Z");

function samplePlan(hub: Hub): string {
  const d = hub.today();
  return `# Sample project: Todo App

## Goal

A small todo app students can host for free, with items that survive a restart.

## Milestones

- [x] **M1** List UI — owner: ana — done when: items render and can be ticked off
- [ ] **M2** Persistence — owner: ben/cursor — done when: items survive a restart
- [ ] **M3** Sharing — owner: unassigned — done when: two people can edit one list
- [ ] **M4** Deploy — owner: unassigned — done when: a public URL serves the app

## Decisions

- **D1** (${d}) Use SQLite. No external database to run or pay for.
- **D2** (${d}) Plain server-rendered pages first; no client framework until M3 needs it.

## Out of scope

- User accounts and login
- Native mobile app

## Open questions

- **Q1** [open] Should shared lists be public by link or invite-only? (raised by ben/cursor, ${d})

## Agent log

- [${ago(hub, 30)}] **ana/claude-code** M1 — Rendered the todo list and added tick-off (files: src/List.tsx, src/App.tsx)
- [${ago(hub, 6)}] **ben/cursor** M2 — Added a SQLite schema and a save function (files: src/db.ts)
- [${ago(hub, 2)}] **ben/cursor** M2 — Wired saving into the add and tick handlers (files: src/List.tsx, src/db.ts)
`;
}

/**
 * A public, read-only sample project at /t/demo so anyone can click through without signing up.
 * Nobody holds its agent token and it has no members, so it cannot be edited from outside.
 */
export async function ensureDemo(hub: Hub): Promise<Team> {
  let team = await hub.teamBySlug(DEMO_SLUG);
  const stale = team && (!team.planUpdatedAt || hub.now().getTime() - Date.parse(team.planUpdatedAt) > REFRESH_MS);
  if (team && !stale) return team;
  if (!team) team = (await hub.createTeam("Sample project: Todo App", undefined, { slug: DEMO_SLUG })).team;
  else for (const t of ["claims", "log_entries", "questions", "drift_checks", "proposals"]) await hub.db.query(`delete from ${t} where team_id = $1`, [team.id]);
  await hub.db.query(`update teams set plan_md = '' where id = $1`, [team.id]);
  await hub.pushPlan((await hub.teamById(team.id))!, samplePlan(hub));
  team = (await hub.teamById(team.id))!;
  await hub.claim(team, "M2", "ben/cursor", "claim");
  const flag = (n: number, title: string, verdict: string, decision: string, reason: string, hoursAgo: number) =>
    hub.db.query(
      `insert into drift_checks (team_id, repo, pr_number, title, verdict, decision, confidence, reason, rating_token, created_at) values ($1,$2,$3,$4,$5,$6,'high',$7,$8,$9)`,
      [team!.id, "acme/todo-app", n, title, verdict, decision, reason, randomBytes(12).toString("base64url"), ago(hub, hoursAgo)],
    );
  await flag(7, "Add user login with email and password", "out_of_scope", "Out of scope", "The plan lists user accounts and login as out of scope. If that changed, record a decision first.", 5);
  await flag(6, "Persist items in SQLite", "ok", "", "Matches M2 and decision D1.", 8);
  return team;
}
