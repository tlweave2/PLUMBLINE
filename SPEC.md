# onplan spec

Last reviewed: 2026-12-19

This file is self-contained: a person or agent with no other context should be able to read it and know what onplan is, what already exists, what to build next, what to assume, and what not to touch. The numbered product decisions D1 to D21 are in BUILD.md; the high-level decisions for this build are below, and every detailed choice (names, shapes, rules, error handling) is pinned in DECISIONS.md.

## Purpose

onplan is for people and small teams who build software with coding agents (Claude Code, Codex, Cursor, Copilot) across several repos. Its core is a planning workflow: before any agent starts, onplan walks the person from an idea to a plan that two different models would build the same way, with every choice made by the person and pinned in DECISIONS.md (docs/PLANNING-WORKFLOW.md). Agents drift: they forget the plan, contradict earlier decisions, start without the files they need, and leave a pile of branches and pull requests nobody can see at once. onplan keeps one plan per repo (BUILD.md), checks every pull request against it, tells you whether a repo's agent files are ready before an agent starts, fixes those files only through pull requests, shows every repo's branches, pull requests and live deployment on one screen, and lets you hand the same build step to two agents and compare the results. It is also Tim Weaver's portfolio project, built on Claude, so it must work for real on his own server.

Tim sees it working when: he signs in at https://onplan.dev, plans a new project from a description through intake, open choices and lock, links a repo, and sees the plan, a readiness report for its agent files, a "Propose fix" button that opens a pull request, a mission control page listing all his repos with what is live, and a scoreboard from a race between Claude Code and Codex.

## Background: what already exists

The product was first built as Plumbline (the name still used in code, packages, the CLI and the repo `tlweave2/PLUMBLINE`). Everything below is built, has tests, and has only been run against mock GitHub and Anthropic servers:

- BUILD.md format and parser, local stdio MCP server (`get_plan`, `log_change`, `raise_question`), CLI `plumbline-mcp` (init, generate, health, status, push, pull, doctor, sync-agents, connect, snippet). Milestones M1 to M4.
- Hosted app (Next.js): email and GitHub sign-in, projects, invites, team pages, Atom feed, demo page, daily digest (Slack or email), admin metrics. M5.
- Claude custom connector: hosted MCP at `/mcp` with OAuth 2.1, PKCE and dynamic client registration; `claim_milestone` tool. M6, M9.
- AI-written plans from a description or repo, plan health lint, merged PRs auto-logged with proposals a person applies, opt-in plan write-back as a PR. M7, M8.
- PR drift check: GitHub App webhook, advisory single comment that cites a decision. M3.
- Agent-file templates and a completeness checklist of about 60 checks in `templates/agent-files` (docs only, no code yet).

Not yet done: running live on real repos (M10), and everything in Requirements R4 onward.

## Users and main flows
1. Tim deploys onplan on Coolify at https://onplan.dev → sign-up, projects, the Claude connector and the PR check work against real GitHub and Anthropic.
2. A user opens a project → sees whether the repo's agent files (AGENTS.md, CLAUDE.md, SPEC.md, BUILD_STEPS.md, PROGRESS.md) are ready for agents, with a list of what is missing or stale.
3. A user clicks "Propose fix" → onplan opens a pull request with the fixed files; nothing is written to the default branch.
4. A user opens Mission control → sees every linked repo on one screen: default-branch head, open, stale and unmergeable pull requests, CI state, drift flags, and which commit each deployment is running.
5. A user plans a project → answers the intake questions for its build types, gets a drafted SPEC.md and BUILD_STEPS.md, settles every open choice on one screen, passes the completeness check and locks the plan as a pull request before any agent starts.
6. An agent hits a choice the locked plan doesn't cover → it calls `raise_question`, stops, and the choice comes back to the person.
7. A user runs `plumbline-mcp race --step 3` in a repo → the same step goes to Claude Code and Codex in separate git worktrees, each result is checked with the step's own Check command, and a scoreboard (pass, time, cost) appears in the terminal and on the project page.

## Requirements
- **R1** The production server starts with the Railpack commands Coolify uses and reports which commit it runs — check: `scripts/start-check.mjs` builds, starts the server and sees `/api/health` answer with `ok` and a `commit` field.
- **R2** Every environment variable the code reads is listed in `.env.example` and in docs/COOLIFY.md — check: env coverage test.
- **R3** One command tells Tim what works on a live deployment, from sign-up to an MCP call — check: `scripts/live-smoke.mjs` passes against the local e2e server.
- **R4** When CLAUDE.md only imports AGENTS.md, AGENTS.md is the source and is never overwritten — check: agent-file sync tests for the import case.
- **R5** A pure `agentLint` runs the deterministic checks in `templates/agent-files/CHECKLIST.md` (groups F, A, C, S, B, P) plus the build-type checks in `templates/agent-files/build-types.md` — check: one passing and one failing fixture per check id.
- **R6** Git checks G1 to G4 run locally, and P3 and P4 confirm the commits named in PROGRESS.md — check: tests on temporary git repos.
- **R7** `plumbline-mcp doctor` prints agent-file findings and exits with code 1 on any `block` finding — check: CLI test and a run on this repo.
- **R8** The hosted app runs agent-file checks on pushes and PRs that touch agent files and shows them on the dashboard, in `get_plan` and in the digest — check: server tests with mock GitHub and an e2e step.
- **R9** Every change onplan makes to a user's repo is one commit on a `plumbline/` branch plus a pull request; no code path writes to the default branch — check: mock GitHub tests that fail on any write to the base ref.
- **R10** Fixes for agent-file findings (missing files from templates, the CLAUDE.md import, regenerated copies, gitignore entries) can be proposed as a PR from the dashboard and prepared on a local branch from the CLI — check: tests and an e2e step.
- **R11** Per project, the repo's files or onplan's hosted copy can be the source of truth; new projects default to the repo — check: tests for both settings.
- **R12** Mission control lists, per linked repo: default-branch head, open PRs with age, stale flag, mergeable state, CI state and drift flag — check: server tests with mock GitHub.
- **R13** Mission control shows which commit each deployment runs, from Coolify's API or notifications, or GitHub Deployments, and how far it is behind the default branch — check: tests with a mock Coolify server.
- **R14** `plumbline-mcp race` runs one step with two or more agent commands in separate git worktrees from the same commit and records the step Check's pass or fail, wall time, cost or tokens when the agent reports them, and diff size — check: tests with fake agent scripts.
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

## Out of scope
- Deploying, setting env var values, changing DNS, or buying anything (Tim does these).
- Calling real Claude Code, Codex, GitHub, Anthropic, Coolify or OpenAI from tests or from the build run.
- Blocking merges (D4) or merging anything automatically.
- Renaming the repo, the npm packages, the CLI or the Coolify app from Plumbline to onplan (an open step for Tim, see Q-O2).
- GitLab and other hosts besides GitHub. Billing. A chat.
- The hosted app running agents. Races run only on the user's own machine through the CLI.

## Decisions
- **D-O1** (2026-12-19) Build as if both proposals in BUILD.md Q7 are accepted: AGENTS.md is the source when CLAUDE.md only imports it (changes D19), and the repo copy wins over the hosted copy for new projects (changes D14 and D18) — because Tim wants agent files git-controlled. These are DECISIONS.md Q1 and Q2; the run does not start until Tim has answered them. BUILD.md decisions are not rewritten.
- **D-O2** (2026-12-19) Agent-file checks are advisory like the PR check (D4), and model-based checks comment only when confident (D10) — because a noisy or blocking checker gets switched off. Deterministic checks run first and need no model.
- **D-O3** (2026-12-19) Race results go to a REST endpoint authenticated with the project's agent token, not a new MCP tool — because D3 and D12 keep the MCP tool count small.
- **D-O4** (2026-12-19) Production is built by Coolify's Railpack with `npm ci`, `npm run build:web` and `npm run start -w apps/web` on port 3000; no Dockerfile — because that setup already exists and works for this npm-workspaces repo.
- **D-O5** (2026-12-19) The product name is onplan and the domain is onplan.dev (answers BUILD.md Q3 for the product); code keeps the Plumbline name until the rename step — because renaming packages mid-build would break every path in this plan.
- **D-O6** (2026-12-19) The default model stays Claude Haiku through the Anthropic API. Another provider can be tried later through `ANTHROPIC_BASE_URL` if it speaks Anthropic's format, only after `scripts/drift-eval.mjs` passes against it — because onplan has only been tested with Claude.

## Tech stack
- Language and framework: TypeScript, Node 22, Next.js 16 (`apps/web`), node:test.
- Data: Postgres 18 in production (Coolify resource), PGlite locally and in tests.
- Hosting and deploy target: Coolify on Tim's Contabo VPS (8 cores, 24 GB), Railpack build, domains https://onplan.dev and https://www.onplan.dev, deploying from branch `claude/lucid-mayer-p3san4`.
- Key libraries: `@modelcontextprotocol/sdk` (MCP), `pg` and `@electric-sql/pglite` (storage), `next` and `react` (web).

## Pages
- `/` home, `/login` sign-up and log-in, `/dashboard` project list, `/dashboard/[id]` project (plan, health, members, settings; gains Agent files, Propose fix and Scoreboard), `/t/[slug]` public team page, `/invite/[token]`, `/demo`, `/oauth/authorize` consent screen. New: `/mission` mission control.
- Design source: none; plain pages that work on a phone.
- Accessibility target: WCAG 2.1 AA. Supported browsers: current Chrome, Safari, Firefox and Edge.

## API, data and auth
- Endpoint contract: `docs/API.md`. New endpoints in this build: `POST /api/races` (agent token, DEC-49), `POST /api/coolify/[token]` (DEC-43), `POST /api/mission/refresh` (DEC-44), and the project actions `propose-fix`, `source-setting` and `deploy-setting`.
- Data model (tables in `packages/server/src/db.ts`): teams (projects), users, memberships, invites, log_entries, questions, events, installs, drift_checks, claims, proposals, oauth_clients, oauth_codes, oauth_tokens. This build adds the tables `agent_checks`, `repo_state` and `races`, and project columns for the source of truth and the deploy source (DECISIONS.md).
- Auth: session cookie (signed with `PLUMBLINE_SESSION_SECRET`) for browsers, agent token or OAuth bearer for agents, HMAC signature for the GitHub webhook, a per-project URL token for Coolify notifications.
- Rate limits: in-memory fixed window in `apps/web/lib/ratelimit.ts`; limited requests get status 429.
- Error format: JSON with an `error` message and a 4xx or 5xx status.

## CLI
- Commands today: `plumbline-mcp` (stdio MCP server), init, generate, health, status, push, pull, doctor, sync-agents, connect, snippet. New: `doctor --json`, `fix`, `race --step N` with `--agents`, `--timeout` and `--upload`.
- Exit codes: 0 ok, 1 problems found or bad usage.
- Config: `.mcp.json` for the MCP server, `plumbline.race.json` (new, DEC-46) for race agent commands; environment variables `PLUMBLINE_URL`, `PLUMBLINE_TOKEN`, `PLUMBLINE_AUTHOR`, `PLUMBLINE_FILE`.
- Output: plain text lines by default; `--json` where noted.

## AI features
- The model drafts plans, finds open choices and proposes options, reads plans as a stranger, outlines builds, writes acceptance criteria, flags drift in PRs, proposes plan updates after merges, and reviews plans. It never records a decision or applies a change by itself (D13, DECISIONS.md DEC-63), and a PR comment needs high confidence and a real decision id (D10). The workflow's prompts and output shapes are in docs/PLANNING-WORKFLOW.md.
- Tools it can call: the hosted and local MCP tools listed in `docs/API.md`; agents call them, not the model inside onplan.
- Eval: `node scripts/drift-eval.mjs` runs planted PRs against the real model; the pass bar is every planted bad PR flagged with the right decision and no clean PR flagged. Needs a real key, so Tim runs it.
- Cost budget: one small-model call per checked PR or merge on a diff capped near 24,000 characters; trivial diffs make no call. Planning calls use `PLUMBLINE_PLAN_MODEL` (DECISIONS.md Q6) and run only when the person presses a button.
- Safety limits: never send secrets or `.env` content to the model; never auto-apply model output.

## Environments
- Local: `npm run dev`, PGlite, no keys needed.
- Tests: PGlite and mock servers (`scripts/e2e/mocks.mjs`).
- Production: Coolify at https://onplan.dev from branch `claude/lucid-mayer-p3san4`. There is no staging.
- Health check: `GET /api/health` (booleans only; R1 adds the commit).
- Backups: none yet for the server or Postgres (Contabo auto backup is off). Tim should turn on Coolify's scheduled Postgres backups before real users arrive.
- Env var names set in Coolify (values are Tim's and never in the repo): `DATABASE_URL` (set), `PLUMBLINE_PUBLIC_URL` (set), `PLUMBLINE_MODEL` (set), and still empty: `PLUMBLINE_SESSION_SECRET`, `ANTHROPIC_API_KEY`, `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `PLUMBLINE_ADMIN_TOKEN`, `RESEND_API_KEY`, `DIGEST_FROM`.

## Interfaces
- `packages/core/src/intake.ts` and `packages/core/src/planflow.ts` (new): intake questions and the workflow's AI calls, validators and renderers (DEC-57 to DEC-69).
- `packages/core/src/agentlint.ts` (new): `agentLint(input, options)` and `readiness(findings)`, shapes in DECISIONS.md DEC-22.
- `GithubApi` in `packages/server/src/github.ts`: gains `proposeFilesPr` plus reads for branches, PRs with mergeable state, check runs, commits by path and compare.
- `packages/server/src/deploys.ts` (new): Coolify and GitHub Deployments readers returning environment, commit, deployed-at time and status (DEC-42).
- Race result (new): the fields in DEC-48.

## Edge cases and failure modes
- Repo with no agent files at all → findings say so; "Propose fix" adds them from templates with placeholders left for a person to fill.
- GitHub or Coolify API down or rate limited → mission control shows the last known state with its age, never an error page.
- A race agent hangs → the runner stops it after the timeout and records it as failed with the reason.
- Branch protection or permissions reject the fix branch → show GitHub's error; never retry against the default branch.
- Postgres unreachable at start → `/api/health` reports it and the app returns 503 on pages that need the database.

## Security and privacy
- Secrets live only in environment variables (Coolify in production). Coolify API tokens and GitHub user tokens are stored encrypted, like the GitHub user token in D20.
- Health and mission control output show booleans and commit ids, never secret values.
- Agent tokens and OAuth tokens are never logged. Removing a member revokes their connector access.
- Repo content is sent to the model only for the features that need it, capped, and never with `.env` files.

## Open questions
- **Q-O2** [open] When to rename the repo, npm packages, CLI and Coolify app from Plumbline to onplan. Not needed for this build, which keeps the old names. (raised 2026-12-19)
- Questions the run needs answered first are in DECISIONS.md (Q1 to Q5).
