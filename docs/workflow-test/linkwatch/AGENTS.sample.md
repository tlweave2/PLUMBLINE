# linkwatch

A command-line tool that checks a website for broken links and images without alt text. Spec: SPEC.md. Decisions: DECISIONS.md. Build order: BUILD_STEPS.md. Status: PROGRESS.md.

## Commands
- Install: `npm ci`
- Build: `npm run build`
- Test (all): `npm test`
- Test (one file): `npm run build && node --test dist/test/page.test.js`
- Typecheck: `npm run build`

## Done means
- `npm test` passes and the step's Check passes.
- PROGRESS.md is updated with the commit and the command run.

## Environment
- Node 22. No environment variables.

## Layout
- `src`: the CLI and its modules. `test/fixtures`: the local test site.

## Conventions
- One commit per step, "step N: name".

## Never
- Never publish to npm, never commit secrets, never skip a test.

## Gotchas
- Tests never touch the network; they use the fixture server.

## Working on a step
1. Read the step and the decisions it lists.
2. If a choice isn't covered, stop and write the question in PROGRESS.md.
3. Run its Check, commit, update PROGRESS.md.

## CLI
- Run from source: `npm run build && node dist/cli.js --help`
- Exit codes: 0 nothing found, 1 problems found, 2 bad usage, 3 linkwatch failed.
- Supported: Windows, macOS, Linux.
