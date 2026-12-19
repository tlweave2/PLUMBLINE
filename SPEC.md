# Plumbline spec: the next five layers

Last reviewed: 2026-12-19

This spec covers the build in BUILD_STEPS.md. What Plumbline already is, and the decisions it must keep, are in BUILD.md (milestones M1 to M10, decisions D1 to D21).

## Purpose

Plumbline keeps a small team and its coding agents building the same thing. The base (accounts, hosted plan, Claude connector, PR drift check) is built but has only run against mock GitHub and Anthropic servers. This build makes it deployable on Tim's own server, then adds four things a person shipping many AI-built repos needs: a check that each repo's agent files are complete and current, fixes to those files that arrive only as pull requests, one screen showing every repo's branches, pull requests and what is live, and a way to hand the same build step to Claude Code and Codex and compare the results.

## Users and main flows
1. Tim deploys Plumbline on his Contabo server with Coolify at https://onplan.dev → sign-up, projects, connector and PR check work against real GitHub and Anthropic.
2. A user opens a project → sees whether the repo's agent files (AGENTS.md, CLAUDE.md, SPEC, BUILD_STEPS, PROGRESS) are ready for agents, with a to-do list of what is missing or stale.
3. A user clicks "Propose fix" → Plumbline opens a pull request with the fixed files; nothing is written to the default branch.
4. A user opens Mission control → sees every linked repo on one screen: open, stale and unmergeable pull requests, CI state, and which commit each deployment is actually running.
5. A user runs `plumbline-mcp race --step N` → the same step goes to Claude Code and Codex in separate worktrees, each result is checked with the step's own command, and a scoreboard shows pass, time and cost.

## Requirements
- **R1** The app builds as a container Coolify can deploy, with a health check and Postgres — check: `docker build` succeeds (or, without Docker, the Dockerfile test passes and `npm run build:web` passes); `/api/health` reports the running commit.
- **R2** Every environment variable the code reads is documented in `.env.example` and docs/COOLIFY.md — check: env coverage test.
- **R3** One command tells Tim what works on a live deployment, from sign-up to an MCP call — check: `scripts/live-smoke.mjs` passes against the local e2e server.
- **R4** When CLAUDE.md only imports AGENTS.md, AGENTS.md is the source and is never overwritten — check: agentfiles tests for the import case.
- **R5** A pure `agentLint` runs the deterministic checks in templates/agent-files/CHECKLIST.md (groups F, A, C, S, B, P) plus build-type checks — check: one passing and one failing fixture per check id.
- **R6** Git checks G1 to G4 run locally and P3/P4 check commits named in PROGRESS.md — check: tests on temporary git repos.
- **R7** `plumbline-mcp doctor` prints agent-file findings and exits non-zero on any `block` finding — check: CLI test and a run on this repo.
- **R8** The hosted app runs agent-file checks on pushes and PRs that touch agent files and shows them on the dashboard, in `get_plan` and in the digest — check: server tests with mock GitHub, e2e step.
- **R9** Every change Plumbline makes to a user's repo is one commit on a `plumbline/` branch plus a pull request; no code path writes to the default branch — check: mock GitHub tests that fail on any write to the base ref.
- **R10** Fixes for agent-file findings (missing files from templates, CLAUDE.md import, regenerated copies, gitignore) can be proposed as a PR from the dashboard and prepared on a local branch from the CLI — check: tests.
- **R11** Per project, the repo copy or the hosted copy can be the source of truth; new projects default to the repo copy — check: tests for both settings.
- **R12** Mission control lists, per linked repo: default-branch head, open PRs with age, stale flag, mergeable state, CI state and drift flag — check: server tests with mock GitHub.
- **R13** Mission control shows what each deployment is running, from Coolify's API or webhook, or GitHub Deployments, and how far it is behind the default branch — check: tests with a mock Coolify server.
- **R14** `plumbline-mcp race` runs one BUILD_STEPS step with two or more agent commands in separate git worktrees from the same commit and records pass/fail of the step's Check, wall time, cost or tokens when reported, and diff size — check: tests with fake agent scripts.
- **R15** Race results upload to the hosted project and show as a scoreboard — check: server test and e2e step.

## Out of scope
- Deploying, buying anything, or changing DNS (Tim does these).
- Calling real Claude Code, Codex, GitHub, Anthropic, Coolify or OpenAI from tests.
- Blocking merges (D4) or auto-merging anything.
- GitLab and other hosts besides GitHub.
- Billing.

## Decisions
- **D-O1** (2026-12-19) For this build, assume the Q7 proposals from PR #2: AGENTS.md is the source when CLAUDE.md only imports it (changes D19), and the repo copy wins over the hosted copy for new projects (changes D14/D18). Both are flagged for Tim in PROGRESS.md; BUILD.md decisions are not rewritten.
- **D-O2** (2026-12-19) Agent-file checks follow D4 and D10: advisory, never blocking, and model-based checks comment only when confident. The deterministic checks run first and need no model.
- **D-O3** (2026-12-19) Race results go to a REST endpoint authenticated with the project's agent token, not a new MCP tool (D3/D12 keep the MCP tool count small).
- **D-O4** (2026-12-19) Deploy target is a Dockerfile that Coolify builds, because the npm-workspaces monorepo is awkward for buildpacks.

## Tech stack
- Language / framework: TypeScript, Node 22, Next.js 16 (apps/web), node:test.
- Data: Postgres in production, PGlite locally and in tests.
- Hosting / deploy target: Coolify on Tim's Contabo VPS, domain onplan.dev, Dockerfile build.
- Key libraries: `@modelcontextprotocol/sdk`, `pg`, `@electric-sql/pglite`.

## Interfaces
- `packages/core/src/agentlint.ts`: `agentLint(files: Record<string, string>, tree: string[], opts?) => AgentFinding[]` where a finding has `level: "block" | "warn" | "info"`, `code` (checklist id), `message`, `path?`.
- `GithubApi` in `packages/server/src/github.ts`: gains `proposeFilesPr`, branch, PR, check-run and commit-by-path reads.
- `DeploySource` in `packages/server/src/deploys.ts`: `listDeployments(project) => { env, commit, deployedAt, status, url? }[]`, with Coolify and GitHub Deployments implementations.
- `POST /api/projects/:id/races` with `Authorization: Bearer <agent token>`.

## Edge cases and failure modes
- Repo with no agent files at all → findings say so; "Propose fix" adds them from templates.
- GitHub or Coolify API down or rate limited → mission control shows the last known state with its age, never an error page.
- A race agent hangs → the runner kills it after a timeout and records it as failed with the reason.
- Branch protection rejects the fix branch → show the GitHub error to the user; never retry against the default branch.

## Security and privacy
- Coolify API tokens and GitHub user tokens are stored encrypted, like the GitHub user token in D20.
- Health and mission-control output never include secret values, only booleans and commit ids.
- Race runs execute agent commands only on the user's own machine through the CLI; the hosted app never runs agents.

## Open questions
- **Q-O1** [open] Should the agent-file monitor also accept Plumbline's BUILD.md in place of SPEC + BUILD_STEPS + PROGRESS everywhere (checklist F5/F6 allow it), or push every repo toward the three-file set? Building with "either is fine". (raised 2026-12-19)
