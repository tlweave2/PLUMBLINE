import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, runPlanStep, loadPlanSession, savePlanSession, intakeForTeam, type GithubApi, type Llm } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("saving intake stores answers and marks untouched defaults with source default", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("CLI", "acme/cli");
  const r = await runPlanStep(hub, team.id, "intake", { description: "a command-line tool", answers: { purpose: "A useful CLI", hosting: "changed hosting" } });
  assert.equal(r.state, "intake");
  assert.ok(r.questions && r.questions.length > 0);
  const session = (await loadPlanSession(hub, team.id))!;
  assert.deepEqual(session.answers.purpose, { value: "A useful CLI", source: "user" });
  assert.deepEqual(session.answers.hosting, { value: "changed hosting", source: "user" });
  assert.equal(session.answers.agents_never.source, "default");
  assert.match(session.answers.agents_never.value, /Never publish/);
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

test("check returns to deciding with gaps saved, and passes when the stranger read is clean", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Check", "acme/check");
  const docs = {
    "AGENTS.md": "# Agents\n\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\n\n## Commands\n- `npm test`\n- One test: `node --test a.test.ts`\n- Build: `npm run build`\n- Lint: `npm run lint`\n\n## Done means\n- tests pass\n\n## Never\n- no secrets\n",
    "CLAUDE.md": "@AGENTS.md\n",
    "SPEC.md": "# Spec\n\nLast reviewed: 2026-12-21\n\n## Purpose\n\nA useful product that helps people every day and is explained in enough clear words for anyone to understand and use it.\n\n## Requirements\n\n- **R1** Works — check: `a.test.ts`.\n\n## Out of scope\n\n- None\n\n## Decisions\n\n- **D1** (2026-12-21) Plain — because simple.\n\n## Tech stack\n\n- Node. Hosting and deploy target: Coolify.\n",
    "BUILD_STEPS.md": "# Steps\n\n## Step 1: A\n- **Goal:** a\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** `src/a.ts`\n- **Interfaces:** `a(): void`\n- **Do:** do it\n- **Check:** `npm test`\n- **Tests:** `a.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n",
    "PROGRESS.md": "# Progress\n\nLast updated: 2026-12-21\n\n## Steps\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | not started | | | 2026-12-21 |\n",
  };
  await savePlanSession(hub, team.id, { state: "deciding", docs });
  const gapLlm: Llm = async () => JSON.stringify({ could_build: false, gaps: [{ where: "SPEC.md", missing: "Which database?" }] });
  const r1 = await runPlanStep(hub, team.id, "check", {}, { llm: gapLlm });
  assert.equal(r1.state, "deciding");
  const s1 = (await loadPlanSession(hub, team.id))!;
  assert.equal(s1.gaps.length, 1);
  const okLlm: Llm = async () => JSON.stringify({ could_build: true, gaps: [] });
  const r2 = await runPlanStep(hub, team.id, "check", {}, { llm: okLlm });
  assert.equal(r2.state, "checked");
  assert.equal((await loadPlanSession(hub, team.id))!.gaps.length, 0);
});

test("lock is refused before checked, opens one PR with seven files, and numbers later locks", async () => {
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
  assert.equal(r.state, "locked");
  assert.equal(calls[0].title, "Plan: lock");
  assert.deepEqual(Object.keys(calls[0].files).sort(), ["ACCEPTANCE.md", "AGENTS.md", "BUILD_STEPS.md", "CLAUDE.md", "DECISIONS.md", "PROGRESS.md", "SPEC.md"]);
  const rows = await hub.db.query(`select version, pr_url from plan_locks where team_id = $1 order by id`, [team.id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].version, 1);
  await savePlanSession(hub, team.id, { state: "checked" });
  await runPlanStep(hub, team.id, "lock", {}, { github: gh });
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
