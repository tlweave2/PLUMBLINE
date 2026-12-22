# onplan spec

Last reviewed: 2026-12-21

This file is self-contained: a person or agent with no other context should be able to read it and know what onplan is, what already exists, what to build next, what to assume, and what not to touch. The numbered product decisions D1 to D21 are in BUILD.md; the high-level decisions for this build are below, and every detailed choice (names, shapes, rules, error handling) is pinned in DECISIONS.md.

## Purpose

onplan is for people and small teams who build software with coding agents (Claude Code, Codex, Cursor, Copilot) across several repos. Its core is a planning workflow: before any agent starts, onplan walks the person from an idea to a plan that two different models would build the same way, with every choice made by the person and pinned in DECISIONS.md (docs/PLANNING-WORKFLOW.md). Agents drift: they forget the plan, contradict earlier decisions, start without the files they need, and leave a pile of branches and pull requests nobody can see at once. onplan keeps one plan per repo (BUILD.md), checks every pull request against it, tells you whether a repo's agent files are ready before an agent starts, fixes those files only through pull requests, and lets you hand the same build step to two agents and compare the results. It is also Tim Weaver's portfolio project, built on Claude, so it must work for real on his own server.

Per Q10 (2026-12-21), onplan is a command-line tool first: `npm run plan` runs the planning workflow. The hosted web app stays in the repo (sign-up, projects, the Claude connector and the existing pages) and is not extended by this build.

## Background: what already exists

The product was first built as Plumbline (the name still used in code, packages, the CLI and the repo `tlweave2/PLUMBLINE`). Everything below is built, has tests, and has only been run against mock GitHub and Anthropic servers:

- BUILD.md format and parser, local stdio MCP server (`get_plan`, `log_change`, `raise_question`), CLI `plumbline-mcp` (init, generate, health, status, push, pull, doctor, sync-agents, connect, snippet). Milestones M1 to M4.
- Hosted app (Next.js): email and GitHub sign-in, projects, invites, team pages, Atom feed, demo page, daily digest through Slack and email, admin metrics. M5.
- Claude custom connector: hosted MCP at `/mcp` with OAuth 2.1, PKCE and dynamic client registration; `claim_milestone` tool. M6, M9.
- AI-written plans from a description or repo, plan health lint, merged PRs auto-logged with proposals a person applies, opt-in plan write-back as a PR. M7, M8.
- PR drift check: GitHub App webhook, advisory single comment that cites a decision. M3.
- Agent-file templates and a completeness checklist of about 60 checks in `templates/agent-files` (docs only, no code yet).
- The planning tool `packages/planner` (`npm run plan`): the workflow loop, the intent stage, the gap catalog, cost caps, `--check` and `--replan` (DEC-73, DEC-74, DEC-75, DEC-76, DEC-77).

Not yet done: running live on real repos (M10), and requirements R4 onward that remain in this build.

## Users and main flows

1. Tim deploys onplan on Coolify at https://onplan.dev → sign-up, projects, the Claude connector and the PR check work against real GitHub and Anthropic. (Later, steps 2 to 4.)
2. A user opens a project → sees whether the repo's agent files (AGENTS.md, CLAUDE.md, SPEC.md, BUILD_STEPS.md, PROGRESS.md) are ready for agents, with a list of what is missing or stale.
3. A user clicks "Propose fix" → onplan opens a pull request with the fixed files; nothing is written to the default branch.
4. A user runs `npm run plan` → gets a plan from an idea or an existing repo, confirms the intent and examples, settles every open choice, and gets a plan that two models would build the same way.
5. A pull request runs the `--check` GitHub Action → when the code and the locked plan disagree, the check fails and says which side to change.
6. A user runs `plumbline-mcp race --step 3` in a repo → the same step goes to Claude Code and Codex in separate git worktrees, each result is checked with the step's own Check command, and the result appears in the terminal.

## Requirements

- **R4** When CLAUDE.md only imports AGENTS.md, AGENTS.md is the source and is never overwritten — check: agent-file sync tests for the import case.
- **R5** A pure `agentLint` runs the deterministic checks in `templates/agent-files/CHECKLIST.md` (groups F, A, C, S, B, P) plus the build-type checks in `templates/agent-files/build-types.md` — check: one passing and one failing fixture per check id.
- **R6** Git checks G1 to G4 run locally, and P3 and P4 confirm the commits named in PROGRESS.md — check: tests on temporary git repos.
- **R7** `plumbline-mcp doctor` prints agent-file findings and exits with code 1 on any `block` finding — check: CLI test and a run on this repo.
- **R8** A GitHub Action runs `npm run plan -- --check` on every pull request and reports disagreements in a readable form, failing the job when the code and plan disagree — check: workflow template test and `packages/planner/test/maintain.test.ts`.
- **R9** Every change onplan makes to a user's repo is one commit on a `plumbline/` branch plus a pull request; no code path writes to the default branch — check: mock GitHub tests that fail on any write to the base ref.
- **R10** Fixes for agent-file findings (missing files from templates, the CLAUDE.md import, regenerated copies, gitignore entries) can be proposed as a PR from the dashboard and prepared on a local branch from the CLI — check: tests and an e2e step.
- **R11** Per project, the repo's files or onplan's hosted copy can be the source of truth; new projects default to the repo — check: tests for both settings.
- **R14** `plumbline-mcp race` runs one step with two or more agent commands in separate git worktrees from the same commit and records the step Check's pass or fail, wall time, cost or tokens when the agent reports them, and diff size — check: tests with fake agent scripts.

## Out of scope

- Deploying, setting env var values, changing DNS, or buying anything (Tim does these).
- Calling real Claude Code, Codex, GitHub, Anthropic, Coolify or OpenAI from tests or from the build run.
- Blocking merges (D4) or merging anything automatically.
- Renaming the repo, the npm packages, the CLI or the Coolify app from Plumbline to onplan (an open step for Tim, see Q-O2).
- GitLab and other hosts besides GitHub. Billing. A chat.
- The hosted app running agents. Races run only on the user's own machine through the CLI.

## Later and dropped (Q10, 2026-12-21)

Moved to the "Later" section of BUILD_STEPS.md (not built now):

- R1 (later): the production server starts with the Railpack commands Coolify uses and reports which commit it runs — check: `scripts/start-check.mjs`.
- R2 (later): every environment variable the code reads is listed in `.env.example` and in docs/COOLIFY.md — check: env coverage test.
- R3 (later): one command tells Tim what works on a live deployment, from sign-up to an MCP call — check: `scripts/live-smoke.mjs`.
- R12 (later): mission control lists, per linked repo, default-branch head, open PRs, stale flag, mergeable state, CI state and drift flag.
- R13 (later): mission control shows which commit each deployment runs and how far it is behind the default branch.
- R15 (later): race results upload to the hosted project and show as a scoreboard.

Dropped because `npm run plan` covers them (steps 14 to 22 removed):

- R16 to R25: the planning workflow and its upgrades as hosted web pages and features. The command-line tool has the intent stage, draft, choices, outline rounds, confirmed examples and the catalog's learning step (DEC-73 to DEC-79).

The existing sign-up, OAuth Claude connector and web pages stay in the repo untouched.

## Decisions

- **D-O1** (2026-12-19) Build as if both proposals in BUILD.md Q7 are accepted: AGENTS.md is the source when CLAUDE.md only imports it (changes D19), and the repo copy wins over the hosted copy for new projects (changes D14 and D18) — because Tim wants agent files git-controlled. These are DECISIONS.md Q1 and Q2; the run does not start until Tim has answered them. BUILD.md decisions are not rewritten.
- **D-O2** (2026-12-19) Agent-file checks are advisory like the PR check (D4), and model-based checks comment only when confident (D10) — because a noisy or blocking checker gets switched off. Deterministic checks run first and need no model.
- **D-O3** (2026-12-19) Race results go to a REST endpoint authenticated with the project's agent token, not a new MCP tool — because D3 and D12 keep the MCP tool count small. (The upload endpoint is later per Q10; the race runner stays.)
- **D-O4** (2026-12-19) Production is built by Coolify's Railpack with `npm ci`, `npm run build:web` and `npm run start -w apps/web` on port 3000; no Dockerfile — because that setup already exists and works for this npm-workspaces repo.
- **D-O5** (2026-12-19) The product name is onplan and the domain is onplan.dev (answers BUILD.md Q3 for the product); code keeps the Plumbline name until the rename step — because renaming packages mid-build would break every path in this plan.
- **D-O6** (2026-12-19) The default model stays Claude Haiku through the Anthropic API. Another provider can be tried later through `ANTHROPIC_BASE_URL` if it speaks Anthropic's format, only after `scripts/drift-eval.mjs` passes against it — because onplan has only been tested with Claude.
- **D-O7** (2026-12-21) onplan is a command-line tool first; build steps 14 to 22 are dropped, steps 9 and 10 are replaced by the `--check` GitHub Action and its output, and steps 2 to 4, 23 to 25 and 27 move to Later — because `npm run plan` already runs the workflow and the hosted pages are not being extended (Q10).

## Tech stack

- Language and framework: TypeScript, Node 22, Next.js 16 (`apps/web`), node:test.
- Data: Postgres 18 in production (Coolify resource), PGlite locally and in tests.
- Hosting and deploy target: Coolify on Tim's Contabo VPS (8 cores, 24 GB), Railpack build, domains https://onplan.dev and https://www.onplan.dev, deploying from branch `claude/lucid-mayer-p3san4`. (Later per Q10.)
- Key libraries: `@modelcontextprotocol/sdk` (MCP), `pg` and `@electric-sql/pglite` (storage), `next` and `react` and `react-dom` (web), `zod` (validation), `typescript` (build and types), `@anthropic-ai/sdk` (model calls).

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

- `/` home, `/login` sign-up and log-in, `/dashboard` project list, `/dashboard/[id]` project (plan, health, members, settings; gains Agent files and Propose fix), `/t/[slug]` public team page, `/invite/[token]`, `/demo`, `/oauth/authorize` consent screen. These existing pages stay and are not extended beyond R10 and R11.

## API, data and auth

- Endpoint contract: `docs/API.md`. Endpoints in this build: the project actions `propose-fix` and `source-setting`.
- Data model (tables in `packages/server/src/db.ts`): teams (projects), users, memberships, invites, log_entries, questions, events, installs, drift_checks, claims, proposals, oauth_clients, oauth_codes, oauth_tokens. This build adds `agent_checks` and project columns for the source of truth.
- Auth: session cookie (signed with `PLUMBLINE_SESSION_SECRET`) for browsers, agent token or OAuth bearer for agents, HMAC signature for the GitHub webhook.
- Rate limits: in-memory fixed window in `apps/web/lib/ratelimit.ts`; limited requests get status 429.
- Error format: JSON with an `error` message and a 4xx or 5xx status.

## CLI

- Commands today: `plumbline-mcp` (stdio MCP server), init, generate, health, status, push, pull, doctor, sync-agents, connect, snippet; and `npm run plan` with `--dir`, `--apply`, `--status`, `--upgrade-prompts`, `--merge-catalog`, `--write`, `--check`, `--json`, `--replan`, `--recheck`, `--config`, `--catalog`.
- New in this build: `doctor --json`, `fix`, `race --step N` with `--agents`, `--timeout` and `--upload`.
- Exit codes: 0 ok, 1 problems found or bad usage (the planning tool uses 2 for bad usage and 3 for a tool failure).
- Config: `.mcp.json` for the MCP server, `plumbline.race.json` (new, DEC-46) for race agent commands; environment variables `PLUMBLINE_URL`, `PLUMBLINE_TOKEN`, `PLUMBLINE_AUTHOR`, `PLUMBLINE_FILE`, `ANTHROPIC_API_KEY` (named in `.env.example`), `DEEPSEEK_API_KEY` (named in `.env.example`).
- Output: plain text lines by default; `--json` where noted.

## AI features

- The model drafts plans, finds open choices and proposes options, reads plans as a stranger, outlines builds, writes acceptance criteria, flags drift in PRs, proposes plan updates after merges, and reviews plans. It never records a decision or applies a change by itself (D13, DECISIONS.md DEC-63), and a PR comment needs high confidence and a real decision id (D10). The workflow's prompts and output shapes are in docs/PLANNING-WORKFLOW.md and `packages/planner/prompts/`.
- Models: per Q6 and Q7, Claude Sonnet 5.5 writes plans, Claude Haiku 5.5 runs the outline checks, and DeepSeek is the second outline model (DEC-77).
- Tools it can call: the hosted and local MCP tools listed in `docs/API.md`; agents call them, not the model inside onplan.
- Eval: `node scripts/drift-eval.mjs` runs planted PRs against the real model; the pass bar is every planted bad PR flagged with the right decision and no clean PR flagged. Needs a real key, so Tim runs it.
- Cost budget: one small-model call per checked PR or merge on a diff capped near 24,000 characters; trivial diffs make no call. Planning calls use the models in `packages/planner/src/config.ts` and run only when the person runs `npm run plan`.
- Safety limits: never send secrets or `.env` content to the model; never auto-apply model output.

## Environments

- Local: `npm run dev`, PGlite, no keys needed.
- Tests: PGlite and mock servers (`scripts/e2e/mocks.mjs`).
- Production: Coolify at https://onplan.dev from branch `claude/lucid-mayer-p3san4`. There is no staging. (Later per Q10.)
- Health check: `GET /api/health` (booleans only; R1 adds the commit, later).
- Backups: none yet for the server or Postgres (Contabo auto backup is off). Tim should turn on Coolify's scheduled Postgres backups before real users arrive.
- Env var names set in Coolify (values are Tim's and never in the repo): `DATABASE_URL` (set), `PLUMBLINE_PUBLIC_URL` (set), `PLUMBLINE_MODEL` (set), and still empty: `PLUMBLINE_SESSION_SECRET`, `ANTHROPIC_API_KEY`, `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `PLUMBLINE_ADMIN_TOKEN`, `RESEND_API_KEY`, `DIGEST_FROM`.

## Interfaces

- `packages/core/src/agentfiles.ts`: `chooseSource`, `renderAgentFiles`, `inSync` (R4, DEC-19 to DEC-21).
- `packages/core/src/agentlint.ts` (new): `agentLint(input, options)` and `readiness(findings)`, shapes in DECISIONS.md DEC-22.
- `packages/core/src/buildtypes.ts` (new): `detectBuildTypes(tree, manifests)` (DEC-27, DEC-28).
- `packages/mcp/src/gitchecks.ts` (new): `GitRunner` and the git checks G1 to G4, P3 and P4 (DEC-29).
- `packages/core/src/agentfix.ts` (new): `applyFixes(input, findings)` (DEC-37).
- `GithubApi` in `packages/server/src/github.ts`: gains `proposeFilesPr` and `assertProposalRef` (DEC-35).
- `packages/planner/src/maintain.ts`: `checkRepo(repo, opts)` and `formatFindings(findings)` (DEC-73, DEC-79).
- `packages/mcp/src/race.ts` (new): `runRace(options)` returning `RaceResult[]` (DEC-48).
- Templates: `templates/agent-files/files/plan-check.yml.tmpl` (the `--check` GitHub Action, DEC-79).

## Exact strings

- `npm run plan -- --check` with no findings: `The plan and the code agree.`
- `npm run plan -- --check` with findings: `<N> disagreement(s): <check> <count>, ...` then one line per finding in the form `- [<check>] <where>: <text> (<label>)`.
- The four update labels: `change the code`, `change the plan (through a PR with a dated DEC)`, `change one side to match the other`, `a decision for a person`.
- `plumbline-mcp doctor` agent-file line for a fixable finding: `  FIX   <code> <message>`; for an info finding: `  info  <code> <message>`; when clean: `  ok    agent files ready`.
- Planning tool exit codes: 0 ok, 1 problems found or bad usage, 2 bad usage, 3 the tool failed.
- `npm run plan -- --check --json` prints JSON with keys `summary` and `findings` (the findings keep the `DriftFinding` fields below).

## Data shapes

- `DriftFinding`: `{ check: "plan" | "file" | "export" | "progress" | "library" | "version" | "blocked" | "record", update: "code" | "plan" | "either" | "person", where: string, text: string }`
- `CheckOptions`: `{ assumeAllDone?: boolean }`
- `AgentLintInput`: `{ files: Record<string, string>, tree: string[] }`
- `AgentLintOptions`: `{ now?: Date, git?: GitFacts }`
- `AgentFinding`: `{ level: "block" | "warn" | "info", code: string, message: string, path?: string }`
- `GitRunner`: `(args: string[], cwd: string) => Promise<{ code: number, stdout: string }>`
- `RepoRef`: `{ owner: string, repo: string, installationId?: number }`
- `RaceOptions`: `{ step: number | string, agents: string[], timeoutMinutes: number, check?: string, upload: boolean, repoDir: string }`
- `RaceResult`: `{ step: number | string, agent: string, passed: boolean, seconds: number, costUsd: number | null, inputTokens: number | null, outputTokens: number | null, files: string[], added: number, removed: number, branch: string, exitCode: number, timedOut: boolean }`

## Edge cases and failure modes

- Repo with no agent files at all → findings say so; "Propose fix" adds them from templates with placeholders left for a person to fill.
- Branch protection or permissions reject the fix branch → show GitHub's error; never retry against the default branch.
- A race agent hangs → the runner stops it after the timeout and records it as failed with the reason.
- `npm run plan -- --check` finds no plan files → one finding saying no SPEC.md and BUILD_STEPS.md exist and exit 1.
- Postgres unreachable at start → `/api/health` reports it and the app returns 503 on pages that need the database.
- A plan made with an older gap catalog or prompt version → `--check` reports it with the `--replan --recheck` command to run.

## Security and privacy

- Secrets live only in environment variables (Coolify in production). Coolify API tokens and GitHub user tokens are stored encrypted, like the GitHub user token in D20.
- Health output shows booleans and commit ids, never secret values.
- Agent tokens and OAuth tokens are never logged. Removing a member revokes their connector access.
- Repo content is sent to the model only for the features that need it, capped, and never with `.env` files.

## Open questions

- **Q-O2** [open] When to rename the repo, npm packages, CLI and Coolify app from Plumbline to onplan. Not needed for this build, which keeps the old names. (raised 2026-12-19)
