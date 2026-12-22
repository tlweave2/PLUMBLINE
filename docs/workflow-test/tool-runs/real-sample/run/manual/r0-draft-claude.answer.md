```json
{
  "spec_md": "# Slug spec\n\nLast reviewed: 2026-12-21\n\n## Purpose\n\nSlug is a command-line tool for developers and writers who need a URL slug from a title without editing text by hand or adding a dependency. Running `slug \"Hello, World!\"` prints `hello-world` to stdout and exits 0.\n\n## Users and main flows\n\n1. A developer runs `slug \"Hello, World!\"` → sees `hello-world` on stdout and exit code 0.\n2. A developer runs `slug --json \"Hello, World!\"` → sees `{\"slug\":\"hello-world\"}` on stdout and exit code 0.\n3. A developer runs `slug` with no argument or an empty string → sees `usage: slug TEXT` on stderr and exit code 2.\n\n## Requirements\n\n- **R1** `slug \"Hello, World!\"` prints `hello-world` followed by a newline to stdout, writes nothing to stderr, and exits 0 — check: `test/slug.test.ts` and `test/cli.test.ts` (E1, E2, E3, S1, S2).\n- **R2** `slug --json \"Hello, World!\"` and `slug \"Hello, World!\" --json` print `{\"slug\":\"hello-world\"}` followed by a newline to stdout, write nothing to stderr, and exit 0 — check: `test/cli.test.ts` (E4, E5, E6, S4).\n- **R3** A missing argument, an empty string, only `--json`, or more than one text argument prints `usage: slug TEXT` followed by a newline to stderr, writes nothing to stdout, and exits 2 — check: `test/cli.test.ts` (E7, E8, E9, S3).\n- **R4** Slug runs on Node 22 with no runtime dependencies and is built from TypeScript — check: `package.json` has an empty `dependencies` and `npm test` passes on Node 22 (S5).\n- **R5** The slug algorithm lowercases ASCII letters, replaces each run of characters outside `[a-z0-9]` with one hyphen, and trims leading and trailing hyphens — check: `test/slug.test.ts` (E1, E2, E3, E6).\n\n## Out of scope\n\n- Reading from stdin.\n- Removing stop words.\n- Transliterating non-Latin scripts.\n- A web page or server.\n\n## Decisions\n\n- **D1** (2026-12-21) Node 22, ESM, TypeScript compiled by `tsc` with `rootDir` `.` and `outDir` `dist` — because one build must emit both `dist/src/cli.js` and `dist/test/*.test.js`.\n- **D2** (2026-12-21) Only ASCII letters and digits survive in a slug — because the tool must have no runtime dependencies.\n\n## Tech stack\n\n- Language / framework: TypeScript 5.7.2 on Node 22, ESM, `node:test`.\n- Data: none; input is the command-line argument.\n- Hosting / deploy target: npm package run locally as `slug`.\n- Key libraries: none at runtime; dev dependencies `typescript` and `@types/node` pinned exactly.\n\n## Interfaces\n\n- `slugify(text: string): string` exported from `src/slug.ts`.\n- `run(argv: string[]): Promise<number>` exported from `src/cli.ts`.\n- CLI: `slug [--json] TEXT`, with `--json` accepted before or after `TEXT`.\n\n## Exact strings\n\n- Slug output: the slug followed by one newline `\\n` (for `Hello, World!`: `hello-world\\n`).\n- JSON output: compact JSON followed by one newline `\\n` (for `Hello, World!`: `{\"slug\":\"hello-world\"}\\n`).\n- Usage error on stderr: `usage: slug TEXT\\n`.\n- Exit code success: `0`; exit code bad usage: `2`.\n\n## Data shapes\n\n- `SlugResult`: `{ slug: string }`, the JSON output of `slug --json`.\n- `CliOutput`: `{ stdout: string, stderr: string, exitCode: number }`, what the CLI tests read from a child process.\n\n## Edge cases and failure modes\n\n- Input with only punctuation (`!!`) → prints an empty line for text mode and `{\"slug\":\"\"}` for JSON mode, exit 0.\n- Leading, trailing and repeated spaces, hyphens and underscores → collapse to single hyphens and trim.\n- Non-ASCII letters → treated as separators and removed.\n- No argument, empty string, only `--json`, or more than one text argument → usage on stderr, exit 2.\n- Unexpected runtime failure → Node prints the error to stderr and exits 1.\n\n## Security and privacy\n\nNo secrets, no files read or written, no network access. Input is echoed only after normalisation.\n\n## Open questions\n\nNone.\n",
  "build_steps_md": "# Build steps\n\nSpec: SPEC.md. Status: PROGRESS.md. Work one step at a time.\n\n## Step 1: Slug function and its tests\n- **Goal:** `slugify` turns any title string into a slug and its tests pass.\n- **Covers:** R4, R5\n- **Decisions:** DEC-01, DEC-02, DEC-05, DEC-06, DEC-09, DEC-10\n- **Files:** `package.json`, `package-lock.json`, `.gitignore`, `tsconfig.json`, `src/slug.ts`, `test/slug.test.ts`\n- **Interfaces:** `export function slugify(text: string): string` in `src/slug.ts`\n- **Do:** create the ESM TypeScript package with scripts `build` (`tsc -p tsconfig.json`) and `test` (`npm run build && node --test dist/test`), dev dependencies `typescript` 5.7.2 and `@types/node` 22.10.2 pinned exactly, an empty `dependencies`, `bin` mapping `slug` to `dist/src/cli.js`, and a `.gitignore` listing `node_modules/` and `dist/`. Write `src/slug.ts` with `slugify` as DEC-02 says and `test/slug.test.ts` first.\n- **Check:** `npm test` passes\n- **Tests:** `test/slug.test.ts` (E1, E2, E3, E6)\n- **Safe to repeat:** yes\n- **Needs a person:** none\n\n## Step 2: Command-line entry point\n- **Goal:** the `slug` command prints slugs, JSON and usage errors as SPEC.md pins them.\n- **Covers:** R1, R2, R3\n- **Decisions:** DEC-03, DEC-04, DEC-05, DEC-06, DEC-07, DEC-08\n- **Files:** `src/cli.ts`, `test/cli.test.ts`, `package.json`\n- **Interfaces:** `export async function run(argv: string[]): Promise<number>` in `src/cli.ts`; executable entry `src/cli.ts` with `#!/usr/bin/env node`\n- **Do:** write `test/cli.test.ts` first, spawning `dist/src/cli.js` with `process.execPath` through `child_process.execFileSync` and comparing stdout, stderr and exit code with the `CliOutput` shape. Implement `run` in `src/cli.ts` to parse `--json` anywhere in `argv`, take the single remaining argument as `TEXT`, call `slugify` from `src/slug.ts`, write the exact output or usage string, and return the exit code. Call `run(process.argv.slice(2))` at the top level and set `process.exitCode`.\n- **Check:** `npm test` passes\n- **Tests:** `test/cli.test.ts` (E1, E4, E5, E7, E8, E9)\n- **Safe to repeat:** yes\n- **Needs a person:** none\n",
  "agents_md": "# Slug\n\nA command-line tool that turns a title into a URL slug. Full spec: SPEC.md. Build order: BUILD_STEPS.md. Status: PROGRESS.md.\n\n## Commands\n\n- Install: `npm ci`\n- Run locally: `node dist/src/cli.js \"Hello, World!\"`\n- Build: `npm run build`\n- Test (all): `npm test`\n- Test (one file): `node --test dist/test/slug.test.js`\n- Typecheck: `npm run build`\n\n## Done means\n\n- `npm test` passes.\n- The step's own check in BUILD_STEPS.md passes.\n- PROGRESS.md is updated with the command and its result.\n\n## Environment\n\n- Runtime: Node 22, ESM.\n- No environment variables and no services.\n\n## Layout\n\n- `src/slug.ts`: `slugify`, the pure slug function.\n- `src/cli.ts`: argument parsing and output.\n- `test/`: `node:test` tests, compiled to `dist/test/`.\n\n## Conventions\n\n- Exact dependency versions in `package.json`; commit `package-lock.json`.\n- Commits: `step NN: short name`.\n\n## Never\n\n- Never commit secrets or `.env`.\n- Never skip, disable or delete a test to get green.\n- Never add a runtime dependency.\n\n## Gotchas\n\n- Tests run the built CLI from `dist/src/cli.js`, so run `npm run build` before `node --test dist/test`.\n\n## Working on a step\n\n1. Read the step in BUILD_STEPS.md and its row in PROGRESS.md.\n2. Do one step at a time. If the plan doesn't answer something, stop and ask instead of guessing.\n3. Run its check, then update PROGRESS.md.\n",
  "decisions_md": "# Slug build decisions\n\nLast reviewed: 2026-12-21\n\nIf a step needs a choice that isn't here, the agent doesn't make it: it marks the step blocked in PROGRESS.md with the question.\n\n## Open questions (answer before the run)\n\nNone.\n\n## Cross-cutting\n\n- **DEC-01** Node 22, ESM (`\"type\": \"module\"`), TypeScript with `target` ES2022, `module` NodeNext, `moduleResolution` NodeNext, `rootDir` `.`, `outDir` `dist`, and `strict` true. Why: one build emits both `dist/src/cli.js` and `dist/test/*.test.js`.\n- **DEC-02** `slugify(text)` lowercases ASCII letters, replaces every run of one or more characters outside `[a-z0-9]` with a single `-`, then removes leading and trailing `-`. Why: matches E1 to E3 and E6 with no dependencies.\n- **DEC-03** The CLI grammar is `slug [--json] TEXT`: every `--json` argument is removed from `argv`, the remaining arguments must be exactly one non-empty string, and `--json` is accepted before or after `TEXT`. Why: S2 to S4 and E5.\n- **DEC-04** Output: text mode writes `<slug>\\n` to stdout; JSON mode writes `JSON.stringify({ slug }) + \"\\n\"` to stdout; a usage error writes `usage: slug TEXT\\n` to stderr and nothing to stdout. Exit code 0 on success, 2 on bad usage. Why: S2 to S4 and E1 to E9.\n- **DEC-05** Tests use `node:test` and `node:assert/strict` in `test/*.test.ts`; `npm test` is `npm run build && node --test dist/test`. Why: Node 22 built-ins and the directory argument work on every shell.\n- **DEC-06** Tests spawn the built CLI with `process.execPath` and `child_process.execFileSync`; there is no network and no fixture server. Why: pure function and local child process only.\n- **DEC-07** No argument, an empty string, only `--json`, or more than one text argument each print the usage error and exit 2. Why: S3 and E7 to E9.\n- **DEC-08** `package.json` version is `0.1.0`; there is no `--version` flag. Why: the idea asks for no version output.\n- **DEC-09** `dependencies` is empty; `devDependencies` pins `typescript` at `5.7.2` and `@types/node` at `22.10.2` exactly, with `package-lock.json` committed and `npm ci` as the install command. Why: S5 and Q8 defaults.\n- **DEC-10** Any character outside ASCII `[a-z0-9]` after lowercasing is a separator; non-ASCII letters are not transliterated. Why: no dependencies and the confirmed assumptions.\n",
  "catalog": [
    {
      "id": "versions",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "lockfile",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "gitignore",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "module_system",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "test_command",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "test_isolation",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "test_time",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "interfaces",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "data_shapes",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "exact_strings",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "output_format",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "errors_per_outcome",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "input_formats",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "normalisation",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "control_files_failing",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "limits",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "scope_per_mode",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "missing_fields",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "unexpected_content",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "either_or",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "formulas",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "storage_location",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "wiring_step",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "files_per_step",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "step_zero",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "person_tasks",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "open_questions_honest",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "first_input_fails",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "open_lists",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "fixture_methods",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "outcome_to_result",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "version_string",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "concurrency_counts",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "cli_grammar",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "cli_exit_codes",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "cli_stdout_stderr",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "cli_flag_owner",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    },
    {
      "id": "cli_bin_path",
      "status": "answered",
      "answer": "Pinned in DECISIONS.md, SPEC.md and BUILD_STEPS.md.",
      "where": "idea, confirmed examples and DEC-01 to DEC-10"
    }
  ],
  "interpretations": []
}
```
