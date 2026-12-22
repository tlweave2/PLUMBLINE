# r2-outline-claude-outline

Paste everything between the two lines into a fresh chat with claude-outline. Save its whole answer as:
r2-outline-claude-outline.answer.md (in this folder). Then run the same plan command again.

---

## Instructions

[onplan:outline]
You are one of several AI models reading the same build plan, separately. Your readings are compared: wherever two models would build something differently, or any model has to guess, the plan is unclear. Read the plan files and, without writing code, say exactly how you would build each step.

Rules:
- Answer from the plan files only.
- Copy every file path, library and version, interface name and signature, data shape and command exactly as the plan writes them. Use the interface names the plan uses.
- "files": every file you would create or change in that step, even ones the step's Files line leaves out.
- "guesses": everything the plan doesn't state that you would have to assume, where two competent builders could choose differently and the difference would show: in a file path, a public name or signature, a data shape, a dependency or its version, a command or flag, text or output a user or a test reads, an exit code or status, or behaviour a test could check. Include it however small or obvious it seems. Leave out choices nobody outside the file can see: private helper names, local variables, how code is arranged inside a file, comments and formatting. If the plan states it, it is not a guess.
- "missing": anything you would have to ask a person before building.
- "examples": for every confirmed example in EXAMPLES.md (if there is one), say whether the build you outlined produces exactly its "Then" result, and write the output your build would produce.

Return only one JSON object, in a single code block, with exactly these keys:
{
  "model": "your model name and version",
  "could_build": true or false,
  "steps": [
    {
      "step": 1,
      "files": ["every file you would create or change"],
      "libraries": [{"name": "package", "version": "exact version, or none if the plan pins none"}],
      "data": [{"table_or_file": "name", "fields": ["field: type"]}],
      "routes_or_commands": ["HTTP routes, CLI commands or screens this step adds"],
      "interfaces": [{"name": "function, type or file format", "signature": "exact signature or shape"}],
      "tests": [{"file": "test file", "asserts": "what it checks"}],
      "guesses": [{"what": "something the plan doesn't say", "assumed": "what you would do"}]
    }
  ],
  "examples": [{"id": "E1", "satisfied": true or false, "output": "exactly what your build would produce for this example", "why": "if not satisfied, why"}],
  "missing": [{"where": "FILE: step N or section", "question": "what you would have to ask"}]
}


## Input

## The plan files

===== FILE: SPEC.md =====

# Slug spec

Last reviewed: 2026-12-21

## Purpose

Slug is a command-line tool for developers and writers who need a URL slug from a title without editing text by hand or adding a dependency. Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0.

## Users and main flows

1. A developer runs `slug "Hello, World!"` → sees `hello-world` on stdout and exit code 0.
2. A developer runs `slug --json "Hello, World!"` → sees `{"slug":"hello-world"}` on stdout and exit code 0.
3. A developer runs `slug` with no argument or an empty string → sees `usage: slug TEXT` on stderr and exit code 2.

## Requirements

- **R1** `slug "Hello, World!"` prints `hello-world` followed by a newline to stdout, writes nothing to stderr, and exits 0 — check: `test/slug.test.ts` and `test/cli.test.ts` (E1, E2, E3, S1, S2).
- **R2** `slug --json "Hello, World!"` and `slug "Hello, World!" --json` print `{"slug":"hello-world"}` followed by a newline to stdout, write nothing to stderr, and exit 0 — check: `test/cli.test.ts` (E4, E5, E6, S4).
- **R3** A missing argument, an empty string, only `--json`, an argument starting with `--` other than `--json`, or more than one text argument prints `usage: slug TEXT` followed by a newline to stderr, writes nothing to stdout, and exits 2 — check: `test/cli.test.ts` (E7, E8, E9, S3, DEC-11).
- **R4** Slug runs on Node 22 with no runtime dependencies and is built from TypeScript — check: `package.json` has an empty `dependencies` and `npm test` passes on Node 22 (S5).
- **R5** The slug algorithm lowercases ASCII letters, replaces each run of characters outside `[a-z0-9]` with one hyphen, and trims leading and trailing hyphens — check: `test/slug.test.ts` (E1, E2, E3, E6).

## Out of scope

- Reading from stdin.
- Removing stop words.
- Transliterating non-Latin scripts.
- A web page or server.

## Decisions

- **D1** (2026-12-21) Node 22, ESM, TypeScript compiled by `tsc` with `rootDir` `.` and `outDir` `dist` — because one build must emit both `dist/src/cli.js` and `dist/test/*.test.js`.
- **D2** (2026-12-21) Only ASCII letters and digits survive in a slug — because the tool must have no runtime dependencies.

## Tech stack

- Language / framework: TypeScript 5.7.2 on Node 22, ESM, `node:test`.
- Data: none; input is the command-line argument.
- Hosting / deploy target: npm package run locally as `slug`.
- Key libraries: none at runtime; dev dependencies `typescript` and `@types/node` pinned exactly.

## Interfaces

- `slugify(text: string): string` exported from `src/slug.ts`.
- `run(argv: string[]): Promise<number>` exported from `src/cli.ts`.
- CLI: `slug [--json] TEXT`, with `--json` accepted before or after `TEXT`.

## Exact strings

- Slug output: the slug followed by one newline `\n` (for `Hello, World!`: `hello-world\n`).
- JSON output: compact JSON followed by one newline `\n` (for `Hello, World!`: `{"slug":"hello-world"}\n`).
- Usage error on stderr: `usage: slug TEXT\n`.
- Exit code success: `0`; exit code bad usage: `2`.

## Data shapes

- `SlugResult`: `{ slug: string }`, the JSON output of `slug --json`.
- `CliOutput`: `{ stdout: string, stderr: string, exitCode: number }`, what the CLI tests read from a child process.

## Edge cases and failure modes

- Input with only punctuation (`!!`) → prints an empty line for text mode and `{"slug":""}` for JSON mode, exit 0.
- Leading, trailing and repeated spaces, hyphens and underscores → collapse to single hyphens and trim.
- Non-ASCII letters → treated as separators and removed.
- No argument, empty string, only `--json`, or more than one text argument → usage on stderr, exit 2.
- Unexpected runtime failure → Node prints the error to stderr and exits 1.

## Security and privacy

No secrets, no files read or written, no network access. Input is echoed only after normalisation.

## Open questions

None.


===== FILE: BUILD_STEPS.md =====

# Build steps

Spec: SPEC.md. Status: PROGRESS.md. Work one step at a time.

## Step 1: Slug function and its tests
- **Goal:** `slugify` turns any title string into a slug and its tests pass.
- **Covers:** R4, R5
- **Decisions:** DEC-01, DEC-02, DEC-05, DEC-06, DEC-09, DEC-10
- **Files:** `package.json`, `package-lock.json`, `.gitignore`, `tsconfig.json`, `src/slug.ts`, `test/slug.test.ts`
- **Interfaces:** `export function slugify(text: string): string` in `src/slug.ts`
- **Do:** create the ESM TypeScript package with scripts `build` (`tsc -p tsconfig.json`) and `test` (`npm run build && node --test dist/test`), dev dependencies `typescript` 5.7.2 and `@types/node` 22.10.2 pinned exactly, an empty `dependencies`, `bin` mapping `slug` to `dist/src/cli.js`, and a `.gitignore` listing `node_modules/` and `dist/`. Write `src/slug.ts` with `slugify` as DEC-02 says and `test/slug.test.ts` first.
- **Check:** `npm test` passes
- **Tests:** `test/slug.test.ts` (E1, E2, E3, E6)
- **Safe to repeat:** yes
- **Needs a person:** none

## Step 2: Command-line entry point
- **Goal:** the `slug` command prints slugs, JSON and usage errors as SPEC.md pins them.
- **Covers:** R1, R2, R3
- **Decisions:** DEC-03, DEC-04, DEC-05, DEC-06, DEC-07, DEC-08, DEC-11
- **Files:** `src/cli.ts`, `test/cli.test.ts`, `package.json`
- **Interfaces:** `export async function run(argv: string[]): Promise<number>` in `src/cli.ts`; executable entry `src/cli.ts` with `#!/usr/bin/env node`
- **Do:** write `test/cli.test.ts` first, spawning `dist/src/cli.js` with `process.execPath` through `child_process.execFileSync` and comparing stdout, stderr and exit code with the `CliOutput` shape. Implement `run` in `src/cli.ts` to parse `--json` anywhere in `argv`, reject any other argument starting with `--` with the usage error and exit 2, take the single remaining argument as `TEXT`, call `slugify` from `src/slug.ts`, write the exact output or usage string, and return the exit code. Call `run(process.argv.slice(2))` at the top level and set `process.exitCode`.
- **Check:** `npm test` passes
- **Tests:** `test/cli.test.ts` (E1, E4, E5, E7, E8, E9)
- **Safe to repeat:** yes
- **Needs a person:** none


===== FILE: AGENTS.md =====

# Slug

A command-line tool that turns a title into a URL slug. Full spec: SPEC.md. Build order: BUILD_STEPS.md. Status: PROGRESS.md.

## Commands

- Install: `npm ci`
- Run locally: `node dist/src/cli.js "Hello, World!"`
- Build: `npm run build`
- Test (all): `npm test`
- Test (one file): `node --test dist/test/slug.test.js`
- Typecheck: `npm run build`

## Done means

- `npm test` passes.
- The step's own check in BUILD_STEPS.md passes.
- PROGRESS.md is updated with the command and its result.

## Environment

- Runtime: Node 22, ESM.
- No environment variables and no services.

## Layout

- `src/slug.ts`: `slugify`, the pure slug function.
- `src/cli.ts`: argument parsing and output.
- `test/`: `node:test` tests, compiled to `dist/test/`.

## Conventions

- Exact dependency versions in `package.json`; commit `package-lock.json`.
- Commits: `step NN: short name`.

## Never

- Never commit secrets or `.env`.
- Never skip, disable or delete a test to get green.
- Never add a runtime dependency.

## Gotchas

- Tests run the built CLI from `dist/src/cli.js`, so run `npm run build` before `node --test dist/test`.

## Working on a step

1. Read the step in BUILD_STEPS.md and its row in PROGRESS.md.
2. Do one step at a time. If the plan doesn't answer something, stop and ask instead of guessing.
3. Run its check, then update PROGRESS.md.


===== FILE: DECISIONS.md =====

# Slug build decisions

Last reviewed: 2026-12-21

If a step needs a choice that isn't here, the agent doesn't make it: it marks the step blocked in PROGRESS.md with the question.

## Open questions (answer before the run)

None.

## Cross-cutting

- **DEC-01** Node 22, ESM (`"type": "module"`), TypeScript with `target` ES2022, `module` NodeNext, `moduleResolution` NodeNext, `rootDir` `.`, `outDir` `dist`, and `strict` true. Why: one build emits both `dist/src/cli.js` and `dist/test/*.test.js`.
- **DEC-02** `slugify(text)` lowercases ASCII letters, replaces every run of one or more characters outside `[a-z0-9]` with a single `-`, then removes leading and trailing `-`. Why: matches E1 to E3 and E6 with no dependencies.
- **DEC-03** The CLI grammar is `slug [--json] TEXT`: every `--json` argument is removed from `argv`, the remaining arguments must be exactly one non-empty string, and `--json` is accepted before or after `TEXT`. Why: S2 to S4 and E5.
- **DEC-04** Output: text mode writes `<slug>\n` to stdout; JSON mode writes `JSON.stringify({ slug }) + "\n"` to stdout; a usage error writes `usage: slug TEXT\n` to stderr and nothing to stdout. Exit code 0 on success, 2 on bad usage. Why: S2 to S4 and E1 to E9.
- **DEC-05** Tests use `node:test` and `node:assert/strict` in `test/*.test.ts`; `npm test` is `npm run build && node --test dist/test`. Why: Node 22 built-ins and the directory argument work on every shell.
- **DEC-06** Tests spawn the built CLI with `process.execPath` and `child_process.execFileSync`; there is no network and no fixture server. Why: pure function and local child process only.
- **DEC-07** No argument, an empty string, only `--json`, or more than one text argument each print the usage error and exit 2. Why: S3 and E7 to E9.
- **DEC-08** `package.json` version is `0.1.0`; there is no `--version` flag. Why: the idea asks for no version output.
- **DEC-09** `dependencies` is empty; `devDependencies` pins `typescript` at `5.7.2` and `@types/node` at `22.10.2` exactly, with `package-lock.json` committed and `npm ci` as the install command. Why: S5 and Q8 defaults.
- **DEC-10** Any character outside ASCII `[a-z0-9]` after lowercasing is a separator; non-ASCII letters are not transliterated. Why: no dependencies and the confirmed assumptions.

## Decided in round 1 (2026-12-22)

- **DEC-11** Any argument that starts with -- other than --json is bad usage: print usage: slug TEXT to stderr, print nothing to stdout, and exit 2. Why: The person picked "Reject as bad usage" (the recommended option). Unknown flags never silently become slugs; scripts get a clear error. Steps: 2.


===== FILE: INTENT.md =====

# Intent

Confirmed by the person on 2026-12-22. Every requirement, decision and step traces to a sentence of the idea (S-numbers), a confirmed example (E-numbers) or a decision (DEC-numbers).

## Summary
- For: Developers and writers who need a URL slug from a title at the command line or in a script.
- Problem: Turning arbitrary title text into a clean lowercase hyphenated URL slug without hand editing or a dependency.
- Flow 1: Turn a title into a slug
- Flow 2: Print the slug as JSON
- Flow 3: Reject missing or empty input
- Not building: Reading from stdin
- Not building: Choosing which words to drop (stop words)
- Not building: Transliterating non-Latin scripts
- Not building: A web page or server
- Assumption: A slug lowercases the text, replaces each run of non-alphanumeric characters with one hyphen, and trims leading and trailing hyphens.
- Assumption: The argument order accepts the flags before or after the text, and --json goes to stdout with no other output.
- Assumption: Non-ASCII letters are treated as separators rather than transliterated, since the idea asks for no runtime dependencies.

## The idea, sentence by sentence

- S1: # Slug A command-line tool that turns a title into a URL slug.
- S2: Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0.
- S3: With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2.
- S4: With `--json` it prints {"slug":"hello-world"} to stdout.
- S5: It must run on Node 22 with no runtime dependencies.


===== FILE: EXAMPLES.md =====

# Examples

Confirmed by the person. Each one is an acceptance test: some step's Tests line names its E-number, and the build is not done until it passes.

## E1 (normal) Turn a title into a slug
- Given: slug "Hello, World!"
- Then: stdout: hello-world\n, stderr: empty, exit code 0

## E2 (edge) Turn a title into a slug
- Given: slug "  Many   spaces -- and_symbols__here  "
- Then: stdout: many-spaces-and-symbols-here\n, stderr: empty, exit code 0

## E3 (edge) Turn a title into a slug
- Given: slug "!!"
- Then: stdout: \n (empty line), stderr: empty, exit code 0

## E4 (normal) Print the slug as JSON
- Given: slug --json "Hello, World!"
- Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

## E5 (normal) Print the slug as JSON
- Given: slug "Hello, World!" --json
- Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

## E6 (edge) Print the slug as JSON
- Given: slug --json "!!"
- Then: stdout: {"slug":""}\n, stderr: empty, exit code 0

## E7 (error) Reject missing or empty input
- Given: slug
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

## E8 (error) Reject missing or empty input
- Given: slug ""
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

## E9 (error) Reject missing or empty input
- Given: slug --json
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2


---
