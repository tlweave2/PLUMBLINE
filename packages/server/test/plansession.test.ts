import test, { after } from "node:test";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, runPlanStep, loadPlanSession, savePlanSession, intakeForTeam, handleGithubWebhook, lessonsForUser, markPlanLockMerged, olderPlanMerged, createDbStore, lockPlan, activeRun, DbStore, type GithubApi, type Llm } from "../src/index.js";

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

test("intakeForTeam reads the linked repo snapshot", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Web", "acme/web");
  const gh = {
    async getRepoSnapshot() { return { tree: ["index.html"], files: {}, commits: [] }; },
  } as unknown as GithubApi;
  const qs = await intakeForTeam(hub, team, "", gh);
  assert.ok(qs.some((q) => q.id === "accessibility"));
});

test("lock is refused before checked, opens one PR with the plan files and the workflow, and numbers later locks", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Lock", "acme/lock");
  await hub.setInstallation(team.id, 7);
  const docs = { "AGENTS.md": "# A\n", "CLAUDE.md": "@AGENTS.md\n", "SPEC.md": "# S\n", "BUILD_STEPS.md": "# B\n", "DECISIONS.md": "# D\n", "PROGRESS.md": "# P\n" };
  await savePlanSession(hub, team.id, { state: "deciding", docs });
  await assert.rejects(() => runPlanStep(hub, team.id, "lock", {}, {}), /Check the plan before locking/);
  await savePlanSession(hub, team.id, { state: "checked" });
  const calls: { title: string; files: Record<string, string | null> }[] = [];
  const gh = { async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>, title: string) { calls.push({ title, files }); return "https://github.com/acme/lock/pull/1"; } } as unknown as GithubApi;
  const r = await runPlanStep(hub, team.id, "lock", {}, { github: gh });
  assert.equal(r.state, "checked");
  assert.match(r.message, /stays unlocked until the pull request is merged/);
  assert.equal(calls[0].title, "Plan: lock");
  assert.deepEqual(Object.keys(calls[0].files).sort(), [".github/workflows/onplan.yml", "ACCEPTANCE.md", "AGENTS.md", "BUILD_STEPS.md", "CLAUDE.md", "DECISIONS.md", "PROGRESS.md", "SPEC.md"]);
  assert.match(String(calls[0].files[".github/workflows/onplan.yml"]), /onplan plan check/);
  assert.doesNotMatch(String(calls[0].files[".github/workflows/onplan.yml"]), /ONPLAN_TOKEN/);
  const rows = await hub.db.query(`select version, pr_url from plan_locks where team_id = $1 order by id`, [team.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].version, 1);
  assert.equal(await markPlanLockMerged(hub, team.id, "https://github.com/acme/lock/pull/other"), false);
  assert.equal(await markPlanLockMerged(hub, team.id, "https://github.com/acme/lock/pull/1"), true);
  assert.equal((await loadPlanSession(hub, team.id))!.state, "locked");
  await savePlanSession(hub, team.id, { state: "checked" });
  const r2 = await runPlanStep(hub, team.id, "lock", {}, { github: gh });
  assert.equal(r2.state, "checked");
  assert.equal(calls[1].title, "Plan: update 1");
});

test("lock without write access keeps the docs and says why it cannot open a PR", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("NoApp", "acme/noapp");
  await savePlanSession(hub, team.id, { state: "checked", docs: { "SPEC.md": "# S\n" } });
  const r = await runPlanStep(hub, team.id, "lock", {}, {});
  assert.equal(r.state, "checked");
  assert.match(r.message, /Cannot open a pull request/);
  assert.equal(r.docs["SPEC.md"], "# S\n");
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

test("a drift flag that cites a decision starts a replan run with the choice as an item", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Drift", "acme/drift");
  await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ('u_drift','d@example.com','x','2026-12-01T00:00:00Z')`);
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ('u_drift', $1, 'owner')`, [team.id]);
  const PLAN = "# Demo\n\n## Goal\n\nx\n\n## Milestones\n\n- [ ] **M1** A — owner: x\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite — because simple.\n\n## Out of scope\n\n- Login\n\n## Open questions\n\n## Agent log\n";
  await hub.pushPlan(team, PLAN);
  await savePlanSession(hub, team.id, { state: "locked", choices: [], buildTypes: ["web"], docs: { "SPEC.md": "# S\n", "BUILD_STEPS.md": "# B\n", "AGENTS.md": "# A\n", "DECISIONS.md": "# D\n" } });
  const gh = {
    async getFile() { return undefined; },
    async getPull() { return { title: "M1: Add Postgres", body: "", files: [{ filename: "a.ts", additions: 90, deletions: 0, patch: "+x" }] }; },
    async upsertComment() { return "1"; },
  } as unknown as GithubApi;
  const raw = JSON.stringify({ action: "opened", installation: { id: 5 }, repository: { full_name: "acme/drift" }, pull_request: { number: 3, base: { ref: "main" }, head: { sha: "a" }, user: { type: "User" } } });
  const llm: Llm = async () => '{"verdict":"contradiction","decision":"D1","confidence":"high","reason":"Adds Postgres."}';
  await handleGithubWebhook(hub, new Request("http://x", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }), { secret: "s", baseUrl: "https://x", llm, github: () => gh });
  const run = await activeRun(hub.db, team.id);
  assert.ok(run, "a replan run was created");
  assert.equal(run!.phase, "sort");
  const store = await DbStore.open(hub.db, team.id, run!.id);
  const items = JSON.parse(store.read("rounds/00/items.json"));
  assert.ok(items.some((i: any) => i.text.includes("PR #3") && i.text.includes("D1")));
  const lessons = await lessonsForUser(hub, "u_drift", ["web"]);
  assert.ok(lessons.some((l) => l.question.includes("PR #3") && l.stepTitle === "D1"));
});

test("lessons are per owner and build type, newest first, capped at 10", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  for (const u of ["u_a", "u_b"]) await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ($1,$2,'x','2026-12-01T00:00:00Z')`, [u, `${u}@example.com`]);
  const p1 = await hub.createTeam("A1", "acme/a1");
  for (let i = 1; i <= 12; i++) {
    await hub.db.query(`insert into lessons (team_id, created_at, user_id, build_types, question, step_title) values ($1,'2026-12-21T00:00:00Z','u_a','["cli"]',$2,'s')`, [p1.team.id, `Lesson ${i}`]);
  }
  const lessons = await lessonsForUser(hub, "u_a", ["cli"]);
  assert.equal(lessons.length, 10);
  assert.equal(lessons[0].question, "Lesson 12");
  assert.deepEqual(await lessonsForUser(hub, "u_a", ["mobile"]), []);
  assert.deepEqual(await lessonsForUser(hub, "u_b", ["cli"]), []);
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
