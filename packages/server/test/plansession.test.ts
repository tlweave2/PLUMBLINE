import test, { after } from "node:test";
import { createHmac } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "@onplan/mcp";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, runPlanStep, loadPlanSession, savePlanSession, intakeForTeam, handleGithubWebhook, lessonsForUser, markPlanLockMerged, type GithubApi, type Llm } from "../src/index.js";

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
  assert.match(String(calls[0].files[".github/workflows/onplan.yml"]), /ONPLAN_TOKEN/);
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

test("intake keeps the description and detected build types for draft generation", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Describe", "acme/describe");
  await runPlanStep(hub, team.id, "intake", { description: "a command-line tool for notes", answers: { purpose: "A notes CLI" } });
  const session = (await loadPlanSession(hub, team.id))!;
  assert.equal(session.description, "a command-line tool for notes");
  assert.ok(session.buildTypes.includes("cli"));
  const prompts: string[] = [];
  const llm: Llm = async (_s, u) => (prompts.push(u), "{}");
  await assert.rejects(() => runPlanStep(hub, team.id, "draft", {}, { llm }), /didn't fit/);
  assert.match(prompts[0], /## buildTypes\n\ncli/);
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

const validDocs = () => ({
  "AGENTS.md": "# Agents\n\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\n\n## Commands\n- `npm test`\n- One test: `node --test a.test.ts`\n- Build: `npm run build`\n- Lint: `npm run lint`\n\n## Done means\n- tests pass\n\n## Never\n- no secrets\n",
  "CLAUDE.md": "@AGENTS.md\n",
  "SPEC.md": "# Spec\n\nLast reviewed: 2026-12-21\n\n## Purpose\n\nA useful product that helps people every day and is explained in enough clear words for anyone to understand and use it.\n\n## Requirements\n\n- **R1** Works — check: `a.test.ts`.\n\n## Out of scope\n\n- None\n\n## Decisions\n\n- **D1** (2026-12-21) Plain — because simple.\n\n## Tech stack\n\n- Node. Hosting and deploy target: Coolify.\n",
  "BUILD_STEPS.md": "# Steps\n\n## Step 1: A\n- **Goal:** a\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** `src/a.ts`\n- **Interfaces:** `a(): void`\n- **Do:** do it\n- **Check:** `npm test`\n- **Tests:** `a.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n",
  "PROGRESS.md": "# Progress\n\nLast updated: 2026-12-21\n\n## Steps\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | not started | | | 2026-12-21 |\n",
});

test("raise_question over the hosted MCP on a locked plan becomes a choice, stops work, and the next lock is Plan: update 1", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Locked", "acme/locked");
  await hub.setInstallation(team.id, 7);
  await savePlanSession(hub, team.id, { state: "locked", docs: validDocs(), choices: [] });
  const server = createServer(hub.backendFor(team), { defaultAuthor: "tester" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const reply = await client.callTool({ name: "raise_question", arguments: { question: "Which database?" } });
  const txt = (reply as any).content[0].text as string;
  assert.match(txt, /Recorded\. Stop work on this step until the plan is updated\.$/);
  const s1 = (await loadPlanSession(hub, team.id))!;
  assert.equal(s1.state, "deciding");
  assert.ok((s1.choices as any[]).some((c) => c.question === "Which database?" && c.kind === "person"));
  const cid = (s1.choices as any[]).find((c) => c.question === "Which database?").id;
  const reviseLlm: Llm = async () => JSON.stringify({ spec_md: validDocs()["SPEC.md"], build_steps_md: validDocs()["BUILD_STEPS.md"], agents_md: validDocs()["AGENTS.md"], changes: [] });
  await runPlanStep(hub, team.id, "decide", { answers: { [cid]: "Use Postgres." } }, { llm: reviseLlm });
  const okLlm: Llm = async () => JSON.stringify({ could_build: true, gaps: [] });
  await runPlanStep(hub, team.id, "check", {}, { llm: okLlm });
  const titles: string[] = [];
  const gh = { async proposeFilesPr(_r: string, _b: string, _f: any, title: string) { titles.push(title); return "https://github.com/acme/locked/pull/2"; } } as unknown as GithubApi;
  await hub.db.query(`insert into plan_locks (team_id, created_at, version, pr_url) values ($1,'2026-12-21T00:00:00Z',1,'https://github.com/acme/locked/pull/1')`, [team.id]);
  const r = await runPlanStep(hub, team.id, "lock", {}, { github: gh });
  assert.equal(r.state, "checked");
  assert.match(r.message, /stays unlocked/);
  assert.deepEqual(titles, ["Plan: update 1"]);
  await client.close();
});

test("a drift flag that cites a decision adds a choice and moves a locked session back to deciding", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Drift", "acme/drift");
  await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ('u_drift','d@example.com','x','2026-12-01T00:00:00Z')`);
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ('u_drift', $1, 'owner')`, [team.id]);
  const PLAN = "# Demo\n\n## Goal\n\nx\n\n## Milestones\n\n- [ ] **M1** A — owner: x\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite — because simple.\n\n## Out of scope\n\n- Login\n\n## Open questions\n\n## Agent log\n";
  await hub.pushPlan(team, PLAN);
  await savePlanSession(hub, team.id, { state: "locked", choices: [], buildTypes: ["web"] });
  const gh = {
    async getFile() { return undefined; },
    async getPull() { return { title: "Add Postgres", body: "", files: [{ filename: "a.ts", additions: 90, deletions: 0, patch: "+x" }] }; },
    async upsertComment() { return "1"; },
  } as unknown as GithubApi;
  const raw = JSON.stringify({ action: "opened", installation: { id: 5 }, repository: { full_name: "acme/drift" }, pull_request: { number: 3, base: { ref: "main" }, head: { sha: "a" }, user: { type: "User" } } });
  const llm: Llm = async () => '{"verdict":"contradiction","decision":"D1","confidence":"high","reason":"Adds Postgres."}';
  await handleGithubWebhook(hub, new Request("http://x", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }), { secret: "s", baseUrl: "https://x", llm, github: () => gh });
  const s = (await loadPlanSession(hub, team.id))!;
  assert.equal(s.state, "deciding");
  assert.ok((s.choices as any[]).some((c) => c.question.includes("D1") && c.question.includes("PR #3")));
  const lessons = await lessonsForUser(hub, "u_drift", ["web"]);
  assert.ok(lessons.some((l) => l.question.includes("PR #3") && l.stepTitle === "D1"));
});

test("outline runs two models, stores both outlines and adds file and assumption differences as outline choices", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Outline", "acme/outline");
  await savePlanSession(hub, team.id, { state: "drafted", docs: validDocs(), choices: [] });
  const outlineA = JSON.stringify({ steps: [{ step: 1, files: ["src/a.ts"], approach: "Write it.", assumptions: ["uses node"] }] });
  const outlineB = JSON.stringify({ steps: [{ step: 1, files: ["src/b.ts"], approach: "Write it.", assumptions: ["uses bun"] }] });
  const diff = JSON.stringify({ differences: [{ step: 1, a: "uses node", b: "uses bun", question: "Which runtime should the app use?" }] });
  const planLlm: Llm = async (sys) => (sys.startsWith("[onplan:outline-diff]") ? diff : outlineA);
  const secondLlm: Llm = async () => outlineB;
  const r = await runPlanStep(hub, team.id, "outline", {}, { llm: planLlm, secondLlm });
  assert.equal(r.state, "deciding");
  const outlineChoices = (r.choices as any[]).filter((c) => c.source === "outline");
  assert.equal(outlineChoices.length, 2);
  assert.ok(outlineChoices.some((c) => c.question.includes("different files")));
  assert.ok(outlineChoices.some((c) => c.question.includes("Which runtime")));
  const s = (await loadPlanSession(hub, team.id))!;
  assert.ok(s.docs["outline-a.json"] && s.docs["outline-b.json"]);
  await assert.rejects(() => runPlanStep(hub, team.id, "outline", {}, { llm: planLlm }), /Needs ONPLAN_SECOND_MODEL/);
});

test("acceptance writes ACCEPTANCE.md, test stubs for a node:test repo, and open choices as candidates", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Acc", "acme/acc");
  await savePlanSession(hub, team.id, { state: "checked", docs: validDocs(), choices: [] });
  const gh = {
    async getRepoSnapshot() { return { tree: ["package.json", "src/a.ts"], files: { "package.json": JSON.stringify({ scripts: { test: "node --test" } }) }, commits: [] }; },
  } as unknown as GithubApi;
  const llm: Llm = async () => JSON.stringify({ criteria: [{ given: "a", when: "b", then: "c" }], schema: "create table a (id int);", api: [], open_choices: ["Which auth?"] });
  const r = await runPlanStep(hub, team.id, "acceptance", {}, { github: gh, llm });
  assert.match(r.docs["ACCEPTANCE.md"], /## Step 1: A/);
  assert.ok(r.docs["tests/acceptance/step-1.test.js"]?.includes("not built yet"));
  assert.ok((r.choices as any[]).some((c) => c.source === "acceptance" && c.question === "Which auth?"));
  assert.equal(r.state, "deciding");
});

test("lessons from a locked project appear in the same owner's next intake with a shared build type, never another user's, capped at 10", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  for (const u of ["u_a", "u_b"]) await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ($1,$2,'x','2026-12-01T00:00:00Z')`, [u, `${u}@example.com`]);
  const p1 = await hub.createTeam("A1", "acme/a1");
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ('u_a', $1, 'owner')`, [p1.team.id]);
  await runPlanStep(hub, p1.team.id, "intake", { description: "a command-line tool", answers: {} });
  const s1 = (await loadPlanSession(hub, p1.team.id))!;
  assert.ok(s1.buildTypes.includes("cli"));
  await savePlanSession(hub, p1.team.id, { state: "locked" });
  await hub.raiseQuestion(p1.team.id, "Which flag style should the CLI use?");

  const p2 = await hub.createTeam("A2", "acme/a2");
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ('u_a', $1, 'owner')`, [p2.team.id]);
  const r2 = await runPlanStep(hub, p2.team.id, "intake", { description: "a command-line tool", answers: {} });
  const lessonQ = (r2.questions ?? []).find((q) => q.question === "Which flag style should the CLI use?");
  assert.ok(lessonQ);
  assert.equal(lessonQ!.group, "Earlier builds needed to decide");
  assert.equal(lessonQ!.default, undefined);

  const p3 = await hub.createTeam("B1", "acme/b1");
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ('u_b', $1, 'owner')`, [p3.team.id]);
  const r3 = await runPlanStep(hub, p3.team.id, "intake", { description: "a command-line tool", answers: {} });
  assert.ok(!(r3.questions ?? []).some((q) => q.question === "Which flag style should the CLI use?"));

  for (let i = 1; i <= 12; i++) {
    await hub.db.query(`insert into lessons (team_id, created_at, user_id, build_types, question, step_title) values ($1,'2026-12-21T00:00:00Z','u_a','["cli"]',$2,'s')`, [p1.team.id, `Lesson ${i}`]);
  }
  const lessons = await lessonsForUser(hub, "u_a", ["cli"]);
  assert.equal(lessons.length, 10);
  assert.equal(lessons[0].question, "Lesson 12");
  assert.deepEqual(await lessonsForUser(hub, "u_a", ["mobile"]), []);
});
