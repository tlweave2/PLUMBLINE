import { test } from "node:test";
import assert from "node:assert/strict";
import {
  scanChoices, findChoices, renderDecisions, rewriteDecisionsLines, validateChoiceAnswers, acceptAllNonPerson, revisePlan,
  type ChoiceCandidate, type ChoiceAnswer, type Llm,
} from "../src/index.js";

const SPEC = `# Spec

## Purpose

A useful product for people who need a plan.

## Requirements

- **R1** It works — check: \`src/missing.test.ts\`.

## Open questions

- Should we pick one? (ignore this)

## Out of scope

- Nothing
`;
const STEPS = `# Steps

## Step 1: Build it
- **Goal:** choose a layout for the page.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`src/a.ts\`
- **Interfaces:** not decided yet
- **Do:** write the code.
- **Check:** \`npm test\`
- **Tests:** \`src/a.test.ts\`

\`\`\`
pick this line is inside a code block and ignored
\`\`\`
> pick this quote is ignored

## Step 2: Baseline
- **Goal:** baseline.
- **Covers:** none
- **Decisions:** none
- **Files:** \`src/a.ts\`
- **Interfaces:** \`a(): void\`
- **Do:** nothing.
- **Check:** \`npm test\`
- **Tests:** \`src/a.test.ts\`
`;

test("scanChoices finds word-scan and structure hits and skips code, quotes and open questions", () => {
  const hits = scanChoices({ "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS });
  assert.ok(hits.some((h) => h.question.includes("step 1 Goal")));
  assert.ok(hits.some((h) => h.question.includes("Decisions: none")));
  assert.ok(!hits.some((h) => h.question.includes("Baseline")));
  assert.ok(!hits.some((h) => h.question.includes("code block")));
  assert.ok(!hits.some((h) => h.question.includes("quote")));
  assert.ok(!hits.some((h) => h.question.includes("Open questions") || h.question.includes("ignore this")));
  assert.ok(hits.some((h) => h.question.includes("not decided yet")));
  assert.ok(hits.some((h) => h.question.includes("R1") && h.question.includes("test file")));
});

test("findChoices merges every local hit into the result and validates person options", async () => {
  const valid = JSON.stringify({ choices: [{ id: "C1", question: "Layout?", steps: [1], kind: "person", options: [{ label: "A", decision: "Use A." }, { label: "B", decision: "Use B." }], recommended: 0, reason: "simple" }] });
  const llm: Llm = async () => valid;
  const choices = await findChoices({ planFiles: { "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS }, tree: [], existingChoices: [] }, llm);
  const local = scanChoices({ "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS });
  for (const h of local) assert.ok(choices.some((c) => c.id === h.id || c.question.includes(h.question) || h.question.includes(c.question)), `hit not covered: ${h.question}`);
  assert.equal(choices[0].kind, "person");
  assert.equal(choices[0].options?.length, 2);
  assert.deepEqual(choices[0].optionDecisions, ["Use A.", "Use B."]);
});

test("findChoices rejects answered_by_repo evidence naming a file not in the tree, retrying once", async () => {
  const bad = JSON.stringify({ choices: [{ id: "C1", question: "Q?", steps: [1], kind: "answered_by_repo", evidence: "src/missing.ts", proposed_decision: "Use the existing pattern." }] });
  const good = JSON.stringify({ choices: [{ id: "C1", question: "Q?", steps: [1], kind: "answered_by_repo", evidence: "src/a.ts uses it", proposed_decision: "Use the existing pattern." }] });
  let calls = 0;
  const llm: Llm = async (_s, u) => (calls++, calls === 1 ? bad : good);
  const choices = await findChoices({ planFiles: { "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS }, tree: ["src/a.ts"], existingChoices: [] }, llm);
  assert.equal(calls, 2);
  assert.equal(choices.find((c) => c.id === "C1")?.kind, "answered_by_repo");
});

const choices: ChoiceCandidate[] = [
  { id: "C1", source: "ai", question: "Layout?", kind: "person", options: ["Grid", "List"], optionDecisions: ["Use a grid layout.", "Use a list layout."], recommended: 0, reason: "faster", steps: [1] },
  { id: "C2", source: "ai", question: "Error format?", kind: "default", proposedDecision: "Return JSON errors", reason: "consistent", steps: [1] },
  { id: "C3", source: "ai", question: "Which database?", kind: "find_out", findOutWhere: "the docs", steps: [2] },
  { id: "C4", source: "ai", question: "Not a choice", kind: "not_a_choice", reason: "wording only", steps: [] },
];

test("renderDecisions writes this repo's format and open questions for unanswered person choices", () => {
  const answers: ChoiceAnswer[] = [
    { choiceId: "C1", action: "pick", text: "2" },
    { choiceId: "C2", action: "accept" },
    { choiceId: "C3", action: "accept" },
    { choiceId: "C4", action: "dismiss" },
  ];
  const md = renderDecisions(choices, answers, "2026-12-21");
  assert.match(md, /Last reviewed: 2026-12-21/);
  assert.match(md, /- \*\*DEC-01\*\* Use a list layout\. Why: faster\./);
  assert.match(md, /- \*\*DEC-02\*\* Return JSON errors\. Why: consistent\./);
  assert.match(md, /- \*\*DEC-03\*\* Find out Which database\? from the docs and record it in DECISIONS\.md\./);
  assert.doesNotMatch(md, /Not a choice/);
  const open = renderDecisions(choices, [], "2026-12-21");
  assert.match(open, /- \*\*Q1\*\* \[open\] Layout\? Recommended: Grid\./);
});

test("person choices cannot be saved empty and Accept all only accepts non-person choices", () => {
  assert.ok(validateChoiceAnswers(choices, [{ choiceId: "C2", action: "accept" }]).some((e) => e.includes("C1")));
  const all = acceptAllNonPerson(choices, []);
  assert.ok(!all.some((a) => a.choiceId === "C1"));
  assert.deepEqual(all.find((a) => a.choiceId === "C2"), { choiceId: "C2", action: "accept" });
  assert.deepEqual(all.find((a) => a.choiceId === "C4"), { choiceId: "C4", action: "dismiss" });
});

test("rewriteDecisionsLines fills each step's Decisions line from the choices that list it", () => {
  const out = rewriteDecisionsLines(STEPS, choices);
  assert.match(out, /## Step 1: Build it[\s\S]*- \*\*Decisions:\*\* DEC-01, DEC-02/);
  assert.match(out, /## Step 2: Baseline[\s\S]*- \*\*Decisions:\*\* DEC-03/);
});

test("revisePlan rejects unknown decision ids and changed requirement ids", async () => {
  const input = { specMd: "# Spec\n\n- **R1** Works — check: `a.test.ts`.\n", buildStepsMd: "# Steps\n\n## Step 1: A\n", agentsMd: "# A\n", decisionsMd: "- **DEC-01** Do it. Why: yes.\n" };
  const bad = JSON.stringify({ spec_md: "# Spec\n\n- **R2** Works — check: `a.test.ts`.\n", build_steps_md: "# Steps\n\n## Step 1: A\n", agents_md: "# A\n", changes: [{ where: "x", decision: "DEC-99", what: "y" }] });
  let calls = 0;
  await assert.rejects(() => revisePlan(input, async () => (calls++, bad)), /didn't fit/);
  assert.equal(calls, 2);
  const good = JSON.stringify({ spec_md: input.specMd, build_steps_md: input.buildStepsMd, agents_md: input.agentsMd, changes: [{ where: "Spec", decision: "DEC-01", what: "Agreed." }] });
  const r = await revisePlan(input, async () => good);
  assert.equal(r.changes[0].decision, "DEC-01");
});
