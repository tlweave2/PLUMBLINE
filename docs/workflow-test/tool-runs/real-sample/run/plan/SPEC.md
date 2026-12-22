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
