// What a good AI answers to each of the planner's prompts, for a small word counter. The mock Anthropic API sends these,
// and the own-AI tests hand them in themselves.
// The app checklist's sections, so a web plan made from these answers covers every topic (DEC-110).
const COVERED = `
## Main job
Count the words in one file, faster than pasting it into an editor.

## Data and records
Nothing is stored; each run reads one file.

## Accounts and access
None. It runs on your own computer with no accounts, so there is nothing to sign in to.

## Look and style
Plain text in the terminal, one line per result.

## Screens and UI
One output line: the count.

## Empty, loading and error states
An empty file prints the zero count; a missing file prints the error in Exact strings.

## Accessibility
Plain text only, so screen readers read it as is.

## Speed and limits
Files up to 100 MB count in under a second.

## Words and tone
Short and plain, in English, all in Exact strings.

## Devices and layout
Any terminal 40 columns wide or more.

## First use
Running it with no file prints how to use it.

## Scope
The first version counts words only; line counts come later.

## Launch
Published to npm from the main branch.

## How the checker grades
- **Function (pass 8):** every command works with no errors.
- **Craft (pass 6):** output lines are exact and tidy.
`;
const TASTE = [
  { question: "What tone should the words have?", suggested: "Short and plain.", why: "It is a small tool.", options: ["Friendly"] },
  { question: "Which devices must it work on?", suggested: "Any terminal.", why: "It runs locally." },
  { question: "How big is the first version?", suggested: "Words only.", why: "That is the idea." },
  { question: "What should it look like?", suggested: "Plain text.", why: "It is a command-line tool." },
];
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
${COVERED}`;
const PLANNER_STEPS = `# Build steps

## Step 1: Count words
- **Goal:** \`countWords\` exists and the CLI prints the count.
- **Done in the app:** 1. Running \`demo notes.txt\` prints \`words: 3\`.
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
// A plan for the mock todo repo (acme/app): the survey's map, then a plan with What exists and the baseline Step 1.
const REPO_MAP_ANSWER = JSON.stringify({
  summary: "A small todo app kept in SQLite.",
  stack: [{ name: "Node with better-sqlite3", evidence: "package.json" }],
  commands: { install: null, run: null, build: null, test: null, lint: null, typecheck: null },
  areas: [{ name: "App", paths: ["src"], what: "The todo list" }],
  features: [{ id: "F1", text: "Keeps a list of todos", evidence: ["src/index.ts"], tests: [], status: "partial" }],
  conventions: [],
  gaps: [{ text: "No tests", evidence: ["src/index.ts"] }],
  unknowns: ["Where it runs"],
});
const REPO_SPEC = `# todo spec

## Purpose
Add a due date to each todo in the existing todo app.

## What exists
- F1: Keeps a list of todos.

## Requirements
- **R1** A todo can have a due date — check: \`test/due.test.js\`. (E1)

## Interfaces
- \`setDue(id: number, date: string): void\` in \`src/due.js\`.

## Exact strings
- Output: "due: YYYY-MM-DD" followed by a newline.

## Data shapes
- \`Due\`: \`{ id: number, date: string }\`

## Edge cases and failure modes
- A date that isn't YYYY-MM-DD is refused with "bad date".
`;
const repoSteps = (userText) => {
  const baseline = /Step 1 is titled "Baseline: the existing tests pass"[^`]*`PROGRESS\.md` only, and its Check is `([^`]+)`/.exec(userText);
  const first = baseline
    ? `## Step 1: Baseline: the existing tests pass\n- **Goal:** the repo's own tests pass before anything changes.\n- **Covers:** none\n- **Decisions:** none\n- **Files:** \`PROGRESS.md\`\n- **Interfaces:** None: nothing later uses this step's output.\n- **Do:** run the tests and write the result in PROGRESS.md.\n- **Check:** \`${baseline[1]}\` passes\n- **Tests:** the existing tests\n- **Safe to repeat:** yes\n- **Needs a person:** none\n`
    : `## Step 1: Add a test command\n- **Goal:** the repo has a test command with one smoke test.\n- **Covers:** none\n- **Decisions:** none\n- **Files:** \`package.json\`, \`package-lock.json\` (new), \`.gitignore\` (new), \`test/smoke.test.js\` (new)\n- **Interfaces:** None: nothing later uses this step's output.\n- **Do:** add a test script to package.json and one smoke test.\n- **Check:** \`npm test\` passes\n- **Tests:** \`test/smoke.test.js\`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n`;
  return `# Build steps\n\n${first}\n## Step 2: Due dates\n- **Goal:** each todo of F1 can have a due date.\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** \`src/due.js\` (new), \`test/due.test.js\` (new)\n- **Interfaces:** \`setDue(id: number, date: string): void\` in \`src/due.js\`\n- **Do:** write \`src/due.js\` and its test.\n- **Check:** \`npm test\` passes\n- **Tests:** \`test/due.test.js\` (E1, E2, E3)\n- **Safe to repeat:** yes\n- **Needs a person:** none\n`;
};
const isRepoPlan = (userText) => /## REPO_MAP\.md|===== FILE: REPO_MAP\.md =====/.test(userText);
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
  if (is("survey")) return REPO_MAP_ANSWER;
  if (is("plancheck")) {
    const list = /## The \w+ checklist\n\n([\s\S]*?)\n\n## /.exec(userText)?.[1] ?? "";
    return JSON.stringify({ topics: [...list.matchAll(/^- \*\*(.+?):\*\*/gm)].map((m) => ({ heading: m[1], verdict: "complete" })), milestones: { verdict: "complete" } });
  }
  if (is("intent")) {
    if (!isRepoPlan(userText)) return /## The person's calls to ask up front/.test(userText) ? JSON.stringify({ ...JSON.parse(PLANNER_INTENT), taste: TASTE }) : PLANNER_INTENT;
    const want = /in their words\n\n(.+)/.exec(userText)?.[1];
    const d = JSON.parse(PLANNER_INTENT);
    return JSON.stringify({ ...d, playback: { ...d.playback, next: want ? [want] : [] } });
  }
  if (is("preview")) return (PLANNER_PREVIEW);
  if (is("generalize")) return (PLANNER_GENERALIZE);
  if (is("draft") || is("import")) {
    const ids = [...userText.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
    const keep = [...userText.matchAll(/^- \*\*DEC-\d+\*\*.*$/gm)].map((m) => m[0]);
    const decisions_md = keep.length ? `# Decisions\n\n## Stated by the person at intake (2026-12-22)\n\n${keep.join("\n")}\n` : PLANNER_DECISIONS;
    const ui = new Set(["pages", "design_source", "accessibility", "browsers", "styling", "device_features", "controls"]);
    const catalog = ids.map((q) => (q === "product.name" ? { id: q, status: "answered", answer: userText.includes("NAMEME") ? "Lap Counter" : "", where: "recommended" } : q === "product.paid" ? { id: q, status: "answered", answer: "no", where: "recommended" } : q === "versions" ? { id: q, status: "open", where: "the idea leaves this open" } : q === "styling" ? { id: q, status: "answered", answer: "x", where: "idea" } : ui.has(q) ? { id: q, status: "answered", answer: "x", where: "LOOK.md" } : { id: q, status: "answered", answer: "x", where: "idea" }));
    if (isRepoPlan(userText)) return JSON.stringify({ spec_md: REPO_SPEC, build_steps_md: repoSteps(userText), agents_md: PLANNER_AGENTS, decisions_md, catalog });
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
  if (is("revise") && isRepoPlan(userText)) {
    const steps = /===== FILE: BUILD_STEPS\.md =====\n([\s\S]*?)(?=\n===== FILE: |$)/.exec(userText)?.[1] ?? repoSteps(userText);
    return JSON.stringify({ spec_md: REPO_SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: steps.replace("- **Covers:** R1\n- **Decisions:** none", "- **Covers:** R1\n- **Decisions:** DEC-01"), agents_md: PLANNER_AGENTS, changes: [] });
  }
  if (is("revise")) return (JSON.stringify({ spec_md: PLANNER_SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: PLANNER_STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"), agents_md: PLANNER_AGENTS, changes: [] }));
  if (is("outline")) return (plannerOutlineAnswer(model, model));
  return undefined;
}

/** The same for a whole copied prompt. */
export const answerPrompt = (prompt, model) => planAnswer(/\[onplan:([\w-]+)\]/.exec(prompt)?.[1], prompt, model);
