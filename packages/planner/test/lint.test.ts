import { test } from "node:test";
import assert from "node:assert/strict";
import { lintPlanFiles } from "../src/lint.js";
import { AGENTS, DECISIONS, REPO_SPEC, REPO_STEPS, SPEC, STEPS } from "./fixtures.js";

const files = (over: Partial<Record<string, string>> = {}) => ({ "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS, "AGENTS.md": AGENTS, "DECISIONS.md": DECISIONS, ...over }) as any;

test("the fixture plan passes every check", () => {
  assert.deepEqual(lintPlanFiles(files()), []);
});

test("an empty slot blocks", () => {
  const f = lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace(/- \*\*Interfaces:\*\*.*\n/, "") }));
  assert.ok(f.some((x) => x.rule === "slot" && /Interfaces/.test(x.text)));
});

test("a missing SPEC section blocks", () => {
  const f = lintPlanFiles(files({ "SPEC.md": SPEC.replace(/## Exact strings[\s\S]*?## Data shapes/, "## Data shapes") }));
  assert.ok(f.some((x) => x.rule === "slot" && /Exact strings/.test(x.text)));
});

test("a file used on the Do line but not in Files blocks", () => {
  const f = lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace("write `src/count.ts` and its test.", "write `src/count.ts`, wire it into `src/cli.ts`.") }));
  assert.ok(f.some((x) => x.rule === "files" && /src\/cli\.ts/.test(x.text)));
});

test("an either/or on a step line blocks", () => {
  const f = lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace("write `src/count.ts` and its test.", "write the counter (regex or a tokenizer).") }));
  assert.ok(f.some((x) => x.rule === "either"));
  const g = lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace("write `src/count.ts` and its test.", "use either a regex for counting.") }));
  assert.ok(g.some((x) => x.rule === "either" && /either/.test(x.text)));
});

test("lockfile and .gitignore are required for a new repo", () => {
  const f = lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace("`package-lock.json`, `.gitignore`, ", "") }));
  assert.ok(f.some((x) => x.rule === "lockfile"));
  assert.ok(f.some((x) => x.rule === "gitignore"));
  assert.ok(!lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace("`package-lock.json`, `.gitignore`, ", "") }), { repoTree: [".gitignore", "package-lock.json"] }).some((x) => x.rule === "lockfile" || x.rule === "gitignore"));
});

test("a type used by two steps needs a shape", () => {
  const two = STEPS + STEPS.replace("## Step 1: Count words", "## Step 2: Report").replace("**Covers:** R1", "**Covers:** R1").replace("`countWords(text: string): number` in `src/count.ts`", "uses `WordReport` from step 1");
  const one = two.replace("**Do:** write `src/count.ts` and its test.", "**Do:** build a `WordReport`.");
  const f = lintPlanFiles(files({ "BUILD_STEPS.md": one }));
  assert.ok(f.some((x) => x.rule === "schema" && /WordReport/.test(x.text)));
  const g = lintPlanFiles(files({ "BUILD_STEPS.md": one, "SPEC.md": SPEC.replace("- `Count`: `{ words: number }`", "- `Count`: `{ words: number }`\n- `WordReport`: `{ file: string, words: number }`") }));
  assert.ok(!g.some((x) => x.rule === "schema"));
});

test("a requirement no step covers blocks", () => {
  const f = lintPlanFiles(files({ "SPEC.md": SPEC.replace("## Interfaces", "- **R2** Counts lines — check: `test/lines.test.ts`.\n\n## Interfaces") }));
  assert.ok(f.some((x) => x.rule === "cover" && /R2/.test(x.text)));
});

const repoTree = ["README.md", "package.json", "src/cli.js", "src/count.js", "test/count.test.js"];
const repoFiles = (over: Partial<Record<string, string>> = {}) => files({ "SPEC.md": REPO_SPEC, "BUILD_STEPS.md": REPO_STEPS, ...over });

test("a plan for an existing repo passes with What exists and a baseline Step 1", () => {
  assert.deepEqual(lintPlanFiles(repoFiles(), { repoTree, repoMap: { testCommand: "npm test" } }), []);
});

test("What exists is required only for a surveyed repo plan", () => {
  const spec = REPO_SPEC.replace(/## What exists\n- F1: Counts the words in text\.\n\n/, "");
  const f = lintPlanFiles(repoFiles({ "SPEC.md": spec }), { repoTree, repoMap: { testCommand: "npm test" } });
  assert.ok(f.some((x) => x.rule === "slot" && /## What exists/.test(x.text)));
  const noIds = lintPlanFiles(repoFiles({ "SPEC.md": REPO_SPEC.replace("- F1: Counts the words in text.", "- A word counter.") }), { repoTree, repoMap: { testCommand: "npm test" } });
  assert.ok(noIds.some((x) => x.rule === "slot" && /names no F id/.test(x.text)));
  assert.ok(!lintPlanFiles(files(), { repoTree }).some((x) => /What exists/.test(x.text)), "an idea plan, or a repo without a survey, needs no What exists");
});

test("rebuild: a step that marks a file already in the repo as (new) blocks", () => {
  const steps = REPO_STEPS.replace("`src/lines.js` (new)", "`src/count.js` (new), `src/lines.js` (new)");
  const f = lintPlanFiles(repoFiles({ "BUILD_STEPS.md": steps }), { repoTree, repoMap: { testCommand: "npm test" } });
  const hit = f.filter((x) => x.rule === "rebuild");
  assert.equal(hit.length, 1);
  assert.equal(hit[0].step, 2);
  assert.match(hit[0].text, /`src\/count\.js` is marked \(new\) but the repo already has it/);
  assert.ok(!lintPlanFiles(repoFiles({ "BUILD_STEPS.md": steps }), { repoTree }).some((x) => x.rule === "rebuild"), "a locked plan being replanned is not checked: its files exist because they were built");
});

test("baseline: Step 1 of a repo plan runs the repo's own tests, or adds a test command", () => {
  const code = REPO_STEPS.replace("- **Files:** `PROGRESS.md`", "- **Files:** `PROGRESS.md`, `src/cli.js`");
  assert.ok(lintPlanFiles(repoFiles({ "BUILD_STEPS.md": code }), { repoTree, repoMap: { testCommand: "npm test" } }).some((x) => x.rule === "baseline" && x.step === 1), "the baseline changes no code");
  const title = REPO_STEPS.replace("## Step 1: Baseline: the existing tests pass", "## Step 1: Count lines first");
  assert.ok(lintPlanFiles(repoFiles({ "BUILD_STEPS.md": title }), { repoTree, repoMap: { testCommand: "npm test" } }).some((x) => x.rule === "baseline"));
  const other = lintPlanFiles(repoFiles(), { repoTree, repoMap: { testCommand: "npm run test:unit" } });
  assert.ok(other.some((x) => x.rule === "baseline" && /npm run test:unit/.test(x.text)), "the Check is the repo map's test command");
  const none = lintPlanFiles(repoFiles(), { repoTree, repoMap: {} });
  assert.ok(none.some((x) => x.rule === "baseline" && /Add a test command/.test(x.text)));
  const adds = REPO_STEPS.replace("## Step 1: Baseline: the existing tests pass", "## Step 1: Add a test command");
  assert.ok(!lintPlanFiles(repoFiles({ "BUILD_STEPS.md": adds }), { repoTree, repoMap: {} }).some((x) => x.rule === "baseline"));
});

test("a plan that runs on Coolify needs a last step whose Check is the https address; one that leaves hosting for later doesn't", async () => {
  const { launchHost } = await import("../src/lint.js");
  const spec = (hosting: string) => SPEC.replace("## Interfaces", `## Tech stack\n- Hosting / deploy target: ${hosting}\n\n## Interfaces`);
  assert.equal(launchHost(spec("Coolify on my own server")), "Coolify");
  assert.equal(launchHost(spec("none; the build writes static files and no step deploys it")), undefined);
  assert.equal(launchHost(spec("not decided yet")), undefined);
  assert.equal(launchHost(SPEC), undefined);
  const f = lintPlanFiles(files({ "SPEC.md": spec("Coolify on my own server") }));
  const launch = f.filter((x) => x.rule === "launch");
  assert.equal(launch.length, 1);
  assert.match(launch[0].text, /Step 2: Launch on Coolify/);
  assert.match(launch[0].text, /https address/);
  const withLaunch = STEPS + "\n## Step 2: Launch on Coolify\n- **Goal:** It is live.\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** `Dockerfile`\n- **Interfaces:** None: nothing later uses this step's output.\n- **Do:** add the Dockerfile.\n- **Check:** `https://count.example.com` answers\n- **Tests:** `test/count.test.ts` (E1)\n- **Safe to repeat:** yes\n- **Needs a person:** create the app on Coolify from this repo's main branch at that address\n";
  assert.deepEqual(lintPlanFiles(files({ "SPEC.md": spec("Coolify on my own server"), "BUILD_STEPS.md": withLaunch })).filter((x) => x.rule === "launch"), []);
});
