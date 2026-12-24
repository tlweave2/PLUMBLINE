// What a good AI answers to each of the planner's prompts, for a small word counter. The mock Anthropic API sends these,
// and the own-AI tests hand them in themselves.
const PLANNER_SPEC = `# demo spec

## Purpose
A command-line tool that counts words in a file.

## Requirements
- **R1** Prints the word count of a file — check: \`test/count.test.ts\`. (S1, E1)

## Interfaces
- \`countWords(text: string): number\` in \`src/count.ts\`.

## Exact strings
- Output: "words: N" followed by a newline.

## Data shapes
- \`Count\`: \`{ words: number }\`

## Edge cases and failure modes
- An empty file prints "words: 0".
`;
const PLANNER_STEPS = `# Build steps

## Step 1: Count words
- **Goal:** \`countWords\` exists and the CLI prints the count.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`package.json\`, \`package-lock.json\`, \`.gitignore\`, \`tsconfig.json\`, \`src/count.ts\`, \`test/count.test.ts\`
- **Interfaces:** \`countWords(text: string): number\` in \`src/count.ts\`
- **Do:** write \`src/count.ts\` and its test.
- **Check:** \`npm test\` passes
- **Tests:** \`test/count.test.ts\` (E1, E2, E3)
- **Safe to repeat:** yes
- **Needs a person:** none
`;
const PLANNER_AGENTS = `# demo

## Commands
- Test: \`npm test\`
`;
const PLANNER_DECISIONS = `# demo build decisions

## Open questions (answer before the run)

None.
`;
const PLANNER_INTENT = JSON.stringify({ playback: { for_whom: "Writers", problem: "Knowing a file's length", flows: ["Count the words in a file"], out_of_scope: ["Counting lines"], assumptions: ["Words are split on whitespace (which is my guess)., when a file has any", "The count goes to `stdout` (DEC-13, R1–R12)", "Files are UTF-8"] }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow: "Count the words in a file", kind: n === 3 ? "error" : "normal", given: n === 2 ? "'Drink  water' and 'Drink water'" : `file ${n}`, then: `words: ${n}` })) });
const PLANNER_PREVIEW = JSON.stringify({ previews: [1, 2, 3].map((n) => ({ example: `E${n}`, output: `words: ${n}` })), screens: [{ id: "SCR1", name: "Word count", examples: ["E1"], layout: { type: "header", label: "Word counter", children: [{ type: "form", label: "Choose a file", children: [{ type: "field", label: "File" }, { type: "button", label: "Count words" }] }, { type: "text", label: "words: 1" }] } }] });
const PLANNER_LOOK = JSON.stringify({ look_md: "# Look\n\n- Layout: one column\n- Colours: #112233 background, #fafafa text\n- Type: system sans\n- Spacing: 8px scale\n- Component style: plain buttons\n- Copy from reference: calm spacing\n- Not copy: Notion branding\n- [NOT PINNED: hover colours]" });
const PLANNER_GENERALIZE = JSON.stringify({ additions: [{ type: "cli", id: "cli_missing_input_code", question: "Which exit code does a missing input file give?", why: "Asked in an outline round." }] });
const plannerOutlineCalls = {};
function plannerOutlineAnswer(model, id) {
  const n = (plannerOutlineCalls[model] = (plannerOutlineCalls[model] ?? 0) + 1);
  const guesses = n === 1 && model.includes("haiku") ? [{ what: "Exit code when the file is missing", assumed: "1" }] : [];
  return JSON.stringify({ model, could_build: true, steps: [{ step: 1, files: ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/count.ts", "test/count.test.ts"], libraries: [{ name: "typescript", version: "5.7.2" }], data: [], routes_or_commands: ["demo FILE"], interfaces: [{ name: "countWords", signature: "countWords(text: string): number" }], tests: [{ file: "test/count.test.ts", asserts: "counts" }], guesses }], missing: [], examples: [1, 2, 3].map((n2) => ({ id: `E${n2}`, satisfied: true, output: `words: ${n2}` })) });
}

/** The answer to one prompt: `name` is the prompt's [onplan:name] tag, `userText` the rest of it. */
export function planAnswer(name, userText, model) {
  const is = (t) => name === t;
  if (is("look")) return (PLANNER_LOOK);
  if (is("intent")) return (PLANNER_INTENT);
  if (is("preview")) return (PLANNER_PREVIEW);
  if (is("generalize")) return (PLANNER_GENERALIZE);
  if (is("draft") || is("import")) {
    const ids = [...userText.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
    const keep = [...userText.matchAll(/^- \*\*DEC-\d+\*\*.*$/gm)].map((m) => m[0]);
    const decisions_md = keep.length ? `# Decisions\n\n## Stated by the person at intake (2026-12-22)\n\n${keep.join("\n")}\n` : PLANNER_DECISIONS;
    const ui = new Set(["pages", "design_source", "accessibility", "browsers", "styling", "device_features", "controls"]);
    const catalog = ids.map((q) => (q === "product.name" ? { id: q, status: "answered", answer: userText.includes("NAMEME") ? "Lap Counter" : "", where: "recommended" } : q === "product.paid" ? { id: q, status: "answered", answer: "no", where: "recommended" } : q === "versions" ? { id: q, status: "open", where: "the idea leaves this open" } : q === "styling" ? { id: q, status: "answered", answer: "x", where: "idea" } : ui.has(q) ? { id: q, status: "answered", answer: "x", where: "LOOK.md" } : { id: q, status: "answered", answer: "x", where: "idea" }));
    return (JSON.stringify({ spec_md: PLANNER_SPEC, build_steps_md: PLANNER_STEPS, agents_md: PLANNER_AGENTS, decisions_md, catalog }));
  }
  if (is("sort")) {
    const items = [...userText.matchAll(/^- (I\d+) \[/gm)].map((m) => m[1]);
    if (items.length >= 2) {
      return (JSON.stringify({ choices: [
        { item_ids: [items[0]], question: "Which TypeScript version?", steps: [1], topic: "stack", kind: "default", proposed_decision: "Pin typescript 5.7.2.", reason: "Newest stable." },
        { item_ids: items.slice(1), question: "What should an empty file show?", steps: [1], topic: "other", kind: "person", options: [{ label: "Zero", decision: "Show words: 0.", changes: "Always a number." }, { label: "A message", decision: "Say the file is empty.", changes: "Clearer." }], recommended: 0, reason: "It follows DEC-01." },
        // A building detail the sorter wrongly calls the person's: it must never reach the page.
        { item_ids: [items[0]], question: "Which test framework runs the tests?", steps: [1], audience: "user", topic: "other", kind: "person", options: [{ label: "node:test", decision: "Use node:test.", changes: "Built in." }, { label: "Vitest", decision: "Use Vitest.", changes: "Extra dependency." }], recommended: 0, reason: "No new dependency." },
      ] }));
    }
    return (JSON.stringify({ choices: [{ item_ids: items, question: "Which exit code for a missing file?", steps: [1], topic: "other", kind: "person", options: [{ label: "1", decision: "Exit 1 when the file is missing.", changes: "Same as problems found." }, { label: "2", decision: "Exit 2 when the file is missing.", changes: "Bad usage." }], recommended: 0, reason: "Simple." }] }));
  }
  if (is("revise")) return (JSON.stringify({ spec_md: PLANNER_SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: PLANNER_STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"), agents_md: PLANNER_AGENTS, changes: [] }));
  if (is("outline")) return (plannerOutlineAnswer(model, model));
  return undefined;
}

/** The same for a whole copied prompt. */
export const answerPrompt = (prompt, model) => planAnswer(/\[onplan:([\w-]+)\]/.exec(prompt)?.[1], prompt, model);
