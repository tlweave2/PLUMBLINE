import { test } from "node:test";
import assert from "node:assert/strict";
import { lintPlanFiles } from "../src/lint.js";
import { AGENTS, DECISIONS, SPEC, STEPS } from "./fixtures.js";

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
