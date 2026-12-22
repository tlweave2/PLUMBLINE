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
