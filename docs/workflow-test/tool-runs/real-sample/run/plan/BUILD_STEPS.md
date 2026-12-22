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
