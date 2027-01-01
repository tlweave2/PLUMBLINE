/** A small plan that passes every check, and helpers to build fake model answers. */
export const SPEC = `# demo spec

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

export const STEPS = `# Build steps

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

export const AGENTS = `# demo\n\n## Commands\n- Test: \`npm test\`\n`;
export const DECISIONS = `# demo build decisions\n\n## Open questions (answer before the run)\n\nNone.\n`;

export function outline(model: string, guesses: { what: string; assumed: string }[] = [], files = ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/count.ts", "test/count.test.ts"]) {
  return {
    model,
    could_build: true,
    steps: [{ step: 1, files, libraries: [{ name: "typescript", version: "5.7.2" }], data: [], routes_or_commands: ["demo FILE"], interfaces: [{ name: "countWords", signature: "countWords(text: string): number" }], tests: [{ file: "test/count.test.ts", asserts: "counts" }], guesses }],
    missing: [],
  };
}

export const fence = (x: unknown) => "```json\n" + JSON.stringify(x, null, 2) + "\n```";

/** The same counter as a plan for an existing repo: What exists, a baseline Step 1, then only new work. */
export const REPO_SPEC = `# wc spec

## Purpose
Add line counts to the existing word counter.

## What exists
- F1: Counts the words in text.

## Requirements
- **R1** Prints the line count of a file — check: \`test/lines.test.js\`. (E1)

## Interfaces
- \`countLines(text: string): number\` in \`src/lines.js\`.

## Exact strings
- Output: "lines: N" followed by a newline.

## Data shapes
- \`Lines\`: \`{ lines: number }\`

## Edge cases and failure modes
- An empty file prints "lines: 0".
`;

export const REPO_STEPS = `# Build steps

## Step 1: Baseline: the existing tests pass
- **Goal:** the repo's own tests pass before anything changes.
- **Covers:** none
- **Decisions:** none
- **Files:** \`PROGRESS.md\`
- **Interfaces:** None: nothing later uses this step's output.
- **Do:** run the tests and record the result in PROGRESS.md.
- **Check:** \`npm test\` passes
- **Tests:** the existing tests
- **Safe to repeat:** yes
- **Needs a person:** none

## Step 2: Count lines
- **Goal:** \`countLines\` exists and the CLI prints the line count, next to F1's word count.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`src/lines.js\` (new), \`test/lines.test.js\` (new), \`src/cli.js\`, \`.gitignore\` (new), \`package-lock.json\` (new)
- **Interfaces:** \`countLines(text: string): number\` in \`src/lines.js\`
- **Do:** write \`src/lines.js\` and its test, and print it from \`src/cli.js\`.
- **Check:** \`npm test\` passes
- **Tests:** \`test/lines.test.js\` (E1, E2, E3)
- **Safe to repeat:** yes
- **Needs a person:** none
`;
