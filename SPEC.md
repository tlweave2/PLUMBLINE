# onplan spec

Last reviewed: 2026-12-21

This file is self-contained: a person or agent with no other context should be able to read it and know what onplan is, what already exists, what to build next, what to assume, and what not to touch. The numbered product decisions D1 to D21 are in BUILD.md; the high-level decisions for this build are below, and every detailed choice (names, shapes, rules, error handling) is pinned in DECISIONS.md.

## Purpose

onplan is a web product for people and small teams who build software with coding CLIs (Claude Code, Codex, Cursor, Copilot) across several repos. Its core is a planning workflow: before any coding CLI starts, onplan walks the person from an idea to a plan that two different models would build the same way, with every choice made by the person and pinned in DECISIONS.md (docs/PLANNING-WORKFLOW.md). The coding CLI does the programming; onplan plans the project and keeps the coding CLI on track. Agents drift: they forget the plan, contradict earlier decisions, start without the files they need, and leave a pile of branches and pull requests nobody can see at once. onplan keeps one plan per repo (BUILD.md), checks every pull request against it, tells you whether a repo's agent files are ready before an agent starts, fixes those files only through pull requests, shows every repo's branches, pull requests and live deployment on one screen, and lets you hand the same build step to two agents and compare the results. It is also Tim Weaver's portfolio project, built on Claude, so it must work for real on his own server.

The planning engine (`packages/planner`, `npm run plan`) is the backend the website runs, plus `--check`, the check that watches the coding CLI's pull requests. "CLI" in the planning tool means a command-line engine the site calls, not a command-line product (D-O8, 2026-12-21).

Tim sees it working when: he signs up at https://onplan.dev, describes an idea, answers the questions, approves the plan, and the plan goes to the repo; Claude Code builds from the plan and pulls the next step through the Claude connector; `--check` runs on every pull request and reports drift back to the site; and he links a repo and sees the plan, a readiness report for its agent files, a "Propose fix" button that opens a pull request, a mission control page listing all his repos with what is live, and a scoreboard from a race between Claude Code and Codex.

## Background: what already exists

The product is onplan; the GitHub repo is still named `tlweave2/PLUMBLINE` until it is renamed (Q-O2). The npm packages, CLI and environment variables were renamed to onplan on 2026-12-22 (DEC-84). Everything below is built, has tests, and has only been run against mock GitHub and Anthropic servers:

- BUILD.md format and parser, local stdio MCP server (`get_plan`, `log_change`, `raise_question`), CLI `onplan-mcp` (init, generate, health, status, push, pull, doctor, sync-agents, connect, snippet). Milestones M1 to M4.
- Hosted app (Next.js, `apps/web`): email and GitHub sign-in, projects, invites, team pages, Atom feed, demo page, daily digest through Slack and email, admin metrics. M5.
- Claude custom connector: hosted MCP at `/mcp` with OAuth 2.1, PKCE and dynamic client registration; `claim_milestone` tool. M6, M9.
- AI-written plans from a description or repo, plan health lint, merged PRs auto-logged with proposals a person applies, opt-in plan write-back as a PR. M7, M8.
- PR drift check: GitHub App webhook, advisory single comment that cites a decision. M3.
- Agent-file templates and a completeness checklist of about 60 checks in `templates/agent-files` (docs only, no code yet).
- The planning engine `packages/planner` (`npm run plan`): the workflow loop, the intent stage, the gap catalog, cost caps, `--check` and `--replan` (DEC-73, DEC-74, DEC-75, DEC-76, DEC-77). The website runs this engine.

Not yet done: running live on real repos (M10), and requirements R4 onward.

## Users and main flows

1. Tim deploys onplan on Coolify at https://onplan.dev → sign-up, projects, the Claude connector and the PR check work against real GitHub and Anthropic.
2. A user signs up at https://onplan.dev, describes an idea, answers the questions and approves the plan → the plan goes to the repo as a pull request.
3. Claude Code builds from the locked plan → it pulls the next step through the Claude connector and stops for any open choice.
4. A user opens a project → sees whether the repo's agent files (AGENTS.md, CLAUDE.md, SPEC.md, BUILD_STEPS.md, PROGRESS.md) are ready for agents, with a list of what is missing or stale.
5. A user clicks "Propose fix" → onplan opens a pull request with the fixed files; nothing is written to the default branch.
6. A user opens Mission control → sees every linked repo on one screen: default-branch head, open, stale and unmergeable pull requests, CI state, drift flags, and which commit each deployment is running.
7. A pull request runs the `--check` GitHub Action → the check fails when the code and the locked plan disagree and reports the drift back to the site.
8. An agent hits a choice the locked plan doesn't cover → it calls `raise_question`, stops, and the choice comes back to the person.
9. A user runs `onplan-mcp race --step 3` in a repo → the same step goes to Claude Code and Codex in separate git worktrees, each result is checked with the step's own Check command, and a scoreboard (pass, time, cost) appears in the terminal and on the project page.

## Requirements

- **R1** The production server starts with the Railpack commands Coolify uses and reports which commit it runs — check: `scripts/start-check.mjs` builds, starts the server and sees `/api/health` answer with `ok` and a `commit` field.
- **R2** Every environment variable the code reads is listed in `.env.example` and in docs/COOLIFY.md — check: env coverage test.
- **R3** One command tells Tim what works on a live deployment, from sign-up to an MCP call — check: `scripts/live-smoke.mjs` passes against the local e2e server.
- **R4** When CLAUDE.md only imports AGENTS.md, AGENTS.md is the source and is never overwritten — check: agent-file sync tests for the import case.
- **R5** A pure `agentLint` runs the deterministic checks in `templates/agent-files/CHECKLIST.md` (groups F, A, C, S, B, P) plus the build-type checks in `templates/agent-files/build-types.md` — check: one passing and one failing fixture per check id.
- **R6** Git checks G1 to G4 run locally, and P3 and P4 confirm the commits named in PROGRESS.md — check: tests on temporary git repos.
- **R7** `onplan-mcp doctor` prints agent-file findings and exits with code 1 on any `block` finding — check: CLI test and a run on this repo.
- **R8** The hosted app runs agent-file checks on pushes and PRs that touch agent files and shows them on the dashboard, in `get_plan` and in the digest — check: server tests with mock GitHub and an e2e step.
- **R9** Every change onplan makes to a user's repo is one commit on a `onplan/` branch plus a pull request; no code path writes to the default branch — check: mock GitHub tests that fail on any write to the base ref.
- **R10** Fixes for agent-file findings (missing files from templates, the CLAUDE.md import, regenerated copies, gitignore entries) can be proposed as a PR from the dashboard and prepared on a local branch from the CLI — check: tests and an e2e step.
- **R11** Per project, the repo's files or onplan's hosted copy can be the source of truth; new projects default to the repo — check: tests for both settings.
- **R12** Mission control lists, per linked repo: default-branch head, open PRs with age, stale flag, mergeable state, CI state and drift flag — check: server tests with mock GitHub.
- **R13** Mission control shows which commit each deployment runs, from Coolify's API or notifications, or GitHub Deployments, and how far it is behind the default branch — check: tests with a mock Coolify server.
- **R14** `onplan-mcp race` runs one step with two or more agent commands in separate git worktrees from the same commit and records the step Check's pass or fail, wall time, cost or tokens when the agent reports them, and diff size — check: tests with fake agent scripts.
- **R15** Race results upload to the hosted project and show as a scoreboard — check: server test and an e2e step.
- **R16** Intake asks the fixed questions for the project's build types, with defaults, in dependency order — check: intake tests.
- **R17** One AI call drafts SPEC.md and BUILD_STEPS.md from the answers and the result passes checklist groups S and B — check: tests with a fake model.
- **R18** onplan lists every open choice (word scan plus an AI call), each answered from the repo, from a decision, marked as a look-up, or given 2 or 3 options with one marked recommended — check: tests.
- **R19** The person settles choices on one screen with nothing preselected, and code (never the AI) writes DECISIONS.md and the steps' Decisions lines — check: tests.
- **R20** A plan passes only when agentLint has no block findings (including no unmade decisions) and a stranger-read AI call finds no gap; gaps loop back to R18 — check: tests.
- **R21** Locking sends all plan files as one pull request, and `get_plan` warns while a plan isn't locked — check: e2e step.
- **R22** A `raise_question` on a locked plan becomes an open choice and tells the agent to stop — check: tests.
- **R23** Two models outline the build from the plan and every difference becomes an open choice — check: tests with two fake models.
- **R24** Each step gets acceptance criteria, schema and API shapes in ACCEPTANCE.md before code, plus failing test stubs for JavaScript and TypeScript repos — check: tests.
- **R25** Choices that came up mid-build become intake questions in the same person's next plan, never another person's — check: tests.
- **R26** A GitHub Action runs `npm run plan -- --check` on every pull request and reports drift back to the site, failing the job when the code and the plan disagree — check: workflow template test, `packages/planner/test/maintain.test.ts` and the `/api/plan-check` route test.
- **R27** BUILD.md has a `## Design` section with numbered S items that parse and round-trip, and milestones carry `delivers: S#`, a runnable check and its result — check: core parser and progress tests.
- **R28** The AI drafts the Design section and asks unclear questions before any milestones are written, and writes milestones only after the person approves the Design — check: design tests with a fake model.
- **R29** A milestone is done only when its check passed and every design item it delivers exists; model merge proposals never complete milestones — check: server and core tests.
- **R30** The PR check flags a change that breaks a design item with verdict `breaks_design` naming the exact item (`this breaks S#`), and flags a PR that edits the Design section as needing the owner's approval — check: drift tests.
- **R31** `get_plan` returns the next unbuilt design item or failing check and `log_change` says what is left — check: MCP server tests.
- **R32** The project page shows built and unbuilt design items, and old plans without a Design section keep working with a prompt to add one — check: e2e step and server tests.
- **R33** The product is named onplan everywhere: packages, CLI, copy, docs, agent files and env vars `ONPLAN_*`, with the old `PLUMBLINE_*` names still read as a fallback and a one-line warning — check: rename tests for `readEnv`, `templates.test.ts`, `env.test.ts` and a full grep with only the repo URL and compatibility strings left.
- **R34** Model calls stream with a 10-minute timeout, pass `max_tokens`, throw when cut off and report token usage; a monthly project AI budget is enforced and shown; AI generate, Design and plan steps run as background jobs with progress on the project and plan pages — check: core `llm.test.ts` and `max-tokens.test.ts`, server `usage.test.ts` and `jobs.test.ts`, and the e2e flow polling pages for job results.
- **R41** A plan from an existing repo starts with a survey whose repo map cites only paths in the repo tree and only commands found in its manifests, Makefile or README, rendered as REPO_MAP.md — check: `packages/planner/test/survey.test.ts` and engine tests with a stand-in model.
- **R42** Repo plans cover only new work: SPEC.md has `## What exists`, Step 1 is the baseline, the `rebuild` lint blocks a `(new)` file that exists, the Check page shows what's there now, the connector's `start_plan` takes a repo, and REPO_MAP.md goes in the lock PR — check: ownai, lint, engine and oneplan tests and the e2e repo flow.
- **R43** `.onplan/onplan.mjs` gives any agent `next`, `done`, `ask` and `status` with fixed `--json` shapes, writes PROGRESS.md rows that `notBuiltYet` reads correctly, and the lock PR writes it with the new AGENTS.md section and the `.gitignore` pair — check: `packages/server/test/onplan-script.test.ts` and `oneplan.test.ts`.
- **R44** MCP `next_step` returns the same work order as `onplan.mjs next`, `raise_question` takes a milestone, and open questions added in a pull request's BUILD.md reach the hosted plan, show under Waiting on you, and are answered as a Plan: update PR — check: MCP server tests, `packages/server/test/webhook.test.ts` and the e2e question flow.
- **R45** A locked project's Settings can open one PR that adds the agent loop script and the new AGENTS.md section to an older repo, and the docs describe the repo start and the agent loop — check: settings tests and e2e.

## Design section

- Design section format: BUILD.md has a `## Design` section with numbered items `- **S1** ...`, numbered S1, S2... in order, covering what it does, the screens, the data, the connections and must-follow rules. A milestone line lists `delivers: S1, S2`, a runnable `check:` that is a test command in backticks or an http(s) URL, and `check result: pass|fail (YYYY-MM-DD)`. A milestone is done only when its check passed and every design item it delivers exists. Old plans without a Design section still parse, and a person can tick a legacy milestone by hand.
- Drafting and approval rule: the AI drafts the Design section first and asks about every unclear point; milestones are not written until the person answers the questions and approves the Design. Only then does the AI write the milestones. The model never approves a Design or completes a milestone.
- Milestone check and deliver rule: a milestone is done only when its runnable check passes and the design items it lists under `delivers:` exist. A failed check leaves it open. Model merge proposals never complete a milestone.
- PR check `breaks_design`: the drift check reads the Design section; a change that breaks a design item gets verdict `breaks_design`, names the exact item (`this breaks S#`) and is commented only with high confidence. A PR that edits the Design section is flagged as a design change that only counts after the project owner approves and merges it.
- Project page Design block: the Build view at `/p/[id]` lists each design item as `built` or `not built`.
- Legacy prompt: old plans without a Design section keep working; `get_plan` and the project page tell the reader to add a `## Design` section with numbered S1, S2... items.

## Out of scope

- Deploying, setting env var values, changing DNS, or buying anything (Tim does these).
- Calling real Claude Code, Codex, GitHub, Anthropic, Coolify or OpenAI from tests or from the build run.
- Blocking merges (D4) or merging anything automatically.
- Renaming the GitHub repo or the Coolify app (an open step for Tim, see Q-O2); the npm packages, CLI and env vars are already renamed (DEC-84).
- GitLab and other hosts besides GitHub. Billing. A chat.
- The hosted app running agents. Races run only on the user's own machine through the CLI.

## Decisions

- **D-O1** (2026-12-19) Build as if both proposals in BUILD.md Q7 are accepted: AGENTS.md is the source when CLAUDE.md only imports it (changes D19), and the repo copy wins over the hosted copy for new projects (changes D14 and D18) — because Tim wants agent files git-controlled. These are DECISIONS.md Q1 and Q2; the run does not start until Tim has answered them. BUILD.md decisions are not rewritten.
- **D-O2** (2026-12-19) Agent-file checks are advisory like the PR check (D4), and model-based checks comment only when confident (D10) — because a noisy or blocking checker gets switched off. Deterministic checks run first and need no model.
- **D-O3** (2026-12-19) Race results go to a REST endpoint authenticated with the project's agent token, not a new MCP tool — because D3 and D12 keep the MCP tool count small.
- **D-O4** (2026-12-19) Production is built by Coolify's Railpack with `npm ci`, `npm run build:web` and `npm run start -w apps/web` on port 3000; no Dockerfile — because that setup already exists and works for this npm-workspaces repo.
- **D-O5** (2026-12-19) The product name is onplan and the domain is onplan.dev (answers BUILD.md Q3 for the product); code kept the old name until the rename step. Renamed on 2026-12-22 (DEC-84).
- **D-O6** (2026-12-19) The default model stays Claude Haiku through the Anthropic API. Another provider can be tried later through `ANTHROPIC_BASE_URL` if it speaks Anthropic's format, only after `scripts/drift-eval.mjs` passes against it — because onplan has only been tested with Claude.
- **D-O10** (2026-12-22) Model calls stream with a 10-minute timeout and pass explicit `max_tokens`; every website model call records tokens and cost in `llm_usage` under a per-project monthly budget (`ONPLAN_PROJECT_BUDGET_USD`, default 25, prices overridable by `ONPLAN_PRICES`); long AI work runs as a background job in `jobs` with one job per kind per project, a 15-second heartbeat and resume after restart — because real answers are bigger than 400 tokens and form POSTs cannot carry minutes-long work (DEC-85).
- **D-O9** (2026-12-22) The product is renamed from the old code name to onplan everywhere, with `ONPLAN_*` env vars and a temporary fallback that reads `PLUMBLINE_*` with a one-line warning; the GitHub repo name and URLs stay for Tim to settle later — because the product is onplan at onplan.dev (DEC-84).
- **D-O8** (2026-12-21) onplan is a web product. "CLI" meant a coding CLI (Claude Code, Codex, Cursor) does the programming, while onplan plans the project and keeps the coding CLI on track. All build steps 1 to 27 are active; the `--check` GitHub Action is an addition, not a replacement. This reverses Q10 and D-O7. The planning engine (`packages/planner`, `npm run plan`) is the backend the website runs, plus the check that watches the coding CLI's pull requests — because Tim corrected the product framing on 2026-12-21.

## Tech stack

- Language and framework: TypeScript, Node 22, Next.js 16 (`apps/web`), node:test.
- Data: Postgres 18 in production (Coolify resource), PGlite locally and in tests.
- Hosting and deploy target: Coolify on Tim's Contabo VPS (8 cores, 24 GB), Railpack build, domains https://onplan.dev and https://www.onplan.dev, deploying from branch `main`. Anthropic and DeepSeek keys are environment variables set in Coolify.
- Key libraries: `@modelcontextprotocol/sdk` (MCP), `pg` and `@electric-sql/pglite` (storage), `next` and `react` and `react-dom` (web), `zod` (validation), `typescript` (build and types), `@anthropic-ai/sdk` (model calls).
- Planning engine: `packages/planner` (`npm run plan`, `--check`, `--replan`), the backend the website runs and the PR check.

## Dependencies

Every dependency in every `package.json`, at the version its manifest pins:

- `pg` 8.13.0
- `@electric-sql/pglite` 0.3.0
- `@anthropic-ai/sdk` 1.23.0
- `@modelcontextprotocol/sdk` 1.32.0
- `next` 16.5.0
- `react` 19.0.0
- `react-dom` 19.0.0
- `typescript` 5.6.0
- `zod` 3.25.0

## Pages

- `/` home with one idea box, `/login` sign-up and log-in, `/new` New project, `/dashboard` project list, `/p/[id]` project (one page that shows the step it is on: Idea, Check, Choices, Look, Repo, Build), `/p/[id]/settings` project settings (agent tokens, other agents, people, digest, GitHub, deploy source, BUILD.md, decisions, AI review, danger zone), `/help` how it works, `/mission` mission control, `/t/[slug]` public team page, `/invite/[token]`, `/demo`, `/oauth/authorize` consent screen. `/dashboard/[id]` and `/dashboard/[id]/plan` redirect to `/p/[id]`.
- Design source: none; plain pages that work on a phone.
- Accessibility target: WCAG 2.1 AA. Supported browsers: current Chrome, Safari, Firefox and Edge.

## API, data and auth

- Endpoint contract: `docs/API.md`. New endpoints in this build: `POST /api/races` (agent token, DEC-49), `POST /api/coolify/[token]` (DEC-43), `POST /api/mission/refresh` (DEC-44), `POST /api/projects/[id]/plan-step` (DEC-56), `POST /api/plan-check` (agent token, DEC-82), and the project actions `propose-fix`, `source-setting` and `deploy-setting`.
- Data model (tables in `packages/server/src/db.ts`): teams (projects), users, memberships, invites, log_entries, questions, events, installs, drift_checks, claims, proposals, oauth_clients, oauth_codes, oauth_tokens. This build adds the tables `agent_checks`, `repo_state`, `races`, `plan_sessions`, `plan_locks`, `lessons`, `design_drafts`, `llm_usage` and `jobs`, and project columns for the source of truth and the deploy source (DECISIONS.md).
- Auth: session cookie (signed with `ONPLAN_SESSION_SECRET`) for browsers, agent token or OAuth bearer for agents, HMAC signature for the GitHub webhook, a per-project URL token for Coolify notifications.
- Rate limits: in-memory fixed window in `apps/web/lib/ratelimit.ts`; limited requests get status 429.
- Error format: JSON with an `error` message and a 4xx or 5xx status.

## CLI

- Commands today: `onplan-mcp` (stdio MCP server), init, generate, health, status, push, pull, doctor, sync-agents, connect, snippet; and `npm run plan` with `--dir`, `--apply`, `--status`, `--upgrade-prompts`, `--merge-catalog`, `--write`, `--check`, `--json`, `--replan`, `--recheck`, `--config`, `--catalog`. `npm run plan` is the planning engine the website runs.
- New in this build: `doctor --json`, `fix`, `race --step N` with `--agents`, `--timeout` and `--upload`.
- Exit codes: 0 ok, 1 problems found or bad usage (the planning tool uses 2 for bad usage and 3 for a tool failure).
- Config: `.mcp.json` for the MCP server, `onplan.race.json` (new, DEC-46) for race agent commands; environment variables `ONPLAN_URL`, `ONPLAN_TOKEN`, `ONPLAN_AUTHOR`, `ONPLAN_FILE`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `ONPLAN_PROJECT_BUDGET_USD`, `ONPLAN_PRICES`. The old `PLUMBLINE_*` names are still read as a fallback with a one-line warning (DEC-84).
- Output: plain text lines by default; `--json` where noted.

## AI features

- The model drafts plans, finds open choices and proposes options, reads plans as a stranger, outlines builds, writes acceptance criteria, flags drift in PRs, proposes plan updates after merges, and reviews plans. It never records a decision or applies a change by itself (D13, DECISIONS.md DEC-63), and a PR comment needs high confidence and a real decision id (D10). The workflow's prompts and output shapes are in docs/PLANNING-WORKFLOW.md and `packages/planner/prompts/`.
- Models: per Q6 and Q7, Claude Sonnet 5.6 writes plans, Claude Haiku 5.5 runs the outline checks, and DeepSeek is the second outline model (DEC-77). Keys are environment variables set in Coolify.
- Tools it can call: the hosted and local MCP tools listed in `docs/API.md`; agents call them, not the model inside onplan.
- Eval: `node scripts/drift-eval.mjs` runs planted PRs against the real model; the pass bar is every planted bad PR flagged with the right decision and no clean PR flagged. Needs a real key, so Tim runs it.
- Cost budget: one small-model call per checked PR or merge on a diff capped near 24,000 characters; trivial diffs make no call. Planning calls use the models in `packages/planner/src/config.ts` and run only when the person runs `npm run plan` or the website calls the engine.
- Safety limits: never send secrets or `.env` content to the model; never auto-apply model output.

## Environments

- Local: `npm run dev`, PGlite, no keys needed.
- Tests: PGlite and mock servers (`scripts/e2e/mocks.mjs`).
- Production: Coolify on Tim's Contabo VPS at https://onplan.dev from branch `main`, with `ANTHROPIC_API_KEY` and `DEEPSEEK_API_KEY` set as environment variables there. There is no staging.
- Health check: `GET /api/health` (booleans only; R1 adds the commit).
- Backups: none yet for the server or Postgres (Contabo auto backup is off). Tim should turn on Coolify's scheduled Postgres backups before real users arrive.
- Env var names set in Coolify (values are Tim's and never in the repo): `DATABASE_URL` (set), `ONPLAN_PUBLIC_URL` (set), `ONPLAN_MODEL` (set), and still empty: `ONPLAN_SESSION_SECRET`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `ONPLAN_ADMIN_TOKEN`, `RESEND_API_KEY`, `DIGEST_FROM`.

## Interfaces

- `packages/core/src/intake.ts` and `packages/core/src/planflow.ts` (new): intake questions and the workflow's AI calls, validators and renderers (DEC-57 to DEC-69).
- `packages/core/src/agentlint.ts` (new): `agentLint(input, options)` and `readiness(findings)`, shapes in DECISIONS.md DEC-22.
- `packages/core/src/agentfiles.ts`: `chooseSource`, `renderAgentFiles`, `inSync` (R4, DEC-19 to DEC-21).
- `packages/core/src/buildtypes.ts` (new): `detectBuildTypes(tree, manifests)` (DEC-27, DEC-28).
- `packages/mcp/src/gitchecks.ts` (new): `GitRunner` and the git checks G1 to G4, P3 and P4 (DEC-29).
- `packages/core/src/agentfix.ts` (new): `applyFixes(input, findings)` (DEC-37).
- `GithubApi` in `packages/server/src/github.ts`: gains `proposeFilesPr` plus reads for branches, PRs with mergeable state, check runs, commits by path and compare; `assertProposalRef` (DEC-35).
- `packages/server/src/deploys.ts` (new): Coolify and GitHub Deployments readers returning environment, commit, deployed-at time and status (DEC-42).
- `packages/server/src/mission.ts` (new): `getRepoState` and `buildMissionRows` (DEC-41, DEC-44).
- `packages/server/src/plansession.ts` (new): plan session load/save/state changes, `lockPlan`, `lessonsForUser` (DEC-55 to DEC-71).
- `packages/planner/src/maintain.ts`: `checkRepo(repo, opts)` and `formatFindings(findings)` (DEC-73, DEC-79).
- `packages/mcp/src/race.ts` (new): `runRace(options)` returning `RaceResult[]` (DEC-48).
- `apps/web/app/api/plan-check/route.ts` (new): `POST /api/plan-check` storing a `--check` result for the site (DEC-82).
- Templates: `templates/agent-files/files/plan-check.yml.tmpl` (the `--check` GitHub Action, DEC-79, DEC-82).
- `packages/core/src/plan.ts`: `parsePlan` reads `## Design` into `plan.design`; `addDesignItem`, `setMilestoneCheck`, `designProgress`, `nextTask`, `isRunnableCheck`, `checkCommand` and `milestoneMissing` (DEC-83).
- `packages/core/src/generate.ts`: `draftDesign` and `completeDesignPlan` (DEC-83).
- `packages/server/src/project.ts`: `startDesignDraft`, `answerDesignQuestions`, `approveDesign` and `loadDesignDraft` (DEC-83).
- `packages/server/src/drift.ts`: verdict `breaks_design`, `designSectionChanged`, and `DriftResult.designItem` and `designChange` (DEC-83).
- `packages/server/src/hub.ts`: `applyProposal` refuses a `complete_milestone` proposal until the milestone check passed and its design items exist (DEC-83).
- `packages/mcp/src/server.ts`: `get_plan` adds `Next:` and `Design:` lines; `log_change` adds a `Still left:` reply (DEC-83).
- `apps/web/app/api/projects/[id]/[action]/route.ts`: actions `design-draft`, `design-answer` and `design-approve` (DEC-83).
- `apps/web/app/p/[id]/build.tsx`: the Build view with the `Design` list and the old-plan Design prompt (DEC-83, DEC-97).

## Exact strings

- `npm run plan -- --check` with no findings: `The plan and the code agree.`
- `npm run plan -- --check` with findings: `<N> disagreement(s): <check> <count>, ...` then one line per finding in the form `- [<check>] <where>: <text> (<label>)`.
- The four update labels: `change the code`, `change the plan (through a PR with a dated DEC)`, `change one side to match the other`, `a decision for a person`.
- `onplan-mcp doctor` agent-file line for a fixable finding: `  FIX   <code> <message>`; for an info finding: `  info  <code> <message>`; when clean: `  ok    agent files ready`.
- Planning tool exit codes: 0 ok, 1 problems found or bad usage, 2 bad usage, 3 the tool failed.
- `npm run plan -- --check --json` prints JSON with keys `summary` and `findings` (the findings keep the `DriftFinding` fields below).
- `POST /api/plan-check` returns `{ "stored": true }` on success, `{ "error": "unauthorized" }` with status 401 for a missing or wrong agent token, and `{ "error": "<message>" }` with status 400 for a malformed body.
- Dashboard Agent files block: heading `Agent files`, then `Ready for agents` or `Not ready: N blocking problems`.
- `get_plan` Design lines: `Next: <next task>`, then `Design: <built>/<total> items built.`; for a plan with no Design section, `Design: no Design section yet (add a ## Design section with S1, S2... items).`; `nextTask` ends with `All milestones and design items are built.` when nothing is left.
- `log_change` reply ends with `Still left: <next task>` and, when design items are unbuilt, `Still unbuilt Design items: S1, S2.`.
- PR drift comment for a broken design item: `this breaks S#: “<item text>”`; design change note: `**Design change proposed:** this PR edits the Design section; it only counts after the project owner approves and merges it.`
- Project page Design block: heading `Design`, each item marked `built` or `not built`; a plan with no Design section shows `This plan has no Design section yet. Add a ## Design section with numbered S1, S2... items so checks can follow it.`; the draft button reads `Draft the Design with AI` or `Redraft the Design with AI`; the approval button reads `Approve Design and write milestones`.

## Data shapes

- `DriftFinding`: `{ check: "plan" | "file" | "export" | "progress" | "library" | "version" | "blocked" | "record", update: "code" | "plan" | "either" | "person", where: string, text: string }`
- `CheckOptions`: `{ assumeAllDone?: boolean }`
- `AgentLintInput`: `{ files: Record<string, string>, tree: string[] }`
- `AgentLintOptions`: `{ now?: Date, git?: GitFacts }`
- `AgentFinding`: `{ level: "block" | "warn" | "info", code: string, message: string, path?: string }`
- `AgentFilesSummary`: `{ ready: boolean, block: number, warn: number }`
- `AgentCheckResult`: `{ repo: string, ref: string, commitSha: string, findings: AgentFinding[] }`
- `GitRunner`: `(args: string[], cwd: string) => Promise<{ code: number, stdout: string }>`
- `RepoRef`: `{ owner: string, repo: string, installationId?: number }`
- `IntakeQuestion`: `{ id: string, question: string, default?: string, group: string }`
- `DraftInput`: `{ idea: string, answers: IntakeQuestion[], buildTypes: string[], templates: Record<string, string> }`
- `DraftResult`: `{ specMd: string, buildStepsMd: string, agentsMd: string, decisionsMd: string }`
- `ChoicesInput`: `{ planFiles: Record<string, string>, tree: string[], existingChoices: ChoiceCandidate[] }`
- `ChoiceCandidate`: `{ id: string, source: string, question: string, kind: string, options?: string[], proposedDecision?: string, steps: number[] }`
- `ChoiceAnswer`: `{ choiceId: string, action: string, text?: string }`
- `StrangerInput`: `{ planFiles: Record<string, string>, repoFiles: Record<string, string> }`
- `StrangerResult`: `{ couldBuild: boolean, gaps: Gap[] }`
- `Gap`: `{ where: string, question: string }`
- `OutlineInput`: `{ planFiles: Record<string, string> }`
- `OutlineResult`: `{ model: string, couldBuild: boolean, steps: object[], missing: Gap[] }`
- `OutlineDifference`: `{ step: number, what: string, a: string, b: string }`
- `AcceptanceInput`: `{ planFiles: Record<string, string>, step: number }`
- `AcceptanceResult`: `{ markdown: string, openChoices: string[] }`
- `RepoShape`: `{ hasTsconfig: boolean, testRunner: "node" | "vitest" | "jest" | "other" }`
- `Lesson`: `{ id: string, question: string, stepTitle: string }`
- `RepoState`: `{ defaultBranch: string, headSha: string, openPrs: number, stale: number, unmergeable: number, failingCi: number, drift: number, fetchedAt: string }`
- `CoolifyConfig`: `{ url: string, token: string, appUuid: string }`
- `DeploymentInfo`: `{ environment: string, commit: string, deployedAt: string, status: string, behindBy: number }`
- `MissionRow`: `{ project: string, defaultBranch: string, openPrs: number, live: DeploymentInfo[], agentFiles: string, updated: string }`
- `PlanStepInput`: `{ step: string, projectId: string, payload: Record<string, unknown> }`
- `PlanStepResult`: `{ state: string, docs: Record<string, string>, choices: ChoiceCandidate[] }`
- `RaceOptions`: `{ step: number | string, agents: string[], timeoutMinutes: number, check?: string, upload: boolean, repoDir: string }`
- `RaceResult`: `{ step: number | string, agent: string, passed: boolean, seconds: number, costUsd: number | null, inputTokens: number | null, outputTokens: number | null, files: string[], added: number, removed: number, branch: string, exitCode: number, timedOut: boolean }`
- `PlanCheckReport`: `{ repo: string, commit: string, summary: string, findings: DriftFinding[] }`
- `DesignItem`: `{ id: string, number: number, text: string }`
- `DesignProgress`: `{ id: string, text: string, built: boolean, milestones: string[] }`
- `DesignDraft`: `{ design: DesignItem[], questions: string[] }`
- `DriftResult`: `{ verdict: "ok" | "contradiction" | "breaks_design" | "out_of_scope" | "no_milestone" | "skipped", decision: string | null, designItem?: string | null, confidence: "high" | "low", reason: string, designChange?: boolean }`

## Edge cases and failure modes

- Repo with no agent files at all → findings say so; "Propose fix" adds them from templates with placeholders left for a person to fill.
- GitHub or Coolify API down or rate limited → mission control shows the last known state with its age, never an error page.
- A race agent hangs → the runner stops it after the timeout and records it as failed with the reason.
- Branch protection or permissions reject the fix branch → show GitHub's error; never retry against the default branch.
- `npm run plan -- --check` finds no plan files → one finding saying no SPEC.md and BUILD_STEPS.md exist and exit 1.
- `POST /api/plan-check` with a missing or wrong token → 401; with a malformed body → 400; nothing is stored.
- Postgres unreachable at start → `/api/health` reports it and the app returns 503 on pages that need the database.
- A plan made with an older gap catalog or prompt version → `--check` reports it with the `--replan --recheck` command to run.

## Security and privacy

- Secrets live only in environment variables (Coolify in production). Coolify API tokens and GitHub user tokens are stored encrypted, like the GitHub user token in D20.
- Health and mission control output show booleans and commit ids, never secret values.
- Agent tokens and OAuth tokens are never logged. Removing a member revokes their connector access.
- Repo content is sent to the model only for the features that need it, capped, and never with `.env` files.

## Open questions

- **Q-O2** [open] When to rename the GitHub repo (`tlweave2/PLUMBLINE`) and the Coolify app to onplan. The npm packages, CLI and env vars were renamed on 2026-12-22 (DEC-84). (raised 2026-12-19)
