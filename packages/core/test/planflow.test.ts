import { test } from "node:test";
import assert from "node:assert/strict";
import { draftPlan, importPlan, progressFromSteps, strangerRead, outlineBuild, diffOutlines, writeAcceptance, writeTestStubs, detectRepoShape, type Llm } from "../src/index.js";

const SPEC = `# Demo spec

Last reviewed: 2026-12-21

## Purpose

This product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.

## Requirements

- **R1** The app runs and logs work — check: \`test/a.test.ts\`.

## Out of scope

- Billing

## Decisions

- **D1** (2026-12-21) Use plain Node and plain CSS — because it is simple.

## Tech stack

- Node 22 and TypeScript. Hosting and deploy target: Coolify.
`;
const STEPS = `# Build steps

## Step 1: Build the app
- **Goal:** a working app with tests.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`src/a.ts\`, \`test/a.test.ts\`
- **Interfaces:** \`run(): string\`
- **Do:** write the app and its test.
- **Check:** \`npm test\`
- **Tests:** \`test/a.test.ts\`
- **Safe to repeat:** yes.
- **Needs a person:** none.
`;
const AGENTS = `# Demo

Read SPEC.md, BUILD_STEPS.md and PROGRESS.md.

## Commands
- Test: \`npm test\`
- One test: \`node --test test/a.test.ts\`
- Build: \`npm run build\`
- Lint: \`npm run lint\`

## Done means
- \`npm test\` passes.

## Never
- Never commit secrets.
`;
const draftJson = (o: Partial<{ spec_md: string; build_steps_md: string; agents_md: string }> = {}) =>
  JSON.stringify({ spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, ...o });
const input = { idea: "Demo", answers: [], buildTypes: ["cli"], templates: { "SPEC.md.tmpl": "x" } };

test("draftPlan sends the [onplan:draft] prompt and returns the validated docs", async () => {
  let system = "", user = "";
  const llm: Llm = async (s, u) => ((system = s), (user = u), "```json\n" + draftJson() + "\n```");
  const r = await draftPlan(input, llm);
  assert.match(system, /^\[onplan:draft\]/);
  assert.match(user, /^## /m);
  assert.equal(r.specMd, SPEC);
  assert.equal(r.buildStepsMd, STEPS);
  assert.equal(r.agentsMd, AGENTS);
});

test("a draft that fails lint is retried once with the findings, then succeeds", async () => {
  let calls = 0, second = "";
  const llm: Llm = async (_s, u) => {
    calls++;
    if (calls === 1) return draftJson({ agents_md: "# Demo\n\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\n\n## Commands\n- `npm test`\n" });
    second = u;
    return draftJson();
  };
  const r = await draftPlan(input, llm);
  assert.equal(calls, 2);
  assert.match(second, /A4/);
  assert.equal(r.agentsMd, AGENTS);
});

test("a second failure changes nothing and throws the fixed message", async () => {
  let calls = 0;
  const bad = draftJson({ spec_md: "# Too short\n\n## Purpose\n\nTiny.\n" });
  const llm: Llm = async () => (calls++, bad);
  await assert.rejects(() => draftPlan(input, llm), /The AI's answer didn't fit; try again/);
  assert.equal(calls, 2);
});

test("import rejects a step count that does not match the source and accepts a matching one", async () => {
  const source = { "BUILD_STEPS.md": "# Steps\n\n## Step 1: A\nMax 30 seconds.\n\n## Step 2: B\n" };
  const twoSteps = STEPS.replace("## Step 1: Build the app", "## Step 1: Build the app\n- **Check:** `npm test`\n\n## Step 2: Ship it").replace("Max 30 seconds.", "Max 30 seconds.");
  let calls = 0;
  const badLlm: Llm = async () => (calls++, JSON.stringify({ spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, interpretations: [] }));
  await assert.rejects(() => importPlan({ planFiles: source, templates: {} }, badLlm), /didn't fit/);
  assert.equal(calls, 2);

  const goodLlm: Llm = async () => JSON.stringify({ spec_md: SPEC, build_steps_md: twoSteps + "\n30 seconds", agents_md: AGENTS, interpretations: [{ where: "Step 1", note: "Kept the loop." }] });
  const r = await importPlan({ planFiles: source, templates: {} }, goodLlm);
  assert.equal(r.interpretations.length, 1);
});

test("progressFromSteps writes one row per step", () => {
  const md = progressFromSteps(STEPS, "2026-12-21");
  assert.match(md, /\| 1 Build the app \| not started \|/);
  assert.match(md, /Last updated: 2026-12-21/);
});

test("strangerRead sends the [onplan:stranger] prompt, caps input at 60k and maps gaps", async () => {
  let system = "", user = "";
  const llm: Llm = async (s, u) => ((system = s), (user = u), JSON.stringify({ could_build: false, gaps: [{ where: "SPEC.md: step 1", missing: "What exit code on failure?" }] }));
  const big = "x".repeat(50_000);
  const r = await strangerRead({ planFiles: { "SPEC.md": big }, repoFiles: { "src/a.ts": big } }, llm);
  assert.match(system, /^\[onplan:stranger\]/);
  assert.ok(user.length <= 60_100);
  assert.ok(user.indexOf("## SPEC.md") < user.indexOf("## src/a.ts"));
  assert.deepEqual(r, { couldBuild: false, gaps: [{ where: "SPEC.md: step 1", question: "What exit code on failure?" }] });
  const ok = await strangerRead({ planFiles: { "SPEC.md": "x" }, repoFiles: {} }, async () => JSON.stringify({ could_build: true, gaps: [] }));
  assert.deepEqual(ok, { couldBuild: true, gaps: [] });
});

test("outlineBuild validates the outline and diffOutlines reports file-set differences", async () => {
  let system = "";
  const llm: Llm = async (s) => ((system = s), JSON.stringify({ steps: [{ step: 1, files: ["src/a.ts", "src/b.ts"], approach: "Write it.", assumptions: ["uses node"] }] }));
  const a = await outlineBuild({ planFiles: { "SPEC.md": "x" } }, llm, "a");
  assert.match(system, /^\[onplan:outline\]/);
  assert.equal(a.model, "a");
  const b = { ...a, model: "b", steps: [{ step: 1, files: ["src/a.ts", "src/c.ts"], approach: "Write it.", assumptions: ["uses bun"] }] };
  const diffs = diffOutlines(a, b);
  assert.equal(diffs.length, 1);
  assert.equal(diffs[0].step, 1);
  assert.equal(diffs[0].what, "files");
  assert.equal(diffs[0].a, "src/b.ts");
  assert.equal(diffs[0].b, "src/c.ts");
  assert.deepEqual(diffOutlines(a, { ...a, model: "b" }), []);
});

test("writeAcceptance renders Given/When/Then, a sql schema block and an API table", async () => {
  let system = "";
  const llm: Llm = async (s) => ((system = s), JSON.stringify({ criteria: [{ given: "a repo", when: "the test runs", then: "it passes" }], schema: "create table items (id int);", api: [{ method: "GET", path: "/api/items", request: "", response: "[]", errors: ["401"] }], open_choices: ["Which auth?"] }));
  const r = await writeAcceptance({ planFiles: { "BUILD_STEPS.md": STEPS }, step: 1 }, llm);
  assert.match(system, /^\[onplan:acceptance\]/);
  assert.match(r.markdown, /^## Step 1: Build the app/);
  assert.match(r.markdown, /\*\*Given\*\* a repo \*\*When\*\* the test runs \*\*Then\*\* it passes/);
  assert.match(r.markdown, /```sql\ncreate table items \(id int\);\n```/);
  assert.match(r.markdown, /\| GET \| \/api\/items \|/);
  assert.deepEqual(r.openChoices, ["Which auth?"]);
});

test("writeTestStubs writes failing stubs only for node:test, Vitest and Jest", async () => {
  const llm: Llm = async () => JSON.stringify({ criteria: [{ given: "a", when: "b", then: "c" }], schema: "", api: [], open_choices: [] });
  const a = await writeAcceptance({ planFiles: { "BUILD_STEPS.md": STEPS }, step: 1 }, llm);
  const node = writeTestStubs(a, { hasTsconfig: false, testRunner: "node" });
  assert.match(Object.keys(node)[0], /^tests\/acceptance\/step-1\.test\.js$/);
  assert.match(node["tests/acceptance/step-1.test.js"], /not built yet/);
  const vitest = writeTestStubs(a, { hasTsconfig: true, testRunner: "vitest" });
  assert.match(Object.keys(vitest)[0], /\.ts$/);
  assert.deepEqual(writeTestStubs(a, { hasTsconfig: false, testRunner: "other" }), {});
  assert.equal(detectRepoShape(["package.json"], { "package.json": JSON.stringify({ scripts: { test: "node --test" } }) }).testRunner, "node");
  assert.equal(detectRepoShape(["package.json"], { "package.json": JSON.stringify({ devDependencies: { vitest: "1" } }) }).testRunner, "vitest");
  assert.equal(detectRepoShape(["tsconfig.json"], {}).hasTsconfig, true);
});
