# Plumbline

## Goal

Keep small teams and their coding agents building the same thing. One plan file (this one) lives in the repo; every agent reads it at the start of a session and logs back at the end; a check on every pull request flags work that drifts from it; and a plain web page shows the whole team, a teacher or a client where the build stands. Free, small-team, agent-neutral.

## Milestones

- [x] **M1** Plan file and local MCP — owner: tim — done when: BUILD.md format, parser and a local MCP server (get_plan, log_change, raise_question) work and are used daily
- [x] **M2** Hosted MCP and team page — owner: tim — done when: agents on two laptops log to one shared team page
- [x] **M3** Pull request drift check — owner: tim — done when: it flags a planted bad PR with the decision number
- [x] **M4** Five-minute setup — owner: tim — done when: the README quick start works from a clean clone (scripts/stranger-test.sh)
- [ ] **M5** Running live with real accounts — owner: tim — done when: deployed with a database, GitHub App installed, and a real PR flagged by the real model (needs the owner's accounts and keys; see docs/DEPLOY.md)

## Decisions

- **D1** (2026-12-05) The product name is Plumbline (the plan's working name was Keel). The npm name `plumbline` is taken, so packages are scoped `@plumbline/*` and are not published until a name is settled.
- **D2** (2026-12-05) BUILD.md is plain markdown with fixed section headings (Goal, Milestones, Decisions, Out of scope, Open questions, Agent log) so it reads fine on GitHub and parses without a library.
- **D3** (2026-12-05) The MCP server has exactly three tools: get_plan, log_change, raise_question. A fourth only when a user asks twice.
- **D4** (2026-12-05) The drift check is advisory only and never blocks a merge.
- **D5** (2026-12-05) The repo stays public. Secrets never go in the repo; deployment config is documented as environment variables only.
- **D6** (2026-12-05) Start repo-only: BUILD.md is edited in git, not on the team page. Revisit only if users ask.
- **D7** (2026-12-05) Core logic (parser, drift prompt and validation, metrics) lives in plain TypeScript packages with node:test tests, so it runs and is tested without a database or network.
- **D8** (2026-12-05) Anything posted publicly outside this repo is done by the owner, not by an agent. Scope is working programs: CLI, MCP server, team page and PR check. Pilots, outreach and case studies are dropped.
- **D9** (2026-12-05) Storage is raw SQL behind a small Db interface: Postgres via pg in production, PGlite (Postgres in WASM) for local dev and tests. This replaces the plan's Prisma, which needs engine downloads and a running database to test.
- **D10** (2026-12-05) The drift check comments only when the model is high-confidence and, for a contradiction, cites a decision id that exists in BUILD.md; anything else is recorded but silent. It checks against BUILD.md on the PR's base branch so a PR cannot rewrite the plan to pass.

## Out of scope

- Real-time co-editing (GitHub already does it)
- A chat
- Blocking checks
- Slack
- Billing
- GitLab support

## Open questions

- **Q2** [open] Should BUILD.md also be editable on the team page? Default is repo-only (D6). (raised by plan, 2026-12-05)
- **Q3** [open] Final product name and domain: `plumbline` is taken on npm. (raised by plan, 2026-12-05)
- **Q4** [open] Run `ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs` and tune the prompt: the pipeline is tested with a stand-in model, but the real model has not been run against it yet. (raised by claude-code, 2026-12-05)
- **Q6** [open] Owner-only steps: deploy (docs/DEPLOY.md), register the GitHub App, set DATABASE_URL, GITHUB_* and ANTHROPIC_API_KEY, run scripts/drift-eval.mjs. (raised by claude-code, 2026-12-05)

## Agent log

- [2026-12-05T19:49:08Z] **claude-code** M1 — BUILD.md parser and writers, local stdio MCP server (get_plan, log_change, raise_question), init and status CLI (files: packages/core, packages/mcp)
- [2026-12-05T19:49:08Z] **claude-code** M2 — Hosted MCP at /mcp with per-team tokens, push and pull CLI, Postgres/PGlite hub, Next.js team page; verified with two clients over real HTTP (files: packages/server, apps/web)
- [2026-12-05T19:51:23Z] **claude-code** M3 — Drift check: prompt, output validation, diff cap, trivial-diff skip, signed GitHub webhook, single updating PR comment with thumbs links, ratings and install tracking; planted bad PR flagged with D1 in tests using a stand-in model (files: packages/server/src/drift.ts, packages/server/src/github.ts, packages/server/src/webhook.ts, scripts/drift-eval.mjs, apps/web/app/api)
- [2026-12-05T19:53:37Z] **claude-code** M4 — Setup path: README quick start verified in a clean clone in 17s (scripts/stranger-test.sh), doctor command, .env.example, GitHub App manifest, DEPLOY.md, CI workflow (files: README.md, docs/DEPLOY.md, scripts/stranger-test.sh, packages/mcp/src/cli.ts)
- [2026-12-05T19:59:11Z] **claude-code** — Created the repo's main branch from the working branch (it did not exist) after owner approval; M1-M3 done, M4 built, M5/M6 prepared. Remaining items are owner-only steps (Q1-Q6). (files: BUILD.md)
- [2026-12-05T20:19:11Z] **claude-code** M4 — Dropped pilots, outreach and case study from repo and plan; scope is working programs. Added GITHUB_API_URL/ANTHROPIC_BASE_URL overrides and ran the PR check end to end through the real web server against mock GitHub and Anthropic servers (bad signature 401, comment with D7 posted, thumbs rating, metrics, team page) (files: BUILD.md, README.md, docs, packages/server/src, apps/web/app/api/github/route.ts)
