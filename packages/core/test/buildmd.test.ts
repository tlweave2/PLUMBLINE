import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMdFromPlanFiles, parsePlan, validateGenerated } from "../src/index.js";

const SPEC = `# Word count

## Purpose
A command-line tool that counts words in a file for writers.

## Requirements
- **R1** Prints the word count of a file — check: \`test/count.test.ts\`. (S1, E1)
- **R2** Prints a clear error when the file is missing — check: \`test/count.test.ts\`. (S1, E2)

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

## Step 2: Handle a missing file
- **Goal:** a missing file prints an error and exits 1.
- **Covers:** R2
- **Decisions:** DEC-01
- **Files:** \`src/cli.ts\`
- **Interfaces:** \`main(argv: string[]): number\`
- **Do:** write it.
- **Check:** \`npm test\` passes
- **Tests:** \`test/count.test.ts\`
- **Safe to repeat:** yes
- **Needs a person:** none
`;
const DECISIONS = `# Decisions

- **DEC-01** Pin typescript 5.7.2. Why: newest stable.
`;

test("buildMdFromPlanFiles turns SPEC, BUILD_STEPS and DECISIONS into a valid BUILD.md", () => {
  const { md, gaps } = buildMdFromPlanFiles({ specMd: SPEC, buildStepsMd: STEPS, decisionsMd: DECISIONS, today: "2026-12-22" });
  assert.deepEqual(gaps, []);
  const p = parsePlan(md);
  assert.equal(p.title, "Word count");
  assert.match(p.goal, /counts words in a file/);
  assert.deepEqual(p.design.map((d) => d.id), ["S1", "S2"]);
  assert.match(p.design[0].text, /Prints the word count of a file/);
  assert.equal(p.milestones.length, 2);
  assert.equal(p.milestones[0].id, "M1");
  assert.equal(p.milestones[0].owner, "agent");
  assert.deepEqual(p.milestones[0].designItems, ["S1"]);
  assert.match(p.milestones[0].check ?? "", /`npm test`/);
  assert.equal(p.milestones[0].doneWhen, "`countWords` exists and prints the count.");
  assert.deepEqual(p.milestones[1].designItems, ["S2"]);
  assert.equal(p.decisions[0].id, "D1");
  assert.match(p.decisions[0].text, /DEC-01: Pin typescript 5\.7\.2/);
  assert.deepEqual(p.outOfScope, ["Counting lines", "A web interface"]);
  assert.deepEqual(validateGenerated(md), []);
});

test("a step whose Check line has no runnable command gets no check and a blocking gap", () => {
  const steps = STEPS.replace("`npm test` passes\n- **Tests:** `test/count.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n\n## Step 2", "see the docs\n- **Tests:** `test/count.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n\n## Step 2");
  const { md, gaps } = buildMdFromPlanFiles({ specMd: SPEC, buildStepsMd: steps, decisionsMd: DECISIONS, today: "2026-12-22" });
  assert.ok(gaps.includes("Step 1 has no runnable check"), gaps.join(";"));
  const m1 = parsePlan(md).milestones[0];
  assert.equal(m1.check, undefined);
});

test("SPEC's own Design S items are kept when present", () => {
  const spec = SPEC.replace("## Out of scope", "## Design\n\n- **S1** Shows a total word count in one line.\n- **S2** Explains a missing file in one sentence.\n\n## Out of scope");
  const { md } = buildMdFromPlanFiles({ specMd: spec, buildStepsMd: STEPS, decisionsMd: DECISIONS, today: "2026-12-22" });
  const p = parsePlan(md);
  assert.match(p.design[0].text, /Shows a total word count/);
  assert.deepEqual(p.milestones[0].designItems, ["S1"]);
});
