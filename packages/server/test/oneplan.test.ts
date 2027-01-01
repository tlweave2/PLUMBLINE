import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  openPglite,
  migrate,
  Hub,
  createDbStore,
  saveRunMeta,
  lockPlanRun,
  markPlanLockMerged,
  loadPlanSession,
  handleGithubWebhook,
  type GithubApi,
  type Llm,
} from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const SPEC = `# Word count

## Purpose
A command-line tool that counts words in a file for writers.

## Requirements
- **R1** Prints the word count of a file — check: \`test/count.test.ts\`.

## Out of scope
- Counting lines
- A web interface
`;
const STEPS = `# Build steps

## Step 1: Count words
- **Goal:** \`countWords\` exists and prints the count.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`src/count.ts\`
- **Interfaces:** \`countWords(text: string): number\`
- **Do:** write it.
- **Check:** \`npm test\` passes
- **Tests:** \`test/count.test.ts\`
- **Safe to repeat:** yes
- **Needs a person:** none
`;
const DECISIONS = `# Decisions\n\n- **DEC-01** Pin typescript 5.7.2. Why: newest stable.\n`;

async function runWithFinal(steps = STEPS, extra: Record<string, string> = {}, spec = SPEC) {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("One plan", "acme/one");
  const store = await createDbStore(hub.db, team.id);
  store.write("state.json", JSON.stringify({ phase: "done", source: { kind: "idea", path: "idea", buildTypes: ["cli"], tree: [] }, round: 1, rounds: [] }));
  store.write("final/SPEC.md", spec);
  store.write("final/BUILD_STEPS.md", steps);
  store.write("final/AGENTS.md", "# demo\n\n## Commands\n- Test: `npm test`\n");
  store.write("final/DECISIONS.md", DECISIONS);
  store.write("final/CLAUDE.md", "@AGENTS.md\n");
  store.write("final/PROGRESS.md", "# Progress\n");
  store.write("final/onplan-record.json", "{}");
  for (const [k, v] of Object.entries(extra)) store.write(`final/${k}`, v);
  await store.flush();
  await saveRunMeta(hub.db, team.id, store.runId, { phase: "done", round: 1, spentUsd: 0 });
  return { hub, team, runId: store.runId };
}

test("lock adds BUILD.md, stores the hosted plan, and get_plan warns until the PR is merged", async () => {
  const { hub, team } = await runWithFinal();
  const writes: { title: string; files: Record<string, string | null> }[] = [];
  const gh = {
    async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>, title: string) {
      writes.push({ title, files });
      return "https://github.com/acme/one/pull/1";
    },
  } as unknown as GithubApi;
  const r = await lockPlanRun(hub, team.id, gh);
  assert.match(r.message, /stays unlocked until the pull request is merged/);
  assert.match(String(writes[0].files["BUILD.md"]), /## Milestones[\s\S]*\*\*M1\*\* Count words[\s\S]*delivers: S1[\s\S]*check: `npm test`/);
  const fresh = (await hub.teamById(team.id))!;
  assert.match(fresh.planMd, /## Design[\s\S]*\*\*S1\*\* Prints the word count/);
  const merged = await hub.merged(fresh);
  assert.ok(merged.plan.milestones.length === 1);
  assert.match(await hub.extras(fresh, merged.plan), /^Plan not locked: don't start building yet\./);
  assert.equal((await loadPlanSession(hub, team.id))?.state, "checked");
  assert.equal(await markPlanLockMerged(hub, team.id, "https://github.com/acme/one/pull/1"), true);
  assert.doesNotMatch(await hub.extras(fresh, merged.plan), /^Plan not locked/);
});

test("a step without a runnable check is a blocking gap when locking", async () => {
  const { hub, team } = await runWithFinal(STEPS.replace("- **Check:** `npm test` passes", "- **Check:** see the docs"));
  const gh = { async proposeFilesPr() { return "https://github.com/acme/one/pull/1"; } } as unknown as GithubApi;
  await assert.rejects(() => lockPlanRun(hub, team.id, gh), /Step 1 has no runnable check/);
});

test("a PR drift check runs on a project whose plan came from the workflow lock", async () => {
  const { hub, team } = await runWithFinal();
  const gh = {
    async proposeFilesPr() { return "https://github.com/acme/one/pull/1"; },
    async getFile() { return undefined; },
    async getPull() { return { title: "M1: Add cache", body: "", files: [{ filename: "src/a.ts", status: "modified", additions: 40, deletions: 0, patch: "+code" }] }; },
    async upsertComment() { return "1"; },
  } as unknown as GithubApi;
  await lockPlanRun(hub, team.id, gh);
  const raw = JSON.stringify({ action: "opened", installation: { id: 5 }, repository: { full_name: "acme/one" }, pull_request: { number: 2, draft: false, user: { type: "User" }, base: { ref: "main", sha: "b" }, head: { ref: "f", sha: "h" } } });
  const llm: Llm = async () => '{"verdict":"ok","confidence":"high","reason":"fine"}';
  const res = await handleGithubWebhook(hub, new Request("http://x/api/github", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }), { secret: "s", baseUrl: "https://x", llm, github: () => gh });
  assert.deepEqual(await res.json(), { verdict: "ok", decision: null, commented: false });
  const rows = await hub.db.query(`select verdict from drift_checks where team_id = $1`, [team.id]);
  assert.equal(rows.length, 1);
});

test("the lock PR adds the stop hook files by default and omits them when the box is unticked", async () => {
  const { hub, team } = await runWithFinal();
  const writes: Record<string, string | null>[] = [];
  const gh = {
    async getFile() { return "node_modules/\n"; },
    async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>) { writes.push(files); return "https://github.com/acme/one/pull/1"; },
  } as unknown as GithubApi;
  await lockPlanRun(hub, team.id, gh);
  assert.ok(writes[0][".claude/hooks/onplan-stop.mjs"]);
  assert.match(String(writes[0][".claude/settings.json"]), /node \.claude\/hooks\/onplan-stop\.mjs/);
  assert.match(String(writes[0][".claude/settings.json"]), /"timeout": 600/);
  assert.match(String(writes[0][".cursor/hooks.json"]), /--cursor/);
  assert.match(String(writes[0][".gitignore"]), /node_modules\/\n\.onplan\//);
  await lockPlanRun(hub, team.id, gh, { stopHook: false });
  assert.equal(writes[1][".claude/hooks/onplan-stop.mjs"], undefined);
  assert.equal(writes[1][".claude/settings.json"], undefined);
});

test("a repo plan's lock PR has REPO_MAP.md, and its baseline step locks like any other", async () => {
  const spec = SPEC.replace("## Requirements", "## What exists\n- F1: Counts the words in text.\n\n## Requirements");
  const steps = STEPS.replace("# Build steps\n", "# Build steps\n\n## Step 1: Baseline: the existing tests pass\n- **Goal:** the repo's own tests pass before anything changes.\n- **Covers:** none\n- **Decisions:** none\n- **Files:** `PROGRESS.md`\n- **Interfaces:** None: nothing later uses this step's output.\n- **Do:** run the tests.\n- **Check:** `npm test` passes\n- **Tests:** the existing tests\n- **Safe to repeat:** yes\n- **Needs a person:** none\n").replace("## Step 1: Count words", "## Step 2: Count words");
  const map = "# Repo map\n\n## What's there now\n\n- **F1** [works] Counts the words in text (`src/count.js`; tests: `test/count.test.js`)\n";
  const { hub, team } = await runWithFinal(steps, { "REPO_MAP.md": map, "PROGRESS.md": "# Progress\n\n## Already built\n\n- F1: Counts the words in text\n" }, spec);
  const writes: Record<string, string | null>[] = [];
  const gh = { async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>) { writes.push(files); return "https://github.com/acme/one/pull/1"; } } as unknown as GithubApi;
  await lockPlanRun(hub, team.id, gh);
  assert.equal(writes[0]["REPO_MAP.md"], map);
  assert.match(String(writes[0]["PROGRESS.md"]), /## Already built/);
  assert.match(String(writes[0]["BUILD.md"]), /\*\*M1\*\* Baseline: the existing tests pass[\s\S]*check: `npm test`[\s\S]*\*\*M2\*\* Count words/);
});
