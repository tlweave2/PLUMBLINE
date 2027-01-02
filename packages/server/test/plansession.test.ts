import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, loadPlanSession, savePlanSession, markPlanLockMerged, olderPlanMerged, createDbStore, lockPlan, activeRun, DbStore, type GithubApi } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("plan sessions round-trip their answers, docs and state", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Session", "acme/session");
  await savePlanSession(hub, team.id, { state: "deciding", docs: { "SPEC.md": "# S\n" } });
  const s = (await loadPlanSession(hub, team.id))!;
  assert.equal(s.state, "deciding");
  assert.equal(s.docs["SPEC.md"], "# S\n");
});

test("lock opens one PR with the plan files and the workflow, and numbers later locks", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Lock", "acme/lock");
  await hub.setInstallation(team.id, 7);
  const docs = { "AGENTS.md": "# A\n", "CLAUDE.md": "@AGENTS.md\n", "SPEC.md": "# S\n", "BUILD_STEPS.md": "# B\n", "DECISIONS.md": "# D\n", "PROGRESS.md": "# P\n" };
  await savePlanSession(hub, team.id, { state: "checked", docs });
  const calls: { title: string; files: Record<string, string | null> }[] = [];
  const gh = { async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>, title: string) { calls.push({ title, files }); return "https://github.com/acme/lock/pull/1"; }, async getFile() { return undefined; } } as unknown as GithubApi;
  const r = await lockPlan(team.id, docs, { hub, github: gh, base: "main" });
  assert.equal(r.committed, false);
  assert.equal(calls[0].title, "Plan: lock");
  assert.deepEqual(Object.keys(calls[0].files).sort(), [".github/workflows/onplan.yml", "AGENTS.md", "BUILD_STEPS.md", "CLAUDE.md", "DECISIONS.md", "PROGRESS.md", "SPEC.md"]);
  assert.match(String(calls[0].files[".github/workflows/onplan.yml"]), /onplan plan check/);
  assert.doesNotMatch(String(calls[0].files[".github/workflows/onplan.yml"]), /ONPLAN_TOKEN/);
  const rows = await hub.db.query(`select version, pr_url from plan_locks where team_id = $1 order by id`, [team.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].version, 1);
  assert.equal(await markPlanLockMerged(hub, team.id, "https://github.com/acme/lock/pull/other"), false);
  assert.equal(await markPlanLockMerged(hub, team.id, "https://github.com/acme/lock/pull/1"), true);
  assert.equal((await loadPlanSession(hub, team.id))!.state, "locked");
  const r2 = await lockPlan(team.id, docs, { hub, github: gh, base: "main" });
  assert.equal(r2.version, 2);
  assert.equal(calls[1].title, "Plan: update 1");
});

test("lock without write access says why it cannot open a PR", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("NoApp", "acme/noapp");
  await assert.rejects(() => lockPlan(team.id, { "SPEC.md": "# S\n" }, { hub }), /Needs Contents: write/);
});

test("get_plan extras start with the not-locked warning until the plan is locked", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Warn", "acme/warn");
  await hub.pushPlan(team, "# Demo\n\n## Milestones\n\n- [ ] **M1** A — owner: x\n\n## Decisions\n\n- **D1** (2026-12-01) X — because y.\n");
  const fresh = (await hub.teamById(team.id))!;
  const plan = (await hub.merged(fresh)).plan;
  await savePlanSession(hub, team.id, { state: "deciding" });
  assert.match(await hub.extras(fresh, plan), /^Plan not locked: don't start building yet\./);
  await savePlanSession(hub, team.id, { state: "locked" });
  assert.doesNotMatch(await hub.extras(fresh, plan), /^Plan not locked/);
});

test("lockPlan numbers updates from existing locks", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Numbered", "acme/numbered");
  const titles: string[] = [];
  const gh = { async proposeFilesPr(_r: string, _b: string, _f: any, title: string) { titles.push(title); return "https://github.com/acme/numbered/pull/2"; } } as unknown as GithubApi;
  await hub.db.query(`insert into plan_locks (team_id, created_at, version, pr_url) values ($1,'2026-12-21T00:00:00Z',1,'https://github.com/acme/numbered/pull/1')`, [team.id]);
  const r = await lockPlan(team.id, { "SPEC.md": "# S\n" }, { hub, github: gh });
  assert.match(r.prUrl, /pull\/2/);
  assert.deepEqual(titles, ["Plan: update 1"]);
});

test("only the newest plan pull request locks the plan; merging an older one is recorded and changes nothing", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Stale", "acme/stale");
  await savePlanSession(hub, team.id, { state: "checked" });
  let n = 0;
  const github = { async proposeFilesPr() { return `https://github.com/acme/stale/pull/${++n}`; } } as unknown as GithubApi;
  const state = async () => (await loadPlanSession(hub, team.id))!.state;
  const url = (i: number) => `https://github.com/acme/stale/pull/${i}`;
  await lockPlan(team.id, {}, { hub, github });
  await lockPlan(team.id, {}, { hub, github });
  assert.equal(await markPlanLockMerged(hub, team.id, url(1)), false);
  assert.equal(await state(), "checked");
  assert.equal(await olderPlanMerged(hub, team.id), url(1));
  assert.equal(await markPlanLockMerged(hub, team.id, "https://github.com/acme/stale/pull/99"), false, "someone else's pull request");
  assert.equal(await olderPlanMerged(hub, team.id), url(1));
  assert.equal(await markPlanLockMerged(hub, team.id, url(2)), true);
  assert.equal(await state(), "locked");
  assert.equal(await olderPlanMerged(hub, team.id), undefined, "nothing to say once the current plan is locked");

  // The newest pull request can be out of date too: the plan was changed (a new run) after it was opened.
  await savePlanSession(hub, team.id, { state: "checked" });
  const newRun = async () => { await createDbStore(db, team.id); return (await activeRun(db, team.id))!.id; };
  const one = await newRun();
  await lockPlan(team.id, {}, { hub, github, runId: one });
  const two = await newRun();
  assert.equal(await markPlanLockMerged(hub, team.id, url(3)), false);
  assert.equal(await state(), "checked");
  assert.equal(await olderPlanMerged(hub, team.id), url(3));
  await lockPlan(team.id, {}, { hub, github, runId: two });
  assert.equal(await markPlanLockMerged(hub, team.id, url(4)), true);
  assert.equal(await state(), "locked");
});
