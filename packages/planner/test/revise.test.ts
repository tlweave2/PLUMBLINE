import { test } from "node:test";
import assert from "node:assert/strict";
import { applyReviseAnswer } from "../src/revise.js";
import { PlanFiles } from "../src/planfiles.js";
import { AGENTS, DECISIONS, SPEC, STEPS } from "./fixtures.js";

const files: PlanFiles = { "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS, "AGENTS.md": AGENTS, "DECISIONS.md": DECISIONS };

test("a section patch replaces only that section's body and keeps the heading", () => {
  const r = applyReviseAnswer(files, {
    patches: [{ file: "SPEC.md", section: "Exact strings", replace: '- Output: "words: N\\n"\n- Error: "missing file: PATH"' }],
  });
  assert.deepEqual(r.errors, []);
  assert.equal(r.kind, "patches");
  assert.equal(r.applied, 1);
  assert.match(r.files["SPEC.md"], /## Exact strings\n\n- Output: "words: N\\n"\n- Error: "missing file: PATH"\n\n## Data shapes/);
  assert.equal(r.files["BUILD_STEPS.md"], STEPS);
  assert.equal(r.files["AGENTS.md"], AGENTS);
  // Nothing outside the section changed.
  assert.equal(r.files["SPEC.md"].split("## Exact strings")[0], SPEC.split("## Exact strings")[0]);
  assert.equal(r.files["SPEC.md"].split("## Data shapes")[1], SPEC.split("## Data shapes")[1]);
});

test("a step patch can name the step by number or full heading", () => {
  const patch = { file: "BUILD_STEPS.md" as const, section: "Step 1", replace: "- **Goal:** count words.\n- **Covers:** R1\n- **Decisions:** DEC-01\n- **Files:** `package.json`, `src/count.ts`\n- **Interfaces:** `countWords(text: string): number` in `src/count.ts`\n- **Do:** write `src/count.ts`.\n- **Check:** `npm test` passes\n- **Tests:** `test/count.test.ts` (E1)\n- **Safe to repeat:** yes\n- **Needs a person:** none" };
  const r = applyReviseAnswer(files, { patches: [patch] });
  assert.deepEqual(r.errors, []);
  assert.match(r.files["BUILD_STEPS.md"], /^# Build steps\n\n## Step 1: Count words\n\n- \*\*Goal:\*\* count words\./);
  assert.match(r.files["BUILD_STEPS.md"], /DEC-01/);
});

test("find patches replace exact text that occurs once", () => {
  const r = applyReviseAnswer(files, {
    patches: [
      { file: "BUILD_STEPS.md", find: "- **Decisions:** none", replace: "- **Decisions:** DEC-01" },
      { file: "AGENTS.md", find: "- Test: `npm test`", replace: "- Test: `npm test`\n- Build: `npm run build`" },
    ],
  });
  assert.deepEqual(r.errors, []);
  assert.equal(r.applied, 2);
  assert.match(r.files["BUILD_STEPS.md"], /- \*\*Decisions:\*\* DEC-01/);
  assert.match(r.files["AGENTS.md"], /- Build: `npm run build`/);
});

test("bad patches are rejected as a whole and listed", () => {
  const r = applyReviseAnswer(files, {
    patches: [
      { file: "SPEC.md", find: "- **R1** Prints the word count", replace: "changed" },
      { file: "SPEC.md", section: "No such section", replace: "x" },
      { file: "SPEC.md", find: "## ", replace: "x" },
      { file: "README.md", find: "x", replace: "y" },
      { file: "SPEC.md", find: "x", section: "Purpose", replace: "y" },
      { file: "SPEC.md", find: "text that is not there", replace: "y" },
    ],
  });
  assert.equal(r.applied, 0);
  assert.equal(r.files["SPEC.md"], SPEC, "nothing changed when any patch fails");
  assert.equal(r.errors.length, 5);
  assert.ok(r.errors.some((e) => /section "No such section"/.test(e)));
  assert.ok(r.errors.some((e) => /occurs \d+ times/.test(e)));
  assert.ok(r.errors.some((e) => /must be one of SPEC\.md/.test(e)));
  assert.ok(r.errors.some((e) => /needs exactly one of "section"/.test(e)));
  assert.ok(r.errors.some((e) => /does not occur/.test(e)));
});

test("a patch that empties a file is refused", () => {
  const r = applyReviseAnswer({ ...files, "AGENTS.md": "## Commands\n- x\n" }, {
    patches: [{ file: "AGENTS.md", find: "## Commands\n- x\n", replace: "   " }],
  });
  assert.ok(r.errors.some((e) => /left AGENTS\.md empty/.test(e)));
  assert.equal(r.files["AGENTS.md"], "## Commands\n- x\n");
});

test("whole-file answers from older prompts are still accepted", () => {
  const r = applyReviseAnswer(files, { spec_md: SPEC + "\nMore.\n", build_steps_md: STEPS, agents_md: AGENTS, changes: [] });
  assert.deepEqual(r.errors, []);
  assert.equal(r.kind, "files");
  assert.match(r.files["SPEC.md"], /More\./);
});
