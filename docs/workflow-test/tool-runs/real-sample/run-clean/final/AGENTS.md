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
