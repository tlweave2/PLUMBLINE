# Build steps

Spec: SPEC.md. Decisions: DECISIONS.md. Status: PROGRESS.md. Product decisions: BUILD.md. Rules: AGENTS.md. Work one step at a time.

These steps build onplan's next five layers (SPEC.md explains the product and what already exists). Five phases, each on its own branch, each useful even if the run stops after it. Branches stack: phase 1 starts from `claude/overnight-build` and each later phase starts from the end of the one before. Nothing here is merged by the run; Tim reviews and merges the phase PRs in order.

| Phase | Branch | Steps | What Tim gets if the run stops here |
|---|---|---|---|
| 1 Deploy-ready | `overnight/1-deploy` | 1–4 | A start check, an env check, a Coolify guide and a live smoke test to put the base live at onplan.dev |
| 2 Agent-file monitor | `overnight/2-agent-files` | 5–10 | `doctor` and the dashboard say whether a repo's agent files are ready |
| 3 Git-only changes | `overnight/3-git-only` | 11–13 | Fixes to agent files arrive as pull requests |
| 4 Mission control | `overnight/4-mission-control` | 14–16 | One screen with every repo's PRs and what is live |
| 5 Multi-model runs | `overnight/5-multi-model` | 17–18 | The same step run by Claude Code and Codex, with a scoreboard |
| Final | last phase branch | F | Everything checked again, docs and BUILD.md log updated |

Every step: write the tests first and see them fail, then make them pass. `npm test` must pass at the end of every step, with no fewer tests than before. Every step lists the DECISIONS.md entries it depends on; build exactly what they say. If a step needs a choice that no decision covers, don't make it: mark the step blocked with the question. Before step 1, check DECISIONS.md: if any open question is still marked [open], write them under "Blocked" in PROGRESS.md and stop the run.

---

## Phase 1: Deploy-ready

## Step 1: Baseline
- **Goal:** a known-good starting point recorded in PROGRESS.md.
- **Covers:** none (baseline)
- **Decisions:** none
- **Files:** `PROGRESS.md` only
- **Do:** check DECISIONS.md has no open question marked [open] (stop the run if it has, as the header says). Create the phase branch with `git switch -c overnight/1-deploy` while on claude/overnight-build. Run `npm ci`, `npm test`, `npm run build:web` and `npm run e2e`, and record the test count and how long each took in "Notes from the run". If anything fails, block this step with the error and stop the run, since nothing else is safe to build on.
- **Check:** `npm test` → "# fail 0" in every workspace; `npm run build:web` and `npm run e2e` exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 2: Production start check
- **Goal:** proof that the commands Coolify's Railpack build runs produce a working server, and the server says which commit it runs.
- **Covers:** R1
- **Decisions:** DEC-13, DEC-14, SPEC D-O4
- **Files:** `apps/web/app/api/health/route.ts`, `scripts/start-check.mjs` (new), `package.json` (root script `start-check`), `.env.example` (`SOURCE_COMMIT`).
- **Do:** Coolify already builds this app with Railpack: install `npm ci`, build `npm run build:web`, start `npm run start -w apps/web`, port 3000, from branch claude/lucid-mayer-p3san4. Don't change those commands and don't add a Dockerfile. Add `commit` to `/api/health` exactly as DEC-13 says. Write `scripts/start-check.mjs` exactly as DEC-14 says. Look up in Coolify's docs (coolify.io/docs) whether Coolify passes `SOURCE_COMMIT` by default or needs a setting, and write what you found in "Notes from the run".
- **Check:** `npm run build:web && node scripts/start-check.mjs` → prints "start check: ok" and exits 0; `npm test` passes.
- **Tests:** the start check is the test for this step.
- **Safe to repeat:** yes.
- **Needs a person:** turning on the source-commit setting in Coolify if the docs say it is off by default.

## Step 3: Environment coverage and Coolify guide
- **Goal:** Tim can finish the Coolify setup from one document, and no variable is undocumented.
- **Covers:** R2
- **Decisions:** DEC-15, DEC-16
- **Files:** `packages/server/test/env.test.ts` (new), `docs/COOLIFY.md` (new), `.env.example`, `docs/DEPLOY.md` (one line at the top linking COOLIFY.md).
- **Do:** write the env coverage test exactly as DEC-15 says and see it fail on `docs/COOLIFY.md` being missing. Write `docs/COOLIFY.md` with the sections DEC-16 lists, for the setup that exists today: Coolify on Tim's Contabo VPS, one Coolify project holding the app and a Postgres 18 resource, domains https://onplan.dev and https://www.onplan.dev, Railpack with the three commands in step 2, branch claude/lucid-mayer-p3san4. Already set: `DATABASE_URL` (the Postgres resource's internal URL), `PLUMBLINE_PUBLIC_URL=https://onplan.dev`, `PLUMBLINE_MODEL`. Still empty, with where each value comes from: `PLUMBLINE_SESSION_SECRET` and `PLUMBLINE_ADMIN_TOKEN` (run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` once for each), `ANTHROPIC_API_KEY` (Anthropic Console, API keys), `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` and `GITHUB_WEBHOOK_SECRET` (the GitHub App; the webhook secret is made up the same way as the session secret), `RESEND_API_KEY` and `DIGEST_FROM` (optional, email digest only). Webhook URL `https://onplan.dev/api/github`, callback URL `https://onplan.dev/api/auth/github/callback`. Checks after deploying: `node scripts/check-live.mjs https://onplan.dev`, `node scripts/live-smoke.mjs https://onplan.dev`, and `node scripts/drift-eval.mjs` with a real key set in the shell. No real values anywhere.
- **Check:** `npm test` passes, including the env coverage test.
- **Tests:** `packages/server/test/env.test.ts`.
- **Safe to repeat:** yes.
- **Needs a person:** Tim fills the empty variables in Coolify and deploys.

## Step 4: Live smoke test
- **Goal:** one command shows Tim what works on the real deployment, end to end.
- **Covers:** R3
- **Decisions:** DEC-07, DEC-17, DEC-18
- **Files:** `scripts/live-smoke.mjs` (new), `scripts/e2e/run.mjs`, `scripts/check-live.mjs`.
- **Do:** write `scripts/live-smoke.mjs` exactly as DEC-17 says, add it to the e2e run and the commit line to check-live as DEC-18 says.
- **Check:** `npm run build:web && npm run e2e` → ends with "ALL PASSED" and includes the live-smoke lines.
- **Tests:** the e2e step.
- **Safe to repeat:** yes; each run makes a new throwaway account and deletes its project.
- **Needs a person:** running it against https://onplan.dev after deploying, and `scripts/drift-eval.mjs` with a real key.

**End of phase 1:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/1-deploy`, open a PR from overnight/1-deploy into claude/overnight-build (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 2: Agent-file monitor

## Step 5: AGENTS.md as the source when CLAUDE.md imports it
- **Goal:** the sync never overwrites AGENTS.md in the layout Anthropic recommends.
- **Covers:** R4
- **Decisions:** DEC-19, DEC-20, DEC-21, Q1
- **Files:** `packages/core/src/agentfiles.ts`, `packages/core/test/agentfiles.test.ts`, `packages/mcp/src/cli.ts` (`init`, `sync-agents`, `doctor`), `packages/mcp/test/agents.test.ts`, then the generated `.github/copilot-instructions.md` and `.cursor/rules/plumbline.mdc`.
- **Do:** first create the branch: `git switch -c overnight/2-agent-files` while on overnight/1-deploy. Implement DEC-19 to DEC-21. Then run `node packages/mcp/dist/src/cli.js sync-agents` in the repo root and commit any change to the two generated copies. This changes BUILD.md D19 for the import case: write that under "Needs a person" in PROGRESS.md and in the phase PR body, with the undo (revert this step's commit).
- **Check:** `npm test` passes; `node packages/mcp/dist/src/cli.js doctor` prints no FIX line about CLAUDE.md, AGENTS.md or the copies; `git status --porcelain` after the sync lists nothing outside the two generated copies.
- **Tests:** import case; import plus Claude-only lines; `@./AGENTS.md`; HTML comment before the import; CLAUDE.md as a full file keeps today's behavior; init in an empty folder; doctor's snippet check.
- **Safe to repeat:** yes.
- **Needs a person:** Tim's answer to Q1 before the run.

## Step 6: agentLint, deterministic checks
- **Goal:** a pure function that says whether a repo's agent files are ready.
- **Covers:** R5
- **Decisions:** DEC-11, DEC-12, DEC-22, DEC-23, DEC-24, DEC-25, DEC-26
- **Files:** `packages/core/src/agentlint.ts` (new), `packages/core/src/index.ts` (export it), `packages/core/test/agentlint.test.ts` (new) with fixtures as inline objects in the test file.
- **Do:** implement every check in `templates/agent-files/CHECKLIST.md` groups 1 (F1 to F11), 2 (A1 to A10, A12 to A14), 3 (C1 commands part, C3, C4), 4 (S1 to S8), 5 (B1 to B5) and the non-git checks of 6 (P1, P2, P6, P7, P8), with the ids and levels the checklist gives, the input and output shapes in DEC-22, and the rules in DEC-23 to DEC-26.
- **Check:** `npm test` passes; every check id built here has one fixture that triggers it and the "complete repo" fixture (this repo's own agent files, read from disk in the test) has zero block findings.
- **Tests:** one triggering fixture per check id, plus the complete-repo fixture.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 7: Build-type detection
- **Goal:** extra checks for the kind of repo.
- **Covers:** R5
- **Decisions:** DEC-23, DEC-27, DEC-28
- **Files:** `packages/core/src/buildtypes.ts` (new), `packages/core/src/agentlint.ts` (calls it), `packages/core/test/buildtypes.test.ts` (new).
- **Do:** implement detection for all 12 types and every T-check in `templates/agent-files/build-types.md`, exactly as DEC-27 and DEC-28 say.
- **Check:** `npm test` passes; one detection fixture per type; this repo's own files detect as web front end, backend API, full stack, CLI, library, AI app and monorepo; each T-check has one triggering fixture.
- **Tests:** detection and T-checks.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 8: Git checks and doctor
- **Goal:** `plumbline-mcp doctor` gives a full readiness report for the repo on disk, including git state.
- **Covers:** R6, R7
- **Decisions:** DEC-07, DEC-29, DEC-30
- **Files:** `packages/mcp/src/gitchecks.ts` (new), `packages/mcp/src/cli.ts`, `packages/mcp/test/gitchecks.test.ts` (new), `packages/mcp/test/doctor.test.ts` (new).
- **Do:** implement G1 to G4, P3 and P4 as DEC-29 says, and the doctor output and exit codes as DEC-30 says. Tests make temporary git repos with `git init` under `os.tmpdir()`, with no network. Run the finished `doctor` on this repo and paste its output into "Notes from the run". Don't edit this repo's pinned files to fix its own findings; list them in the notes.
- **Check:** `npm test` passes; `node packages/mcp/dist/src/cli.js doctor --json` in the repo root prints JSON that `node -e "JSON.parse(require('fs').readFileSync(0,'utf8'))"` accepts.
- **Tests:** each git check; exit codes 0 and 1; `--json` shape.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 9: Hosted checks on push and PR
- **Goal:** the hosted app runs agent-file checks automatically.
- **Covers:** R8
- **Decisions:** DEC-04, DEC-05, DEC-12, DEC-31, DEC-32, DEC-33
- **Files:** `packages/server/src/github.ts` (git tree at a commit, commit, commit pulls, check runs), `packages/server/src/agentcheck.ts` (new), `packages/server/src/webhook.ts`, `packages/server/src/hub.ts` (store and read results), `packages/server/src/db.ts` (`agent_checks`), `packages/server/test/agentcheck.test.ts` (new), `scripts/e2e/mocks.mjs` (the new GitHub endpoints).
- **Do:** implement DEC-31 to DEC-33. Add `Push` to the events in `github-app-manifest.json`.
- **Check:** `npm test` passes; the new tests drive `handleGithubWebhook` with mock GitHub and see a stored result for a push, a PR comment section for a PR that adds a block finding, no section for a PR that doesn't, and the last stored result kept when GitHub returns 500.
- **Tests:** as in the Check.
- **Safe to repeat:** yes.
- **Needs a person:** adding the Push event to the real GitHub App (docs/COOLIFY.md already says so).

## Step 10: Show the findings
- **Goal:** people and agents see agent-file readiness where they already look.
- **Covers:** R8
- **Decisions:** DEC-34, DEC-10
- **Files:** `apps/web/app/dashboard/[id]/page.tsx`, `packages/server/src/hub.ts` (`extras` for the hosted `get_plan`), `packages/mcp/src/server.ts` (local `get_plan`), `packages/server/src/digest.ts`, `scripts/e2e/flow.mjs`, tests in `packages/server/test` and `packages/mcp/test`.
- **Do:** implement DEC-34 exactly. Add an e2e step that links a mock repo whose agent files have a known block finding and finds the "Agent files" block and "Not ready" on the dashboard.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** `get_plan` text, digest line, e2e step.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 2:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/2-agent-files`, open a PR from overnight/2-agent-files into overnight/1-deploy (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 3: Git-only changes

## Step 11: One way to change a repo: branch, commit, PR
- **Goal:** every write onplan makes to a user's repo goes through one function that can't touch the default branch.
- **Covers:** R9
- **Decisions:** DEC-09, DEC-35, DEC-36
- **Files:** `packages/server/src/github.ts`, `packages/server/test/github-write.test.ts` (new), `scripts/e2e/mocks.mjs`.
- **Do:** first create the branch: `git switch -c overnight/3-git-only` while on overnight/2-agent-files. Implement `proposeFilesPr` and the guard as DEC-35 says, move `proposePlanPr` onto it, and build the recording mock as DEC-36 says. Add a test that reads `packages/server/src` and fails if any file other than `github.ts` contains `method: "PUT"`, `method: "PATCH"` or `method: "DELETE"` aimed at a `/repos/` path.
- **Check:** `npm test` passes, including the existing write-back tests.
- **Tests:** one file, several files, a delete, base branch protected (GitHub 422) gives an error with no retry, guard refuses the base ref, the source scan.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 12: Fixes as pull requests
- **Goal:** agent-file findings can be fixed with one click on the dashboard or one command locally, and the fix is reviewable.
- **Covers:** R10
- **Decisions:** DEC-07, DEC-09, DEC-37, DEC-38, DEC-39
- **Files:** `scripts/gen-templates.mjs` (new), `packages/core/src/templates.ts` (generated), `packages/core/src/agentfix.ts` (new), `packages/server/src/agentcheck.ts`, `apps/web/app/api/projects/[id]/[action]/route.ts` (`propose-fix`), `apps/web/app/dashboard/[id]/page.tsx`, `packages/mcp/src/cli.ts` (`fix`), tests in `packages/core/test`, `packages/server/test` and `packages/mcp/test`, `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Do:** implement DEC-37 to DEC-39. Add `propose-fix` to the action list in `docs/API.md`.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; the e2e step presses "Propose fix" and the mock GitHub receives one PR and no write to the base branch.
- **Tests:** each fixer; the templates match test; `fix` on a temp git repo leaves the original branch's head unchanged and refuses a dirty tree.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 13: Repo copy as source of truth
- **Goal:** per project, the repo's files or onplan's hosted copy lead; new projects default to the repo.
- **Covers:** R11
- **Decisions:** DEC-04, DEC-40, Q2
- **Files:** `packages/server/src/db.ts`, `packages/server/src/hub.ts` (`Team.sourceOfTruth`, `createTeam`), `packages/server/src/webhook.ts`, `apps/web/app/api/projects/[id]/[action]/route.ts` (`plan` and `source-setting`), `apps/web/app/dashboard/[id]/page.tsx`, tests, `docs/API.md`.
- **Do:** implement DEC-40. This changes D14 and D18 for new projects: write that under "Needs a person" in PROGRESS.md and in the phase PR body, with the undo (revert this step's commit; existing projects are unaffected either way).
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** both modes for the PR check source and the plan save; an existing project stays `hosted` after migration.
- **Safe to repeat:** yes; the migration only adds a column.
- **Needs a person:** Tim's answer to Q2 before the run.

**End of phase 3:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/3-git-only`, open a PR from overnight/3-git-only into overnight/2-agent-files (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 4: Mission control

## Step 14: Repo state from GitHub
- **Goal:** per linked repo: default-branch head, branches, open PRs with age, stale flag, mergeable state, CI state and drift flag.
- **Covers:** R12
- **Decisions:** DEC-04, DEC-05, DEC-41
- **Files:** `packages/server/src/github.ts` (repo, branches, open PRs, one PR, check runs), `packages/server/src/mission.ts` (new), `packages/server/src/db.ts` (`repo_state`), `packages/server/test/mission.test.ts` (new), `scripts/e2e/mocks.mjs`.
- **Do:** first create the branch: `git switch -c overnight/4-mission-control` while on overnight/3-git-only. Implement DEC-41 exactly.
- **Check:** `npm test` passes.
- **Tests:** PR classification (stale, unmergeable, each CI state, drift); cache reuse under 5 minutes and refresh after; cached data with its age when GitHub returns 500.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 15: What's live
- **Goal:** mission control knows which commit each deployment runs.
- **Covers:** R13
- **Decisions:** DEC-05, DEC-08, DEC-42, DEC-43
- **Files:** `packages/server/src/deploys.ts` (new), `packages/server/src/db.ts`, `apps/web/app/api/coolify/[token]/route.ts` (new), `apps/web/app/api/projects/[id]/[action]/route.ts` (`deploy-setting`), `apps/web/app/dashboard/[id]/page.tsx` (deploy settings form), `packages/server/test/deploys.test.ts` (new), `scripts/e2e/mocks.mjs` (mock Coolify endpoints), `docs/API.md`, `docs/COOLIFY.md` (API token and notification steps).
- **Do:** implement DEC-42 and DEC-43. Record the Coolify endpoints and field names used in "Notes from the run".
- **Check:** `npm test` passes.
- **Tests:** Coolify adapter against the mock; GitHub Deployments adapter; behind-by count; the notification route returns 404 for a wrong token and marks the state stale for the right one; the Coolify token is stored sealed.
- **Safe to repeat:** yes.
- **Needs a person:** a Coolify API token and the notification URL set in Coolify (written in docs/COOLIFY.md).

## Step 16: The mission control page
- **Goal:** one screen for all of a user's projects.
- **Covers:** R12, R13
- **Decisions:** DEC-07, DEC-10, DEC-44
- **Files:** `apps/web/app/mission/page.tsx` (new), `apps/web/app/api/mission/refresh/route.ts` (new), `apps/web/app/dashboard/page.tsx` (link), `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Do:** implement DEC-44 exactly. Add an e2e step with a seeded project, an open PR in the mock GitHub and a deployment in the mock Coolify, and find all three on the page.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** the e2e step; a server test of the function that builds the rows.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 4:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/4-mission-control`, open a PR from overnight/4-mission-control into overnight/3-git-only (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 5: Multi-model runs

## Step 17: The race runner
- **Goal:** `plumbline-mcp race --step N` hands one step to several agents and checks each result the same way.
- **Covers:** R14
- **Decisions:** DEC-09, DEC-14, DEC-45, DEC-46, DEC-47, DEC-48, Q4
- **Files:** `packages/mcp/src/race.ts` (new), `packages/mcp/src/cli.ts` (`race`), `packages/mcp/test/race.test.ts` (new), `packages/mcp/test/fixtures/fake-agent-pass.mjs`, `fake-agent-fail.mjs` and `fake-agent-hang.mjs` (new), `README.md` (a Races section).
- **Do:** first create the branch: `git switch -c overnight/5-multi-model` while on overnight/4-mission-control. Implement DEC-45 to DEC-48. Fake agents are node scripts: pass edits a file so the Check passes and prints Claude-style JSON with `total_cost_usd`; fail edits nothing; hang sleeps past the timeout. Tests set agent commands through a `plumbline.race.json` in the temp repo. The run never calls real `claude` or `codex`.
- **Check:** `npm test` passes; the race test gets passed, failed and timed out for the three fakes, three worktrees exist afterwards, and the original branch's head is unchanged.
- **Tests:** worktree setup, timeout, cost parsing from recorded Claude and Codex output samples saved as fixtures, the scoreboard table.
- **Safe to repeat:** yes.
- **Needs a person:** a first real race on a small step with Claude Code and Codex signed in.

## Step 18: The scoreboard
- **Goal:** race results show on the project's page.
- **Covers:** R15
- **Decisions:** DEC-04, DEC-06, DEC-49, SPEC D-O3
- **Files:** `apps/web/app/api/races/route.ts` (new), `packages/server/src/hub.ts` and `packages/server/src/db.ts` (`races`), `apps/web/app/dashboard/[id]/page.tsx` (Scoreboard block), `packages/mcp/src/cli.ts` (`--upload`), tests in `packages/server/test`, `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Do:** implement DEC-49 exactly.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; the e2e step uploads a recorded result with the agent token and finds it in the Scoreboard block; an upload without a token gets 401.
- **Tests:** auth, storage, the page block.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 5:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/5-multi-model`, open a PR from overnight/5-multi-model into overnight/4-mission-control (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then do the Final check on this branch.

---

## Final check
- **Goal:** everything verified once more and written up, so Tim can review in the morning.
- **Covers:** R1 to R15 (verification only)
- **Decisions:** none
- **Files:** `README.md`, `docs/API.md`, `BUILD.md` (Agent log lines and milestone ticks only), `PROGRESS.md`
- **Do:** on the last phase branch: run the four commands in the Check; run `node packages/mcp/dist/src/cli.js doctor` on this repo and paste the result into "Notes from the run"; add the new commands and pages to README.md; add one Agent log line per finished phase to BUILD.md and tick M11 to M14 only where every step of that phase is done; rewrite "Run status" in PROGRESS.md, ending with a line that says only RUN COMPLETE. Commit and push the branch.
- **Check:** `npm ci && npm test && npm run build:web && npm run e2e` → all exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** reviewing and merging the phase PRs.
