# onplan

onplan (the GitHub repo is still named `tlweave2/PLUMBLINE`) keeps an AI on track while it builds and carries the plan through to done: the person's own AI writes the plan with onplan checking each step, a Stop hook keeps the agent working until the current milestone's check passes, and a milestone ticks only when its check passes on GitHub. onplan runs no AI of its own. Product plan and numbered decisions: BUILD.md. Full spec for the current build: SPEC.md. Every detailed choice: DECISIONS.md. Build order: BUILD_STEPS.md. Status: PROGRESS.md.

## Commands
- Install: `npm ci`
- Run locally: `ONPLAN_OPEN_TEAMS=1 npm run dev` (http://localhost:3000; data in a local PGlite folder)
- Build packages: `npm run build`
- Build packages and web app: `npm run build:web`
- Test (all): `npm test` (builds first, then runs every workspace's tests)
- Test (one file): `npm run build -w packages/core && node --test packages/core/dist/test/plan.test.js` (swap the workspace and file name)
- End to end against mock GitHub and Anthropic: `npm run build:web && npm run e2e`
- Typecheck: `npm run build` (tsc fails on type errors; there is no separate linter)

## Done means
- `npm test` passes and the total test count has not gone down.
- `npm run build:web` passes when the step touches `apps/web`, and `npm run e2e` passes when it touches a flow the e2e covers.
- The step's own Check in BUILD_STEPS.md passes.
- PROGRESS.md is updated with the commit, the command run and its result. Show the command and its output when you say a step is done.

## Environment
- Runtime: Node 22 (CI uses 22; `engines` allows 20 and up).
- Local use needs no `.env`. Copy `.env.example` to `.env` only to try real services, and never commit it.
- Tests never call real GitHub or any model. Point code at mocks with `GITHUB_API_URL`, `ANTHROPIC_BASE_URL` and similar overrides (see `scripts/e2e/mocks.mjs`).
- Storage: PGlite (Postgres in WASM) locally and in tests, Postgres in production (BUILD.md D9).

## Layout
- `packages/core`: pure TypeScript: plan parser, plan lint, agent-file sync, AI plan generation. No database or network in tests (D7).
- `packages/server`: hub (SQL behind a small Db interface), GitHub client, webhook, milestone checks, OAuth, planning runs.
- `packages/mcp`: the `onplan-mcp` CLI and the stdio MCP server.
- `apps/web`: Next.js app: team pages, dashboard, OAuth, API routes.
- `docs/PLANNING-WORKFLOW.md`: the planning workflow onplan runs for a project (spec for build phases 4 and 5).
- `templates/agent-files`: agent-file templates, intake questions and the completeness checklist. Files end in `.tmpl` so no agent loads them as instructions.
- `.github/copilot-instructions.md` and `.cursor/rules/onplan.mdc`: generated from this file by `onplan-mcp sync-agents`. Never edit them by hand.
- Tests live in each package's `test` folder and compile to each package's dist/test folder.

## Conventions
- Raw SQL behind the Db interface; no ORM (D9).
- Anything that calls GitHub, Coolify or a model goes through an injectable client so tests can pass a fake.
- The PR check is advisory and never blocks a merge (D4). It comments only when confident (D10).
- Commits: one per build step, message "step NN: short name". PRs: Before, After, How, and the checks run.

## Never
- Never commit secrets, `.env` or real keys, and never print an environment variable's value.
- Never skip, disable or delete a test to get green, and never change an expected value to make a test pass.
- Never write to a user's default branch from onplan. Changes to a user's repo go out as a branch plus a pull request.
- Never push to, merge into or rebase `main`: Coolify deploys onplan.dev from it.
- Never deploy, change DNS or touch the production database. A person does those.
- Never post anything publicly outside this repo (D8).
- Never run `onplan-mcp sync-agents` on this repo before BUILD_STEPS step 5 is done: today it would overwrite this file.

## Gotchas
- CLAUDE.md is only an import of this file plus Claude notes. Edit this file, not CLAUDE.md.
- `npm test` builds first, so a type error shows up as a failed test run.

## Working on a step
1. Read the step in BUILD_STEPS.md and its row in PROGRESS.md.
2. Do one step at a time and build exactly what the DECISIONS.md entries it lists say. If a step needs a choice that DECISIONS.md, SPEC.md and BUILD.md don't settle, don't make it: mark the step blocked in PROGRESS.md with the question.
3. Run its Check, commit, then update PROGRESS.md.

## Front end
- Dev server: `npm run dev` then http://localhost:3000
- Production build: `npm run build:web` (must pass before a web step is done)
- UI check: `npm run e2e` loads the pages and looks for expected text; there are no screenshots.
- Styling: plain CSS and inline styles in `apps/web/app`. Don't add a UI library.
- Accessibility: aim for WCAG 2.1 AA (labels on every form field, keyboard reachable, readable contrast). No automated checker yet.
- Browsers: current Chrome, Safari, Firefox and Edge, on desktop and phone.

## Server
- Start the production server locally: `npm run build:web && npm run start -w apps/web` (port 3000, or `PORT`). Health check: http://localhost:3000/api/health
- Database: Postgres when `DATABASE_URL` is set, else PGlite. Tables are created on first use by `migrate` in `packages/server/src/db.ts`. There is no migration tool: add new tables with "create table if not exists" and new columns with "alter table ... add column if not exists" there, and never change or drop an existing statement.
- Seed data: none; tests build their own data, and `/demo` creates its sample project itself.
- API contract: `docs/API.md`. Update it in the same commit as any route change.
- Auth: session cookie for browsers, agent token or OAuth bearer for agents, signed webhook for GitHub. Never log tokens, cookies or personal data.

## Full stack
- Run everything: `npm run dev` (one process; no separate API server).
- Validation lives on the server. Shared types live in `packages/core`.

## CLI
- Run from source: `npm run build && node packages/mcp/dist/src/cli.js --help`
- Exit codes: 0 ok, 1 problems found or bad usage. Output meant for scripts (`--json`) must not change shape without saying so in the PR.
- Supported: Windows (Git Bash or PowerShell), macOS, Linux.

## Library
- `packages/core`, `packages/server` and `packages/mcp` are internal workspace packages. Their public surface is `packages/core/src/index.ts`, `packages/server/src/index.ts` and `packages/mcp/src/index.ts`.
- They are not published (D1). If that changes, bump the version and add a CHANGELOG entry for every breaking change. Agents never publish.

## AI features
- The default model id is set once in `packages/core/src/llm.ts` and overridden only by `ONPLAN_MODEL` and `ONPLAN_DRIFT_MODEL`.
- Prompts live next to the code that uses them (`packages/server/src/drift.ts`, `packages/server/src/merge.ts`, `packages/server/src/review.ts`, `packages/core/src/generate.ts`). Change a prompt only with an eval run.
- Evals: `node scripts/drift-eval.mjs` (needs a real `ANTHROPIC_API_KEY`, so a person runs it). Tests use the stand-in model in the test files.
- The model proposes; a person applies (D13). It never edits milestones or decisions on its own.
- Never log API keys or full prompts containing a user's repo content.

## Workspace
- Package manager: npm workspaces. One package's tests: `npm run build && npm test -w packages/server`
- Package map: `packages/core` (pure logic), `packages/server` (hosted backend), `packages/mcp` (CLI and local MCP), `apps/web` (Next.js app).
- Cross-package changes: change `packages/core` first, then its users, then `apps/web`.

## Deploy
- Production runs on Coolify on Tim's Contabo VPS at https://onplan.dev, built with Railpack from branch claude/lucid-mayer-p3san4: install `npm ci`, build `npm run build:web`, start `npm run start -w apps/web`, port 3000. Postgres 18 runs as a Coolify resource in the same Coolify project.
- Production env vars are set in Coolify's app settings; `.env.example` lists every one.
- Deploys, env var values, DNS and database changes are done by a person, never by an agent.
- Rollback: in Coolify, redeploy the previous deployment, or revert the commit on the deploy branch and redeploy.

## onplan (shared build plan)
This repo keeps its plan in BUILD.md, served by the `onplan` MCP server (see `.mcp.json`; run `npm run build` first).
- At the start of every session, read the plan (`get_plan`, or BUILD.md directly) and follow it. Do not build anything listed under "Out of scope", and do not contradict a numbered decision.
- If the plan does not answer something you need, raise a question instead of guessing.
- At the end of every session, log what changed, which milestone it serves, and which files you touched.
