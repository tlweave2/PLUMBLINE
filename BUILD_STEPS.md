# Build steps

Spec: SPEC.md. Status: PROGRESS.md. Product decisions: BUILD.md. Rules: AGENTS.md. Work one step at a time.

These steps build onplan's next five layers (SPEC.md explains the product and what already exists). Five phases, each on its own branch, each useful even if the run stops after it. Branches stack: phase 1 starts from `claude/overnight-build` and each later phase starts from the end of the one before. Nothing here is merged by the run; Tim reviews and merges the phase PRs in order.

| Phase | Branch | Steps | What Tim gets if the run stops here |
|---|---|---|---|
| 1 Deploy-ready | `overnight/1-deploy` | 1–4 | A start check, an env check, a Coolify guide and a live smoke test to put the base live at onplan.dev |
| 2 Agent-file monitor | `overnight/2-agent-files` | 5–10 | `doctor` and the dashboard say whether a repo's agent files are ready |
| 3 Git-only changes | `overnight/3-git-only` | 11–13 | Fixes to agent files arrive as pull requests |
| 4 Mission control | `overnight/4-mission-control` | 14–16 | One screen with every repo's PRs and what is live |
| 5 Multi-model runs | `overnight/5-multi-model` | 17–18 | The same step run by Claude Code and Codex, with a scoreboard |
| Final | last phase branch | F | Everything checked again, docs and BUILD.md log updated |

Every step: write the tests first and see them fail, then make them pass. `npm test` must pass at the end of every step, with no fewer tests than before.

---

## Phase 1: Deploy-ready

## Step 1: Baseline
- **Goal:** a known-good starting point recorded in PROGRESS.md.
- **Covers:** none (baseline)
- **Files:** `PROGRESS.md` only
- **Do:** first create the phase branch: `git switch -c overnight/1-deploy` while on claude/overnight-build. Then run `npm ci`, `npm test`, `npm run build:web`, `npm run e2e`. Record the test count and how long each took. If anything fails here, fix it only if the fix is small and obvious; otherwise block this step and stop the run, since nothing else is safe to build on.
- **Check:** `npm test` → "# fail 0" in every workspace; `npm run build:web` and `npm run e2e` exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 2: Production start check
- **Goal:** proof that the exact commands Coolify's Railpack build runs produce a working server, and the server says which commit it runs.
- **Covers:** R1
- **Files:** `scripts/start-check.mjs`, `apps/web/app/api/health/route.ts`, `package.json` (add a `start-check` script), a test under `packages/server/test` if the health logic moves into the server package.
- **Do:** Coolify already builds this app with Railpack: install `npm ci`, build `npm run build:web`, start `npm run start -w apps/web`, port 3000, from branch `claude/lucid-mayer-p3san4`. Don't change those commands or add a Dockerfile (SPEC.md D-O4). Add `commit` to `/api/health`: the value of `SOURCE_COMMIT` if set (Coolify can pass the deployed commit under that name; confirm in Coolify's docs at coolify.io and note what you found), else `"unknown"`. Write `scripts/start-check.mjs`: with no `DATABASE_URL` (PGlite in a temp data folder via `PLUMBLINE_DATA_DIR`), start the built server with `PORT=3999`, poll `/api/health` for up to 60 seconds, check `ok` is true and `commit` is present, stop the server, exit 0 or 1. It must also work on Windows (spawn with `shell: true`, kill the process tree).
- **Check:** `npm run build:web && node scripts/start-check.mjs` → prints "start check: ok" and exits 0; `npm test` passes.
- **Tests:** the start check itself; a unit test for the health commit value if it fits the existing pattern.
- **Safe to repeat:** yes.
- **Needs a person:** turning on the source-commit setting in Coolify if Coolify doesn't pass it by default.

## Step 3: Environment coverage and Coolify guide
- **Goal:** Tim can finish the Coolify setup from one document, and no variable is undocumented.
- **Covers:** R2
- **Files:** `docs/COOLIFY.md` (new), `.env.example`, `docs/DEPLOY.md` (link to COOLIFY.md at the top), `packages/server/test/env.test.ts` (new).
- **Do:** write a test that scans `packages/core/src`, `packages/server/src`, `packages/mcp/src`, `apps/web/app`, `apps/web/lib` and `scripts` for `process.env.NAME` and fails if any name is missing from `.env.example` or from docs/COOLIFY.md (test-only names such as `E2E_BASE` go in an allow list inside the test). Write docs/COOLIFY.md for the setup that already exists: Coolify on Tim's Contabo VPS, a Coolify project holding the app and a Postgres 18 resource, domains https://onplan.dev and https://www.onplan.dev, Railpack with the three commands above, branch `claude/lucid-mayer-p3san4`. Sections: what is already set (`DATABASE_URL` from the Postgres resource's internal URL, `PLUMBLINE_PUBLIC_URL=https://onplan.dev`, `PLUMBLINE_MODEL`); each empty variable and where its value comes from (`PLUMBLINE_SESSION_SECRET` and `PLUMBLINE_ADMIN_TOKEN` from `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, `ANTHROPIC_API_KEY` from the Anthropic Console, the five `GITHUB_APP_*` values and `GITHUB_WEBHOOK_SECRET` from a GitHub App, `RESEND_API_KEY` and `DIGEST_FROM` optional); the GitHub App's webhook URL `https://onplan.dev/api/github`, callback URL `https://onplan.dev/api/auth/github/callback`, permissions and events; the source-commit setting; the daily digest as a Coolify scheduled task; Postgres backups; then the checks to run after deploying (`node scripts/check-live.mjs https://onplan.dev`, `node scripts/live-smoke.mjs https://onplan.dev`, `node scripts/drift-eval.mjs` with a real key in the shell). No real values anywhere.
- **Check:** `npm test` passes, including the env coverage test.
- **Tests:** env coverage test.
- **Safe to repeat:** yes.
- **Needs a person:** Tim fills the empty variables in Coolify and deploys.

## Step 4: Live smoke test
- **Goal:** one command shows Tim what works on the real deployment, end to end.
- **Covers:** R3
- **Files:** `scripts/live-smoke.mjs`, `scripts/e2e/run.mjs` (call live-smoke against the e2e server), `scripts/check-live.mjs` (print the health `commit`).
- **Do:** `node scripts/live-smoke.mjs https://onplan.dev` (the base URL is the first argument): GET `/api/health`; sign up a throwaway account (unique email under `example.com`), create a project, rotate and read its agent token, call the hosted MCP `get_plan` over HTTP, call `log_change`, read the team page, then delete the project. Print one line per check (`ok` / `FAIL` / `skipped: needs X`) and exit non-zero on any FAIL. Never print tokens. Add an e2e step that runs it against the local server with mocks.
- **Check:** `npm run build:web && npm run e2e` passes, including the live-smoke step.
- **Tests:** the e2e step.
- **Safe to repeat:** yes (it cleans up after itself).
- **Needs a person:** running it against https://onplan.dev after deploy, and `drift-eval.mjs` with a real key.

**End of phase 1:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/1-deploy`, open a PR from overnight/1-deploy into claude/overnight-build (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 2: Agent-file monitor

## Step 5: AGENTS.md as the source when CLAUDE.md imports it
- **Goal:** the sync never overwrites AGENTS.md in the setup Anthropic recommends.
- **Covers:** R4
- **Files:** `packages/core/src/agentfiles.ts`, `packages/core/test/agentfiles.test.ts`, `packages/mcp/src/cli.ts` (`init`, `sync-agents`, `doctor`), `packages/mcp/test/agents.test.ts`, then the generated `.github/copilot-instructions.md` and `.cursor/rules/plumbline.mdc`.
- **Do:** follow "Fix this first" in templates/agent-files/PLUMBLINE-INTEGRATION.md. In `chooseSource`, a CLAUDE.md whose body is an `@AGENTS.md` import plus optional Claude-only lines makes AGENTS.md the source, with no conflict. `renderAgentFiles` from AGENTS.md never writes CLAUDE.md in that case, and Copilot/Cursor copies get AGENTS.md's real text (not a bare `@AGENTS.md`). `init` writes AGENTS.md plus a one-line CLAUDE.md. `doctor` counts the Plumbline snippet as present when it is in AGENTS.md and CLAUDE.md imports it. Then run the built CLI's `sync-agents` on this repo and commit the regenerated copies. This changes D19: say so under "Needs a person" in PROGRESS.md and in the phase PR body, with how to undo it.
- **Check:** `npm test` passes; `node packages/mcp/dist/src/cli.js doctor` in the repo root reports the agent files in sync; `git diff --stat` after the sync shows no file other than the two generated copies.
- **Tests:** import case, import plus Claude-only lines, symlink-like identical content, old behavior when CLAUDE.md is a full file.
- **Safe to repeat:** yes.
- **Needs a person:** Tim's decision on D19 (already flagged as Q7).

## Step 6: agentLint, deterministic checks
- **Goal:** a pure function that says whether a repo's agent files are ready.
- **Covers:** R5
- **Files:** `packages/core/src/agentlint.ts`, `packages/core/src/index.ts` (export), `packages/core/test/agentlint.test.ts`, fixtures under `packages/core/test/fixtures/agentfiles/` (or inline objects).
- **Do:** implement every check in CHECKLIST.md groups 1 (F), 2 (A, deterministic only), 3 (C3, C4, C1 command part), 4 (S), 5 (B) and the non-git checks of 6 (P1, P2, P6, P7, P8), with the levels and ids the checklist gives. Input: a map of path → text and the file tree. Accept BUILD.md in place of BUILD_STEPS/PROGRESS where F5/F6 say so. Add `readiness(findings)` → ready when there are no `block` findings. Keep the same style as `lintPlan`.
- **Check:** `npm test` passes; every check id implemented here has at least one failing fixture and the "complete repo" fixture has zero `block` findings.
- **Tests:** per check id.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 7: Build-type detection
- **Goal:** extra checks for the kind of repo (web, API, CLI, mobile, and so on).
- **Covers:** R5
- **Files:** `packages/core/src/agentlint.ts` (or `buildtypes.ts`), tests.
- **Do:** detect build types from the tree and manifests using the rules in templates/agent-files/build-types.md, then add that type's T-checks. A repo can have more than one type (monorepo).
- **Check:** `npm test` passes; detection fixtures for at least web, API, CLI, library, mobile and monorepo; each T-check has a failing fixture.
- **Tests:** detection and T-checks.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 8: Git checks and `doctor`
- **Goal:** `plumbline-mcp doctor` gives a full readiness report for the repo on disk, including git state.
- **Covers:** R6, R7
- **Files:** `packages/mcp/src/gitchecks.ts` (G1–G4, P3, P4 through an injectable git runner), `packages/mcp/src/cli.ts` (`doctor` prints agent findings as `ok` / `FIX` lines, `--json`, exit code 1 on any `block`), `packages/mcp/test/gitchecks.test.ts`, `packages/mcp/test/doctor.test.ts`.
- **Do:** tests create temporary git repos with `git init` under the OS temp folder (no network). Run the finished `doctor` on this repo and paste its output into PROGRESS.md notes; don't fix this repo's own findings unless they're trivial and in files you may edit.
- **Check:** `npm test` passes; `node packages/mcp/dist/src/cli.js doctor --json` runs on this repo and prints valid JSON.
- **Tests:** each git check, exit codes.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 9: Hosted checks on push and PR
- **Goal:** the hosted app runs agent-file checks automatically.
- **Covers:** R8
- **Files:** `packages/core/src/generate.ts` (`RepoSnapshot` reads agent files in full), `packages/server/src/github.ts` (commits for a path, check runs for a commit), `packages/server/src/agentcheck.ts`, `packages/server/src/webhook.ts`, `packages/server/src/hub.ts` (store findings per project and commit), server tests.
- **Do:** on `push` to the default branch and on PR events that touch an agent file, read the files at that commit, run `agentLint` plus G5–G7 and P3–P5 through the GitHub API, and store the result. On a PR, add an "Agent files" section to the existing single PR comment only when there are new `block` findings (D4, D10). Extend `scripts/e2e/mocks.mjs` with whatever new GitHub endpoints you call.
- **Check:** `npm test` passes; server tests drive the webhook with mock GitHub and see stored findings and the comment section.
- **Tests:** webhook push, PR with and without agent-file changes, API failure keeps last result.
- **Safe to repeat:** yes.
- **Needs a person:** the GitHub App may need the `push` event added (write it in docs/COOLIFY.md and PROGRESS.md "Needs a person").

## Step 10: Show the findings
- **Goal:** people and agents see agent-file readiness where they already look.
- **Covers:** R8
- **Files:** `apps/web/app/dashboard/[id]/page.tsx` (Agent files block: ready / not ready, block and warn lists), `packages/mcp/src/server.ts` and the hosted MCP `get_plan` text, `packages/server/src/digest.ts` (new `block` findings), `scripts/e2e/flow.mjs` or `run.mjs` (e2e step), tests.
- **Do:** keep the dashboard block small and plain. In `get_plan`, add one line "Agent files: ready" or "Agent files: N blocking problems" plus the list, so an agent sees it before starting.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; the e2e step finds the Agent files block on the dashboard.
- **Tests:** digest and get_plan text; e2e.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 2:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/2-agent-files`, open a PR from overnight/2-agent-files into overnight/1-deploy (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 3: Git-only changes

## Step 11: One way to change a repo: branch, commit, PR
- **Goal:** every write Plumbline makes to a user's repo goes through one function that can't touch the default branch.
- **Covers:** R9
- **Files:** `packages/server/src/github.ts` (`proposeFilesPr(repo, base, files, title, body)` using the Git Data API: blobs, tree, commit, ref under `plumbline/`, then PR), existing write-back moved onto it, server tests, `scripts/e2e/mocks.mjs`.
- **Do:** the mock GitHub in tests records every write and the test fails if any write targets the base branch's ref or uses the contents API on the base branch. Multi-file changes are one commit. Replace `proposePlanPr`'s body with a call to `proposeFilesPr` and keep its tests passing.
- **Check:** `npm test` passes; a grep test (or code review note in PROGRESS) shows no other code path calls GitHub write endpoints.
- **Tests:** single file, multi-file, base branch protected (GitHub returns 422/403) → error surfaced, no retry on base.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 12: Fixes as pull requests
- **Goal:** agent-file findings can be fixed with one click (hosted) or one command (local), and the fix is reviewable.
- **Covers:** R10
- **Files:** `packages/core/src/agentfix.ts` (from findings + files → proposed file contents: add missing files from the templates with placeholders kept visible, add the `@AGENTS.md` import, regenerate copies, add `CLAUDE.local.md` to `.gitignore`), templates as string constants in core, `packages/server/src/agentcheck.ts` ("propose fix" → `proposeFilesPr`), dashboard button, `packages/mcp/src/cli.ts` (`plumbline-mcp fix`: creates a local branch named plumbline/fix-agent-files-DATE, writes and commits there, prints the push command; never pushes, never commits on the current default branch), tests.
- **Do:** a fix never fills in facts it doesn't know: missing content stays as a visible angle-bracket placeholder (as in the templates) so A13 still flags it until a person fills it.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; e2e clicks "Propose fix" and the mock GitHub receives one PR and no write to the base branch.
- **Tests:** each fixer; CLI on a temp git repo leaves the original branch untouched.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 13: Repo copy as source of truth
- **Goal:** per project, the repo's files or Plumbline's hosted copy can lead; new projects default to the repo.
- **Covers:** R11
- **Files:** `packages/server/src/hub.ts` and db (project setting `source_of_truth`: `repo` | `hosted`), `packages/server/src/webhook.ts` and PR check (D18 path), plan editor on the dashboard (in `repo` mode, saving the plan opens a PR instead of only changing the hosted copy), G5 finding says which copy is newer, tests.
- **Do:** existing projects keep `hosted` so nothing changes for them. This changes D14/D18 for new projects: say so under "Needs a person" in PROGRESS.md and in the phase PR body, with how to undo it.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** both modes for the PR check source, plan save, and G5.
- **Safe to repeat:** yes (setting has a migration that only adds a column).
- **Needs a person:** Tim's decision on D14/D18 (Q7).

**End of phase 3:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/3-git-only`, open a PR from overnight/3-git-only into overnight/2-agent-files (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 4: Mission control

## Step 14: Repo state from GitHub
- **Goal:** per linked repo: default-branch head, branches, open PRs with age, stale flag, mergeable state, CI state and drift flag.
- **Covers:** R12
- **Files:** `packages/server/src/github.ts` (list branches, list PRs with mergeable state, combined status / check runs for a ref), `packages/server/src/mission.ts` (collect, cache in the db with a fetched-at time, refresh at most every few minutes), server tests, mocks.
- **Do:** a PR is stale after 7 days without a push. Unmergeable = GitHub says `dirty` or `blocked`. On API errors, return the cached state with its age.
- **Check:** `npm test` passes.
- **Tests:** classification of PRs, caching, error fallback.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 15: What's live
- **Goal:** mission control knows which commit each deployment runs.
- **Covers:** R13
- **Files:** `packages/server/src/deploys.ts` (`DeploySource` interface; Coolify adapter over its API with a per-project base URL and API token, stored encrypted like D20's GitHub token; GitHub Deployments adapter as the fallback; optional check of a deployment's own `/api/health` commit), `apps/web/app/api/coolify/route.ts` (receives Coolify deployment notifications, verified by a per-project secret), project settings on the dashboard, server tests with a mock Coolify server added to `scripts/e2e/mocks.mjs`.
- **Do:** read Coolify's API reference (https://coolify.io/docs) for the endpoints that list applications and deployments and the field that holds the deployed commit. Write down in PROGRESS.md the exact endpoints and fields used, and anything you were unsure of. "Behind by N" compares the deployed commit with the default-branch head through GitHub's compare API.
- **Check:** `npm test` passes; tests cover Coolify and GitHub Deployments adapters, the webhook route rejects a bad secret.
- **Tests:** adapters, webhook, behind-by count.
- **Safe to repeat:** yes.
- **Needs a person:** a Coolify API token and the notification URL set in Coolify (write the steps into docs/COOLIFY.md).

## Step 16: The mission control page
- **Goal:** one screen for all of a user's projects.
- **Covers:** R12, R13
- **Files:** `apps/web/app/mission/page.tsx` (signed-in only), a link from the dashboard, e2e step.
- **Do:** one row per project: repo, default-branch head (short sha and age), open PRs (count, stale, unmergeable, failing CI, drift-flagged), what's live per environment (commit, deployed when, behind by N), agent-file readiness. Plain table, works on a phone. No auto-refresh loops; a Refresh button.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; the e2e step finds a seeded project's PR and deployment on the page.
- **Tests:** data function test, e2e.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 4:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/4-mission-control`, open a PR from overnight/4-mission-control into overnight/3-git-only (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 5: Multi-model runs

## Step 17: The race runner
- **Goal:** `plumbline-mcp race --step N` hands one step to several agents and checks each result the same way.
- **Covers:** R14
- **Files:** `packages/mcp/src/race.ts`, `packages/mcp/src/cli.ts` (`race`), `packages/mcp/test/race.test.ts`, fake agents under `packages/mcp/test/fixtures/` (small node scripts that edit a file and print usage JSON), docs in README.
- **Do:** read the step (and its Check command) from BUILD_STEPS.md, or a BUILD.md milestone. For each agent: `git worktree add` a new branch named race/STEP-AGENT-TIME from the same commit; run its command with the step text as the prompt; kill it after a timeout; run the Check command in that worktree; record pass/fail, exit codes, wall time, diff stats, and cost or tokens when the agent's output reports them. Agent commands come from `plumbline.race.json` (or flags), with defaults for Claude Code (`claude -p ... --output-format json`) and Codex (`codex exec --json ...`) taken from their current docs (docs.claude.com / code.claude.com and developers.openai.com); write the exact flags and how cost is parsed into PROGRESS.md. Print a markdown scoreboard and write `race-results.json`. Never delete worktrees with uncommitted work; print the cleanup command instead.
- **Check:** `npm test` passes; tests run two fake agents (one passes the Check, one fails, one times out) and get the right scoreboard. The run itself never calls real `claude` or `codex`.
- **Tests:** worktree setup, timeout, parsing of both output formats from recorded samples, scoreboard.
- **Safe to repeat:** yes.
- **Needs a person:** a first real race on a small step, with Claude Code and Codex signed in.

## Step 18: The scoreboard
- **Goal:** race results show on the project's page.
- **Covers:** R15
- **Files:** `apps/web/app/api/projects/[id]/races/route.ts` (or the existing `[action]` route) with agent-token auth, `packages/server/src/hub.ts` and db (races table), `apps/web/app/dashboard/[id]/page.tsx` (scoreboard: per step, per agent: pass, time, cost), `plumbline-mcp race --upload`, tests and e2e step.
- **Do:** follow D-O3 (REST, not a new MCP tool).
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; e2e uploads a recorded result and finds it on the dashboard.
- **Tests:** auth, storage, page.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 5:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/5-multi-model`, open a PR from overnight/5-multi-model into overnight/4-mission-control (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then do the Final check on this branch.

---

## Final check
- **Goal:** everything verified once more and written up, so Tim can review in the morning.
- **Covers:** R1 to R15 (verification only)
- **Files:** `README.md`, `docs`, `BUILD.md` (Agent log lines and ticks only), `PROGRESS.md`
- **Do:** on the last phase branch: run the four commands below; run `node packages/mcp/dist/src/cli.js doctor` on this repo and paste the result into PROGRESS.md; update README.md with the new commands and pages; add one Agent log line per finished phase to BUILD.md and tick M11 to M14 only where every step of that phase is done; rewrite "Run status" in PROGRESS.md, ending with a line that says only RUN COMPLETE. Commit and push the branch.
- **Check:** `npm ci && npm test && npm run build:web && npm run e2e` → all exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** reviewing and merging the phase PRs.
