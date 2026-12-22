# Progress

Last updated: 2026-12-21 by Claude (finishing onplan on `claude/overnight-build`, PR #3)

This file records the 2026-12-21 work: what is done, what failed, and what is left. Steps and their checks are in BUILD_STEPS.md; what onplan is and why is in SPEC.md and docs/ONPLAN.md.

## Step inventory (checked against code, 2026-12-21)

Active steps in BUILD_STEPS.md and their real state before this run:

- **Step 1 Baseline:** partly done — tests, build and e2e commands exist and ran before; no baseline recorded on the phase branch.
- **Step 2 Production start check:** partly done — `GET /health` and startup migrations exist; `GET /api/health` has no `commit` field and `scripts/start-check.mjs` is missing.
- **Step 3 Environment coverage and Coolify guide:** partly done — `packages/server/test/env.test.ts` exists but checks `docs/DEPLOY.md`, not `docs/COOLIFY.md`; `docs/COOLIFY.md` is missing.
- **Step 4 Live smoke test:** not started — `scripts/live-smoke.mjs` is missing.
- **Step 5 AGENTS.md as source when CLAUDE.md imports it:** not started — `chooseSource` has no import detection.
- **Step 6 agentLint:** not started — `packages/core/src/agentlint.ts` is missing.
- **Step 7 Build-type detection:** not started — `packages/core/src/buildtypes.ts` is missing.
- **Step 8 Git checks and doctor:** not started — `packages/mcp/src/gitchecks.ts` and `doctor --json` are missing.
- **Step 9 Hosted checks on push and PR:** not started — `agentcheck.ts` and `agent_checks` are missing.
- **Step 10 Show the findings:** not started — no Agent files block, `get_plan` line or digest line.
- **Step 11 Branch, commit, PR:** not started — `proposeFilesPr` and `assertProposalRef` are missing; `proposePlanPr` writes directly with the contents API.
- **Step 12 Fixes as pull requests:** not started — `templates.ts`, `agentfix.ts`, `propose-fix` and `fix` are missing.
- **Step 13 Repo copy as source of truth:** not started — no `source_of_truth` column or `source-setting` action.
- **Step 14 Intake:** not started — `packages/core/src/intake.ts`, `plansession.ts` and the plan page are missing.
- **Step 15 Draft:** not started — `packages/core/src/planflow.ts` and the `plan-step` route are missing.
- **Step 16 Find open choices and decide:** not started.
- **Step 17 Check the plan:** not started — `agentlint` B6 to B8 and F12 are missing.
- **Step 18 Lock:** not started — `plan_locks` and `lockPlan` are missing.
- **Step 19 New choices during the build:** not started.
- **Step 20 Two models outline the build:** not started.
- **Step 21 Acceptance criteria per step:** not started.
- **Step 22 Learning from earlier builds:** not started — `lessons` table is missing.
- **Step 23 Repo state from GitHub:** not started — `mission.ts` and `repo_state` are missing.
- **Step 24 What's live:** not started — `deploys.ts`, `/api/coolify/[token]` and deploy settings are missing.
- **Step 25 Mission control page:** not started — `/mission` and `/api/mission/refresh` are missing.
- **Step 26 Race runner:** not started — `packages/mcp/src/race.ts` and `race` CLI are missing.
- **Step 27 Scoreboard:** not started — `POST /api/races`, `races` table and the Scoreboard block are missing.
- **Step 28 `--check` GitHub Action and drift report:** partly done — `packages/planner/src/maintain.ts` has `checkRepo`/`formatFindings` and the template exists; `.github/workflows/plan-check.yml`, `POST /api/plan-check`, storage and the tests are missing.

## Product correction (Tim, 2026-12-21)

onplan is a **web product**. "CLI" meant that a coding CLI (Claude Code, Codex, Cursor) does the programming, while onplan plans the project and keeps the coding CLI on track. Q10 is reversed by DEC-81: build steps 1 to 27 are all active again (2 to 4 deploy, 9 and 10 hosted checks and findings, 14 to 22 the workflow as web pages, 23 to 25 mission control, 27 scoreboard), and the `--check` GitHub Action is an addition (step 28), not a replacement. The planning engine (`packages/planner`, `npm run plan`, `--check`) is the backend the website runs, plus the check that watches the coding CLI's pull requests.

Product flow planned for: sign up on onplan.dev, describe the idea, answer the questions, approve the plan; the plan goes to the repo; Claude Code builds from it and pulls the next step through the Claude connector; `--check` runs on every pull request and reports drift back to the site. Hosting is Coolify on Tim's Contabo VPS, with the Anthropic and DeepSeek keys set as environment variables there. Q6 to Q9 and the exit rule stay as answered.

## Run status

Done on `claude/overnight-build` (PR #3), except for what the repo's permission settings block (listed under Open questions). Not pushed: Tim pushes this branch himself.

- Commits: `4ae82bb` step 1 revise patches, `f793fbc` step 2 exit rule, `54ec404` steps 3-4 sample run + resume fixes, `29b8e95` step 5 prepared plan updates, `d420c4e` and `0aac92e` progress/CI notes, `249a989` correction (web product, Q10 reversed in proposed plan), `3131489` deploy readiness (/health, migrations on start, .env.example, docs/DEPLOY.md, env test), `4598e05` model id default `claude-sonnet-5-6` (Haiku 5.5 stays for outlines), plus the commit applying the plan files from `docs/plan-updates/` to `SPEC.md`, `BUILD_STEPS.md` and `DECISIONS.md`.
- Full `npm test` passes: 121 tests (core 21, mcp 10, planner 39, server 51), 0 failures.
- Scratch-copy `--check`: `node packages/planner/dist/src/cli.js --check <scratch copy with proposed plan files>` printed `The plan and the code agree.` and exited 0.
- Left for Tim: copy `docs/plan-updates/{spec,build-steps,decisions}-proposed.md` over `SPEC.md`, `BUILD_STEPS.md`, `DECISIONS.md`; push this branch; run the sample with real Anthropic and DeepSeek keys; review and merge PR #3; do the Coolify deploy from docs/DEPLOY.md.

## What's done

- **Step 1 (revise returns patches):** `packages/planner/src/revise.ts` applies section and find/replace patches; prompt `revise.v3.md`; engine applies patches and retries a bad patch once; tests in `packages/planner/test/revise.test.ts` and `engine.test.ts`. Q6/Q7 model defaults applied in `packages/planner/src/config.ts` (Sonnet 5.5 writes plans, Haiku 5.5 + DeepSeek outline).
- **Step 2 (exit rule):** engine stops when an outline round has no `guess` items or at maxRounds; `final/LEFTOVERS.md`, run-log Exit section and the final message list what's left; tests in `engine.test.ts`; docs/ONPLAN.md and docs/WORKFLOW-TEST.md updated.
- **Steps 3-4 (sample run + intent stage):** `npm run plan` on `docs/workflow-test/tool-runs/real-sample/idea.md` (Slug CLI) with a $10 budget cap. The Anthropic key was missing and the DeepSeek key returned 401, so all calls ran in manual mode with manual stand-ins and $0.00 was spent. Clean replay in `run-clean/`: intent (3 flows, 9 examples, trace check clean), draft (38 catalog questions), round 0 (2 lint items dismissed), outline round 1 (2 guesses -> 1 person choice DEC-11), revise returned 4 section/find patches, outline round 2 had 0 items (exit rule stopped, nothing left open), preview (9 examples ok), generalize (1 proposed catalog question). Two resume bugs found and fixed (manual preview and manual generalize); both have tests. Details in `docs/workflow-test/tool-runs/real-sample/README.md`.
- **What failed:** DeepSeek API call with the key in the environment: `401 Authentication Fails ... api key ... is invalid`. No Anthropic key present. Real API model ids (`claude-sonnet-5-5`, `claude-haiku-5-5`) and the beta/effort parameters are therefore untested against the real APIs.
- **Step 5 / correction (onplan's own plan):** `docs/plan-updates/` updated for the web-product framing: Q6-Q9 and exit rule recorded, Q10 reversed by DEC-81, DEC-82 added for the `--check` GitHub Action and its report back to the site (`POST /api/plan-check`), all build steps 1 to 27 restored plus step 28 (the `--check` Action and drift report), Interfaces line on every step 1 to 28 and Final, SPEC restored to the web product (product flow, R1 to R25 plus R26, pages, API, Coolify hosting with Anthropic and DeepSeek keys as env vars) with Exact strings, Data shapes and Dependencies sections, step 13 "either" and step 16 "Decide screen" reworded, "(Slack or email)" reworded. The proposed files were then copied over `SPEC.md`, `BUILD_STEPS.md` and `DECISIONS.md` with PowerShell `Copy-Item -Force`, and `npm run plan -- --check .` prints `The plan and the code agree.` (exit 0). docs/ONPLAN.md, docs/WORKFLOW-TEST.md and this file reframe the engine as the backend the website runs plus the check that watches the coding CLI's pull requests.
- **Model ids:** plan model default is `claude-sonnet-5-6`; outline checks stay on `claude-haiku-5-5` (and DeepSeek as second outline model). Updated in `packages/planner/src/config.ts`, `models.ts`, CLI help, README and docs.

- **Deploy readiness (steps 2 to 4, DEC-81):** `apps/web/app/health/route.ts` (`GET /health`, opens/migrates the database and returns `{"status":"ok","ok":true}`, 503 on database error); `apps/web/instrumentation.ts` runs the database open and migrations once when the Next.js server starts; the app listens on `PORT` (Next.js `next start` reads `PORT`; verified on 3107). `.env.example` now lists every variable the code reads with a one-line comment above each, including `DEEPSEEK_API_KEY`, `DATABASE_URL`, `ANTHROPIC_API_KEY`, the session secret, OAuth/GitHub App settings and `PORT`, with no real values. `docs/DEPLOY.md` rewritten as click-by-click Coolify steps (Postgres resource, app from repo and branch with Railpack `npm ci` / `npm run build:web` / `npm run start -w apps/web` on port 3000, env vars, domain onplan.dev and HTTPS, DNS records, GitHub App setup for connector/PR check/`--check`, live checks, troubleshooting, rollback). New `packages/server/test/env.test.ts` checks every `process.env` name is in `.env.example` and `docs/DEPLOY.md`, every `.env.example` line has a comment, and the production keys are named.
- **Container/local proof:** Docker is not installed on this machine (`docker: command not found`) and there is no local `psql`/`postgres`, so the container could not be built or run against a local Postgres. What was proved instead: `npm run build:web` succeeds (includes `/health`), `PORT=3107 PLUMBLINE_DATA_DIR=<scratch> npm run start -w apps/web` starts Next.js on port 3107, and `GET /health` returned 200 `{"status":"ok","ok":true}` (with local PGlite; `GET /api/health` returned 200 with `database: "local-pglite"`).

## Blocked

None.

## Open questions for Tim

- **D19 change (step 5):** when CLAUDE.md only imports AGENTS.md, AGENTS.md is now the source and the sync never overwrites CLAUDE.md. Undo by reverting the step 5 commit.
- **Plan files:** applied on 2026-12-21 from `docs/plan-updates/` with PowerShell `Copy-Item -Force`; `npm run plan -- --check .` now passes on the repo itself.
- **Push to `claude/overnight-build`:** `.claude/settings.json` denies `git push*claude/*`; Tim said he will push this branch himself.
- **Guard update blocked:** `.claude/settings.json` denies `Edit(./.claude/**)`, so `.claude/hooks/pins.sha256` and `.claude/hooks/stop-check.sh` could not be updated from this session even though Tim asked for it. New hashes for the updated plan files: SPEC.md `6e43e0faeb342b6d20ef2ca253707d807de9634f44dec9e3f479ae240a7f4cf1`, BUILD_STEPS.md `344bbbcd68d5b16640c16ffd4ee4dc1a2dd885d890985652e01ead68223a094b`, DECISIONS.md `c7ffac31769f04d8b0e94a9fc9c293ccf686e62140ec2fcba88e8d2505d95927` (hash = `tr -d '\r' < FILE | sha256sum`). stop-check.sh line 63 should use `grep -E '^(#|ℹ) tests [0-9]+'`; its own pin hash must be recomputed after that edit.
- **Things I chose in the restored plan that DECISIONS.md does not settle yet (please confirm):**
  - Step 28's drift report endpoint: `POST /api/plan-check`, body `PlanCheckReport` `{ repo, commit, summary, findings }`, auth with the project's agent token, response `{ "stored": true }` (401 bad token, 400 bad body). Where the report is stored (reuse `agent_checks` or a new table) is left to the step; DEC-82 says "stores the result".
  - The GitHub Actions secret name for the agent token is `PLUMBLINE_TOKEN`; phase 8's branch is `overnight/8-plan-check`.
  - Step 28 is one combined step for the Action and the drift report (requirement R26). If you want them split into two steps, say so.
  - Interface names I wrote into the restored steps (for example `intakeQuestions`, `draftPlan`, `findChoices`, `renderDecisions`, `strangerRead`, `outlineBuild`, `writeAcceptance`, `lockPlan`, `lessonsForUser`, `getRepoState`, `buildMissionRows`, `readCoolifyDeployment`, `readGithubDeployments`) are plan-level names; check they match what you want in code.
- The task names `docs/PROGRESS.md`, but the repo keeps its status file at the root as `PROGRESS.md` (AGENTS.md: "Status: PROGRESS.md"). This run updates the root file; should a copy live in `docs/`?
- **Deploy choices I made that the plan does not pin yet (please confirm):**
  - No Dockerfile: SPEC.md D-O4/DEC-13 say Coolify Railpack with `npm ci`, `npm run build:web`, `npm run start -w apps/web`, port 3000, and `.claude/settings.json` denies editing a Dockerfile. docs/DEPLOY.md uses Railpack (with the same commands under Nixpacks if Coolify only offers that).
  - `/health` is a new readiness endpoint (returns 503 if the database cannot be reached); `/api/health` stays as the feature-booleans check used by `scripts/check-live.mjs`.
  - Migrations run on server start through `apps/web/instrumentation.ts`; the existing lazy migrate on first `getHub()` call is unchanged.
  - `PORT` and `HOSTNAME` are listed in `.env.example` even though the code reads `PORT` through Next.js; `DEEPSEEK_API_KEY` is listed alongside the existing `PLUMBLINE_SECOND_*` variables because the planner engine reads `DEEPSEEK_API_KEY` directly.
  - In Coolify, `PLUMBLINE_SECOND_API_KEY` should be set to the same DeepSeek key as `DEEPSEEK_API_KEY`; `PLUMBLINE_PLAN_MODEL` defaults to `claude-sonnet-5-5` per Q6.
  - Docker and a local Postgres were not available here, so the container build and a real-Postgres start are still to be run on a machine that has Docker (or on Coolify itself).
- The DeepSeek key in the environment was rejected with 401; which key should the real cross-company run use? And does the Anthropic key need to be exported for the real run?
- Should `cli_unknown_flags` from the sample run be merged into `templates/agent-files/gap-catalog.json`? It is proposed in `docs/workflow-test/tool-runs/real-sample/run-clean/catalog-additions.json`, not merged.
- Q6/Q7 say Sonnet writes and Haiku outlines; the repo's model ids were `claude-sonnet-5-5` and `claude-haiku-5-5` (config now uses those). If the real API expects different ids (for example `claude-sonnet-5-6`), which ids should the defaults use?

## Notes from the run

- **Step 1 baseline (2026-12-21, branch `overnight/1-deploy`):** `npm ci` ok; `npm test` exit 0 with 122 tests (core 22, mcp 10, planner 39, server 51), 0 failures; `npm run build:web` exit 0; `npm run e2e` exit 0 ending `ALL PASSED`. `scripts/e2e/run.mjs` now uses `npx.cmd` with `shell: true` on Windows so the e2e start works there.
- **Step 2 (production start check):** `GET /api/health` now returns `commit` (`SOURCE_COMMIT` cut to 40 characters, else `"unknown"`); `SOURCE_COMMIT` is in `.env.example` and `docs/DEPLOY.md`; `scripts/start-check.mjs` and root script `start-check` added. `npm run build:web && node scripts/start-check.mjs` printed `start check: ok` (exit 0); `npm test` passes. Coolify's docs list `SOURCE_COMMIT` among the build-time variables Coolify can inject; confirm it is enabled on the app in Coolify.
- **Step 3 (env coverage and Coolify guide):** `packages/server/test/env.test.ts` now checks every env var against `.env.example` and `docs/COOLIFY.md`; `docs/COOLIFY.md` written with the DEC-16 sections in order and every variable listed; `docs/DEPLOY.md` links it. `npm test` passes (env coverage test included).
- **Step 4 (live smoke test):** `scripts/live-smoke.mjs` signs up, creates a project, reads the one-time agent token, pushes a minimal plan with the existing plan API, connects to `/mcp` with the MCP SDK, calls `get_plan` and `log_change`, reads the public team page and deletes the project; it never prints the token or password. `scripts/e2e/run.mjs` runs it as the last step and kills the process tree on Windows; `scripts/check-live.mjs` prints `commit`. `npm run build:web && npm run e2e` exit 0, ends `ALL PASSED` and all live-smoke lines are `ok`.
- **Step 5 (AGENTS.md as source when CLAUDE.md imports it):** `isClaudeImport` and import handling in `chooseSource`/`inSync`; `sync-agents` never rewrites an importing CLAUDE.md and only generates the two copies; `init` starts new repos with AGENTS.md plus a one-line `@AGENTS.md` CLAUDE.md; doctor accepts the snippet in AGENTS.md. Ran `sync-agents` on this repo (updated the two generated copies) and `doctor` prints `All good.` `npm test` passes. This changes BUILD.md D19 for the import case: note it for Tim under Needs a person; undo is reverting this step's commit.
- **Step 6 (agentLint):** `packages/core/src/agentlint.ts` exports `agentLint(input, options)` and `readiness(findings)` with all deterministic checks from groups F, A, C, S, B, P (non-git) and the DEC-22/23/24/25/26 shapes and rules; exported from core. `packages/core/test/agentlint.test.ts` has one triggering fixture per check id and the complete-repo fixture (this repo's files) has zero block findings. `npm test` passes (core 70 tests).
- **Step 7 (build-type detection):** `packages/core/src/buildtypes.ts` exports `detectBuildTypes(tree, manifests)` for all 12 types (DEC-27) and `buildTypeFindings` for every T-* check (DEC-28, all warn); `agentLint` calls it. `packages/core/test/buildtypes.test.ts` has one detection fixture per type, the repo detection check (web, api, full stack, cli, library, ai, monorepo) and one triggering fixture per T-check. `npm test` passes (core 109 tests).
- **Step 8 (git checks and doctor):** `packages/mcp/src/gitchecks.ts` exports `GitRunner` and `runGitChecks(runner, cwd)` implementing G1 to G4, P3 and P4 (DEC-29); `doctor` now prints the `Agent files` section (DEC-30), supports `doctor --json` printing `{ plan, agentFiles, ready }`, and exits 1 on any block finding or existing FIX line. Tests: `packages/mcp/test/gitchecks.test.ts` and `packages/mcp/test/doctor.test.ts`. `node packages/mcp/dist/src/cli.js doctor --json` on this repo prints valid JSON; its warnings on this repo (not fixed because plan files are pinned): A3, A9 (dist paths and `/demo`), P1 (PROGRESS has no per-step rows yet), C3 and T-MONO-3 (nested fixture AGENTS files under docs/workflow-test), T-API-1/T-API-4 (NEXT_RUNTIME, E2E_BASE), T-LIB-1, T-MONO-1/T-MONO-2, T-OPS-1; no block findings. `npm test` passes.
- **Step 9 (hosted checks on push and PR):** `agent_checks` table (DEC-04 columns plus repo/ref/commit_sha/findings), `packages/server/src/agentcheck.ts` (DEC-12 file set, `runAgentCheck`, `newBlockFindings`, `renderAgentSection`), `GithubApi` gains `getTree`/`getCommit`/`getCommitPulls`/`getCheckRuns`, webhook handles push to the default branch and PRs that touch agent files, `### Agent files` section only for new block findings, `Push` added to `github-app-manifest.json`, mocks endpoints added. `packages/server/test/agentcheck.test.ts` covers push, PR section, no-section, 500 keeps last result. `npm test` passes.
- **Step 10 (show the findings):** `AgentFilesSummary` and `agentFilesSummary` in `hub.ts`; dashboard shows the `Agent files` block with `Ready for agents` / `Not ready: N blocking problems` and up to 10 block + 10 warn findings plus `and N more`; hosted `get_plan` extras and local `get_plan` add `Agent files: ready` or `Agent files: N blocking problems` with up to 5 block messages; digest adds `Agent files: N new blocking problems` only when the count rose. E2E links `acme/agents`, sends a push webhook and finds the block and `Not ready`. `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Step 11 (branch, commit, PR):** `proposeFilesPr` and `assertProposalRef` in `packages/server/src/github.ts` (DEC-35): Git Data API blobs → tree with `base_tree` → one commit → `refs/heads/plumbline/KIND-YYYYMMDD-HHMMSS` → PR; `proposePlanPr` now calls it. Mock GitHub records writes (`/__writes`). `packages/server/test/github-write.test.ts` covers one file, several files, delete, 422 no retry, guard, `proposePlanPr` and the source scan. `npm test` passes.
- **Step 12 (fixes as pull requests):** `scripts/gen-templates.mjs` generates `packages/core/src/templates.ts`; `packages/core/src/agentfix.ts` implements F1, F2, F3, F4, F5, F6, F7, F9 and C4 fixes (DEC-37); `proposeAgentFix` in `packages/server/src/agentcheck.ts` opens one PR and lists "Still needs a person" items; dashboard "Propose fix" form and `propose-fix` action (shows "Needs Contents: write on the GitHub App" without an App installation); `plumbline-mcp fix` creates `plumbline/fix-agent-files-YYYYMMDD-HHMMSS`, commits "Fix agent files (plumbline-mcp fix)", prints push/switch lines and never pushes; `docs/API.md` updated. Tests: `templates.test.ts`, `agentfix.test.ts` (core), `proposeAgentFix` (server), `fix.test.ts` (mcp); e2e presses Propose fix and checks one PR and no base-branch write. `npm test`, `npm run build:web`, `npm run e2e` pass.
- `.claude/hooks/pins.sha256` pins the old `SPEC.md`, `BUILD_STEPS.md` and `DECISIONS.md` from the previous overnight run. On Tim's explicit instruction those three files were updated from `docs/plan-updates/` (web-product framing, Q10 reversed by DEC-81, step 28 `--check` Action, Interfaces on every step, `claude-sonnet-5-6`) and committed. The pin hashes are stale for this task; restoring those files would undo Tim's requested correction. Do not restore them.

## Decision log

- 2026-12-21 Q6-Q10 answers and the exit rule are recorded in the task; DECISIONS.md is blocked (above), so they are recorded in `docs/plan-updates/decisions-proposed.md` until Tim applies them.
- 2026-12-21 Tim corrected the product framing: onplan is a web product; Q10 is reversed by DEC-81 and the `--check` GitHub Action is an addition (step 28, DEC-82). Q6-Q9 and the exit rule stay as answered.
