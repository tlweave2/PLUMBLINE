# onplan

## Goal

Keep small teams and their coding agents building the same thing. One plan file (this one) lives in the repo; every agent reads it at the start of a session and logs back at the end; a check on every pull request flags work that drifts from it; and a plain web page shows the whole team, a teacher or a client where the build stands. Free, small-team, agent-neutral.

## Milestones

- [x] **M1** Plan file and local MCP — owner: tim — done when: BUILD.md format, parser and a local MCP server (get_plan, log_change, raise_question) work and are used daily
- [x] **M2** Hosted MCP and team page — owner: tim — done when: agents on two laptops log to one shared team page
- [x] **M3** Pull request drift check — owner: tim — done when: it flags a planted bad PR with the decision number
- [x] **M4** Five-minute setup — owner: tim — done when: the README quick start works from a clean clone (scripts/stranger-test.sh)
- [x] **M5** Accounts and projects — owner: tim — done when: a person can sign up, create a project and manage it in the browser
- [x] **M6** Claude custom connector — owner: tim — done when: the hosted MCP server completes the OAuth flow Claude's custom connectors use, with setup steps in docs/CONNECTOR.md
- [x] **M7** AI-written plan — owner: tim — done when: a project's BUILD.md can be generated from a description or an existing repo and always validates
- [x] **M8** Plan health and self-updating plan — owner: tim — done when: the plan is linted for gaps, and a merged PR logs itself and files proposals
- [x] **M9** Milestone claims — owner: tim — done when: two agents cannot hold the same milestone and the team page shows who has what
- [ ] **M10** Running live on real repos — owner: tim — done when: deployed with a database, GitHub App installed, Claude connected, and a real PR flagged by the real model (needs the owner's accounts and keys; see docs/DEPLOY.md)
- [x] **M11** Agent-file monitor — owner: tim — done when: `onplan-mcp doctor` and the dashboard report agent-file readiness using templates/agent-files/CHECKLIST.md
- [x] **M12** Git-only changes — owner: tim — done when: every write onplan makes to a user's repo is a branch plus a PR, and agent-file fixes can be proposed as PRs
- [x] **M13** Mission control — owner: tim — done when: one page shows each linked repo's open PRs, CI state and the commit each deployment runs
- [x] **M14** Multi-model runs — owner: tim — done when: `onplan-mcp race` runs one step with Claude Code and Codex and the project page shows the scoreboard
- [x] **M15** Planning workflow — owner: tim — done when: a person goes from a description to a locked plan through intake, AI draft, open choices they decide, a completeness check and a lock PR (docs/PLANNING-WORKFLOW.md)
- [x] **M16** Plan upgrades — owner: tim — done when: two-model outline differences, acceptance criteria per step and lessons from earlier builds feed the planning workflow
- [ ] **M17** Front end rewrite — owner: tim — check: `npm run build:web && npm run e2e` — done when: a person goes from one idea box to a plan their agent can build, on one page per project, with every failure shown

## Decisions

- **D1** (2026-12-05) The product name is onplan (the plan's working name was Keel). The npm name `onplan` is taken, so packages are scoped `@onplan/*` and are not published until a name is settled.
- **D2** (2026-12-05) BUILD.md is plain markdown with fixed section headings (Goal, Milestones, Decisions, Out of scope, Open questions, Agent log) so it reads fine on GitHub and parses without a library.
- **D3** (2026-12-05) The MCP server has exactly three tools: get_plan, log_change, raise_question. A fourth only when a user asks twice.
- **D4** (2026-12-05) The drift check is advisory only and never blocks a merge.
- **D5** (2026-12-05) The repo stays public. Secrets never go in the repo; deployment config is documented as environment variables only.
- **D6** (2026-12-05) Start repo-only: BUILD.md is edited in git, not on the team page. Revisit only if users ask.
- **D7** (2026-12-05) Core logic (parser, drift prompt and validation, metrics) lives in plain TypeScript packages with node:test tests, so it runs and is tested without a database or network.
- **D8** (2026-12-05) Anything posted publicly outside this repo is done by the owner, not by an agent. Scope is working programs: CLI, MCP server, team page and PR check. Pilots, outreach and case studies are dropped.
- **D9** (2026-12-05) Storage is raw SQL behind a small Db interface: Postgres via pg in production, PGlite (Postgres in WASM) for local dev and tests. This replaces the plan's Prisma, which needs engine downloads and a running database to test.
- **D10** (2026-12-05) The drift check comments only when the model is high-confidence and, for a contradiction, cites a decision id that exists in BUILD.md; anything else is recorded but silent. It checks against BUILD.md on the PR's base branch so a PR cannot rewrite the plan to pass.
- **D11** (2026-12-05) onplan becomes a hosted product: a person signs up, creates a project, AI drafts BUILD.md from a description or an existing repo, and the product keeps checking that the plan is complete and that work follows it. The local CLI and file-based MCP server stay as the free, account-free path.
- **D12** (2026-12-05) Claims need a fourth MCP tool, claim_milestone, so agents don't duplicate work. This supersedes D3 (three tools). It is hosted-only; local single-user mode doesn't need it.
- **D13** (2026-12-05) After a merge, onplan auto-logs the PR and files proposals (tick a milestone, add a decision, raise a question) that a human applies or dismisses with one click. It never edits milestones or decisions on its own.
- **D14** (2026-12-05) Writing the plan back into the repo is opt-in per project because it needs GitHub contents: write on top of the default contents: read. Default is off; the hosted plan stays the source of truth and can be pulled with onplan-mcp pull.
- **D15** (2026-12-05) Claude custom connector support uses OAuth 2.1 with PKCE, dynamic client registration and protected-resource metadata. Each connection is bound to the one project the user picks on the consent screen. Sign-up is email and password (scrypt) so it works with no external accounts; GitHub sign-in can be added later.
- **D16** (2026-12-05) One GitHub repo can be linked to only one project, so webhooks are never ambiguous.
- **D17** (2026-12-05) Teammates join by one-time owner-issued invite link; no email service, so no verification or password reset (limit noted in docs).
- **D18** (2026-12-05) The hosted plan, when present, is what PR checks compare against; the repo BUILD.md is the fallback.
- **D19** (2026-12-05) Agent instruction files come from one source: whichever of CLAUDE.md or AGENTS.md the repo already has. The rest (Copilot, Cursor, the other of the pair) are generated and marked as generated, never edited by hand.
- **D20** (2026-12-05) GitHub sign-in uses the existing GitHub App's user authorization; the user token is stored encrypted, expires with GitHub's 8-hour limit, and is used only to list repos and read the repo they pick. Email sign-up stays.
- **D21** (2026-12-05) The daily digest is built from plan, log and drift facts only (no model call), goes only to a channel the project owner configured (Slack webhook or member email), and is triggered by an external scheduler.
- **D22** (2026-12-23) The website has one path: Idea, Check, Choices, Look, Repo, Build, on one page per project (`/p/[id]`). Everything else is settings. Quick start and the "have AI write the plan" checkbox are retired; both now lead to New project and the planner, so D11's AI draft comes from the planner. Reason: Tim asked for a front end flow rewrite on Dec 23.
- **D23** (2026-12-23) When a person presses the button that names it, onplan also uses their GitHub token to make a private repo on their account and add it to their App installation. This widens D20. A repo with no commits gets the plan as its first commits; every repo with commits still gets a pull request. Reason: Tim asked for a Repo step in the front end flow rewrite on Dec 23.
- **D24** (2026-12-23) onplan deploys from `main`, and `main` is the default branch; `claude/lucid-mayer-p3san4` is retired. Reason: Tim asked for it in the front end flow rewrite on Dec 23, so there is one branch to merge into and deploy.

## Out of scope

- Real-time co-editing (GitHub already does it)
- A chat
- Blocking checks
- Slack
- Billing
- Blocking merges, even for hosted projects
- GitLab support

## Open questions

- **Q3** [open] Final product name and domain: `onplan` is taken on npm. (raised by plan, 2026-12-05)
- **Q4** [open] Run `ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs` and tune the prompt: the pipeline is tested with a stand-in model, but the real model has not been run against it yet. (raised by claude-code, 2026-12-05)
- **Q6** [open] Owner-only steps: deploy with Postgres (docs/DEPLOY.md), register the GitHub App, set ANTHROPIC_API_KEY and the other variables, add the connector in Claude (docs/CONNECTOR.md), then run scripts/check-live.mjs and scripts/drift-eval.mjs. (raised by claude-code, 2026-12-05)
- **Q7** [open] Agent files: should AGENTS.md be the source when CLAUDE.md only imports it (changes D19), and should the repo copy win over the hosted plan so agent files stay git-controlled (changes D14/D18)? Proposed in templates/agent-files/ONPLAN-INTEGRATION.md, not applied. (raised by claude, 2026-12-19)

## Agent log

- [2026-12-05T19:49:08Z] **claude-code** M1 — BUILD.md parser and writers, local stdio MCP server (get_plan, log_change, raise_question), init and status CLI (files: packages/core, packages/mcp)
- [2026-12-05T19:49:08Z] **claude-code** M2 — Hosted MCP at /mcp with per-team tokens, push and pull CLI, Postgres/PGlite hub, Next.js team page; verified with two clients over real HTTP (files: packages/server, apps/web)
- [2026-12-05T19:51:23Z] **claude-code** M3 — Drift check: prompt, output validation, diff cap, trivial-diff skip, signed GitHub webhook, single updating PR comment with thumbs links, ratings and install tracking; planted bad PR flagged with D1 in tests using a stand-in model (files: packages/server/src/drift.ts, packages/server/src/github.ts, packages/server/src/webhook.ts, scripts/drift-eval.mjs, apps/web/app/api)
- [2026-12-05T19:53:37Z] **claude-code** M4 — Setup path: README quick start verified in a clean clone in 17s (scripts/stranger-test.sh), doctor command, .env.example, GitHub App manifest, DEPLOY.md, CI workflow (files: README.md, docs/DEPLOY.md, scripts/stranger-test.sh, packages/mcp/src/cli.ts)
- [2026-12-05T19:59:11Z] **claude-code** — Created the repo's main branch from the working branch (it did not exist) after owner approval; M1-M3 done, M4 built, M5/M6 prepared. Remaining items are owner-only steps (Q1-Q6). (files: BUILD.md)
- [2026-12-05T20:19:11Z] **claude-code** M4 — Dropped pilots, outreach and case study from repo and plan; scope is working programs. Added GITHUB_API_URL/ANTHROPIC_BASE_URL overrides and ran the PR check end to end through the real web server against mock GitHub and Anthropic servers (bad signature 401, comment with D7 posted, thumbs rating, metrics, team page) (files: BUILD.md, README.md, docs, packages/server/src, apps/web/app/api/github/route.ts)
- [2026-12-05T20:50:48Z] **claude-code** M5 — Accounts (email + scrypt password, signed cookie sessions), dashboard, project creation and management page (plan editor, token rotation, repo linking), CSRF origin checks, rate limits (files: packages/server/src/accounts.ts, apps/web/app/dashboard, apps/web/app/login, apps/web/app/api/auth, apps/web/app/api/projects)
- [2026-12-05T20:50:48Z] **claude-code** M6 — Claude custom connector support: OAuth 2.1 with PKCE, dynamic client registration, protected-resource and authorization-server metadata, rotating refresh tokens, consent screen bound to one project; docs/CONNECTOR.md; verified with a real MCP client over HTTP (files: packages/server/src/oauth.ts, apps/web/app/oauth, apps/web/app/.well-known, docs/CONNECTOR.md)
- [2026-12-05T20:50:48Z] **claude-code** M7 — AI-written plans from a description or an existing repo (web and onplan-mcp generate), validated and retried once; read-only GitHub repo snapshots (files: packages/core/src/generate.ts, packages/server/src/project.ts, packages/mcp/src/cli.ts)
- [2026-12-05T20:50:48Z] **claude-code** M8 — Plan health lint shown in get_plan and the dashboard; merged PRs auto-log and file proposals applied by a human; opt-in write-back as a PR; check-live.mjs reports what still needs accounts or keys (files: packages/core/src/lint.ts, packages/server/src/merge.ts, packages/server/src/webhook.ts, scripts/check-live.mjs)
- [2026-12-05T20:50:48Z] **claude-code** M9 — claim_milestone tool: one holder per milestone, race-safe, 4h expiry refreshed by log_change, released when done; shown on the team page (files: packages/mcp/src/server.ts, packages/server/src/hub.ts)
- [2026-12-05T21:01:57Z] **claude-code** M5 — Feature audit: added invites, members and removal, project deletion, Atom activity feed, AI plan review proposals, installation-to-project linking, hosted plan as webhook source; added in-repo e2e (npm run e2e) (files: packages/server/src/accounts.ts, packages/server/src/review.ts, packages/server/src/feed.ts, apps/web/app/invite, scripts/e2e/run.mjs)
- [2026-12-05T21:02:37Z] **claude-code** M5 — Feature audit finished: web UI for invites, members, delete, AI review, Atom feed and App install link; in-repo e2e (npm run e2e) passes 40+ steps; all unit tests pass. (files: apps/web/app/dashboard/[id]/page.tsx, scripts/e2e/run.mjs, docs/DEPLOY.md)
- [2026-12-05T21:12:07Z] **claude-code** M5 — Added Sign in with GitHub, quick start with first drift report, public demo project, daily digest (Slack and email), and agent-file sync plus MCP config for Cursor, Copilot and Codex (files: packages/core/src/agentfiles.ts, packages/server/src/ghauth.ts, packages/server/src/firstreport.ts, packages/server/src/demo.ts, packages/server/src/digest.ts, apps/web/app/api/quickstart, scripts/e2e/flow.mjs)
- [2026-12-19T05:20:00Z] **claude** — Added agent-file templates (AGENTS, CLAUDE, SPEC, BUILD_STEPS, PROGRESS, env, Stop hook), per-build-type sections, a completeness checklist with git-control checks, and integration notes; docs only, no code changes (files: templates/agent-files/, BUILD.md)
- [2026-12-19T06:15:00Z] **claude** — Wrote onplan's own plan files from the agent-file templates (product name onplan, domain onplan.dev, Coolify Railpack deploy from claude/lucid-mayer-p3san4) and planned the overnight build of M10 (Coolify deploy-readiness) and new milestones M11-M14: SPEC.md, BUILD_STEPS.md, PROGRESS.md, OVERNIGHT-PROMPT.md, guard hook; AGENTS.md is now the main instructions file with CLAUDE.md importing it, as proposed in Q7 (files: SPEC.md, BUILD_STEPS.md, PROGRESS.md, OVERNIGHT-PROMPT.md, AGENTS.md, CLAUDE.md, .claude/, scripts/overnight.sh, scripts/overnight-prompt.txt, BUILD.md)
- [2026-12-22T00:00:00Z] **claude** M10 — Phase 1 deploy-ready: start check, env coverage and COOLIFY.md, live-smoke.mjs (files: scripts/start-check.mjs, scripts/live-smoke.mjs, docs/COOLIFY.md, packages/server/test/env.test.ts)
- [2026-12-22T00:00:00Z] **claude** M11 — Phase 2 agent-file monitor: import-aware sync, agentLint with F/A/B/S/P/C checks and build types, git checks, doctor --json, hosted agent checks on push/PR, dashboard/get_plan/digest findings (files: packages/core/src/agentlint.ts, packages/core/src/buildtypes.ts, packages/mcp/src/gitchecks.ts, packages/server/src/agentcheck.ts)
- [2026-12-22T00:00:00Z] **claude** M12 — Phase 3 git-only changes: proposeFilesPr and guard, template generation, agent fixes as PRs and CLI fix, source of truth per project (files: packages/server/src/github.ts, packages/core/src/agentfix.ts, packages/server/src/plansession.ts)
- [2026-12-22T00:00:00Z] **claude** M15 — Phase 4 planning workflow: intake, draft/import, choices and decide, check, lock, new choices during build (files: packages/core/src/intake.ts, packages/core/src/planflow.ts, packages/server/src/plansession.ts, apps/web/app/dashboard/[id]/plan/page.tsx)
- [2026-12-22T00:00:00Z] **claude** M16 — Phase 5 plan upgrades: two-model outline comparison, acceptance criteria and test stubs, lessons in intake (files: packages/core/src/planflow.ts, packages/server/src/plansession.ts)
- [2026-12-22T00:00:00Z] **claude** M13 — Phase 6 mission control: repo state cache, Coolify/GitHub deployment readers, notification route, /mission page (files: packages/server/src/mission.ts, packages/server/src/deploys.ts, apps/web/app/mission/page.tsx)
- [2026-12-22T00:00:00Z] **claude** M14 — Phase 7 multi-model runs: race runner with worktrees and scoreboard upload (files: packages/mcp/src/race.ts, packages/server/src/hub.ts, apps/web/app/api/races/route.ts)
- [2026-12-22T00:00:00Z] **claude** — Phase 8 plan check action: workflow template and file, /api/plan-check route and plan_checks storage, dashboard display (files: templates/agent-files/files/plan-check.yml.tmpl, .github/workflows/plan-check.yml, apps/web/app/api/plan-check/route.ts, packages/server/src/hub.ts)
- [2026-12-23T07:27:12Z] **claude-code** M10 — Fixed the workflow onplan adds to a user's repo: milestone checks now check out the repo and run npm ci when there is a package-lock.json; the tool ref fallback is main instead of the v0.1.0 tag that was never cut (DEC-86 updated). (files: templates/agent-files/files/plan-check.yml.tmpl, .github/workflows/plan-check.yml, packages/core/src/templates.ts, packages/core/test/templates.test.ts, packages/planner/test/maintain.test.ts, DECISIONS.md, docs/DEPLOY.md)
- [2026-12-23T09:00:00Z] **claude-code** M10 — Fixed the bugs found by walking the live site (docs/LIVE-BUGS.md): www sign-in, silent and bare form failures, form logging, stuck jobs, Mission control reasons; added Playwright tests on Postgres and a CI job (files: apps/web/proxy.ts, apps/web/lib/form.ts, apps/web/app, packages/server/src/jobs.ts, packages/server/src/hub.ts, packages/server/src/mission.ts, tests/browser, .github/workflows/ci.yml)
- [2026-12-23T08:24:29Z] **claude-code** M10 — Unhide errors: App installation found when a repo is set, e2e on Postgres in CI, tests for the public-address redirect (files: packages/server/src/installation.ts, packages/core/src/canonical.ts, apps/web/lib/services.ts, .github/workflows/ci.yml, scripts/e2e/run.mjs)
- [2026-12-23T08:30:17Z] **claude-code** M17 — One path through the site: idea box on the home page, New project, one plan page per project with a step bar, help page; quick start and AI-plan checkbox retired (files: apps/web/app/page.tsx, apps/web/app/new, apps/web/app/p, apps/web/app/help, apps/web/app/api/new, apps/web/lib/startplan.ts, scripts/e2e/flow.mjs, tests/browser)
- [2026-12-23T08:38:55Z] **claude-code** M17 — Plan page: one component per step, every answer pre-picked, one Confirm these box for cost, users and stack, live waiting page, plain hints (files: apps/web/app/p, apps/web/components/hint.tsx, packages/server/src/planform.ts, apps/web/app/api/projects/[id]/status)
- [2026-12-23T08:49:04Z] **claude-code** M17 — Planner reads the requirements catalog from Postgres: recommended answers in the draft, pre-picked choices, drafted product name as project name, what onplan assumed listed on the plan page (files: packages/planner/src/requirements.ts, packages/planner/src/engine.ts, packages/server/src/catalog.ts, packages/server/src/planrun.ts, apps/web/components/assumed.tsx)
- [2026-12-23T09:10:18Z] **claude-code** M17 — Repo step: onplan makes a private repo or uses an existing one, gives the App access, saves the plan (first commit when empty, else one PR) and stores ONPLAN_TOKEN; merging the plan PR now locks the plan (files: packages/server/src/newrepo.ts, packages/server/src/github.ts, packages/server/src/plansession.ts, packages/server/src/webhook.ts, apps/web/app/p, github-app-manifest.json, docs)
- [2026-12-23T09:42:30Z] **claude-code** M17 — Build view for locked projects, a Settings page, old project page and retired AI-plan paths removed (files: apps/web/app/p, apps/web/app/dashboard, apps/web/app/api/projects, packages/core/src/plan.ts, packages/core/src/generate.ts, packages/server/src/project.ts)
- [2026-12-23T09:46:05Z] **claude-code** M17 — Docs name main as the deploy branch and describe the new flow; user guide added (files: SPEC.md, BUILD_STEPS.md, README.md, docs/USING.md, docs/ONPLAN.md, docs/DESIGN.md, docs/COOLIFY.md, docs/DEPLOY.md)
