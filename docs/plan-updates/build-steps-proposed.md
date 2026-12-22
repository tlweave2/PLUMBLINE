# Build steps

Spec: SPEC.md. Decisions: DECISIONS.md. Status: PROGRESS.md. Product decisions: BUILD.md. Rules: AGENTS.md. Work one step at a time.

These steps build onplan's next layers (SPEC.md explains the product and what already exists). Per Q10 (2026-12-21), onplan is a command-line tool first: steps 14 to 22 are dropped, steps 9 and 10 are replaced by the `--check` GitHub Action and its output, and steps 2 to 4, 23 to 25 and 27 move to the Later section at the end. Branches stack: each phase starts from the one before. Nothing here is merged by the run; Tim reviews and merges the phase PRs in order.

| Phase | Branch | Steps | What Tim gets if the run stops here |
|---|---|---|---|
| 1 Baseline | `claude/overnight-build` | 1 | A known-good starting point |
| 2 Agent-file monitor | `overnight/2-agent-files` | 5–10 | `doctor`, the dashboard and the `--check` GitHub Action say whether a repo is ready and whether its plan still matches the code |
| 3 Git-only changes | `overnight/3-git-only` | 11–13 | Fixes to agent files arrive as pull requests |
| 7 Multi-model runs | `overnight/7-multi-model` | 26 | The same step run by Claude Code and Codex, checked the same way |
| Later | not built now | 2–4, 23–25, 27 | Deploy, mission control and the scoreboard, kept for later |
| Final | last phase branch | F | Everything checked again, docs and BUILD.md log updated |

Every step: write the tests first and see them fail, then make them pass. `npm test` must pass at the end of every step, with no fewer tests than before. Every step lists the DECISIONS.md entries it depends on; build exactly what they say. If a step needs a choice that no decision covers, don't make it: mark the step blocked with the question. Before step 1, check DECISIONS.md: if any open question is still marked [open], write them under "Blocked" in PROGRESS.md and stop the run.

---

## Phase 1: Baseline

## Step 1: Baseline
- **Goal:** a known-good starting point recorded in PROGRESS.md.
- **Covers:** none (baseline)
- **Decisions:** none
- **Files:** `PROGRESS.md` only
- **Interfaces:** None (baseline check only).
- **Do:** check DECISIONS.md has no open question marked [open] (stop the run if it has, as the header says). Run `npm ci`, `npm test`, `npm run build:web` and `npm run e2e`, and record the test count and how long each took in "Notes from the run". If anything fails, block this step with the error and stop the run, since nothing else is safe to build on.
- **Check:** `npm test` → "# fail 0" in every workspace; `npm run build:web` and `npm run e2e` exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Phase 2: Agent-file monitor

## Step 5: AGENTS.md as the source when CLAUDE.md imports it
- **Goal:** the sync never overwrites AGENTS.md in the layout Anthropic recommends.
- **Covers:** R4
- **Decisions:** DEC-19, DEC-20, DEC-21, Q1
- **Files:** `packages/core/src/agentfiles.ts`, `packages/core/test/agentfiles.test.ts`, `packages/mcp/src/cli.ts` (`init`, `sync-agents`, `doctor`), `packages/mcp/test/agents.test.ts`, then the generated `.github/copilot-instructions.md` and `.cursor/rules/plumbline.mdc`.
- **Interfaces:** `chooseSource(files: Partial<Record<"CLAUDE.md" | "AGENTS.md", string>>, prefer?: "CLAUDE.md" | "AGENTS.md"): SourceChoice` and `inSync(source: "CLAUDE.md" | "AGENTS.md", content: string, existing: Record<string, string | undefined>): string[]` in `packages/core/src/agentfiles.ts`; CLI commands `init`, `sync-agents`, `doctor` in `packages/mcp/src/cli.ts`.
- **Do:** first create the branch: `git switch -c overnight/2-agent-files` while on claude/overnight-build. Implement DEC-19 to DEC-21. Then run `node packages/mcp/dist/src/cli.js sync-agents` in the repo root and commit any change to the two generated copies. This changes BUILD.md D19 for the import case: write that under "Needs a person" in PROGRESS.md and in the phase PR body, with the undo (revert this step's commit).
- **Check:** `npm test` passes; `node packages/mcp/dist/src/cli.js doctor` prints no FIX line about CLAUDE.md, AGENTS.md or the copies; `git status --porcelain` after the sync lists nothing outside the two generated copies.
- **Tests:** import case; import plus Claude-only lines; `@./AGENTS.md`; HTML comment before the import; CLAUDE.md as a full file keeps today's behavior; init in an empty folder; doctor's snippet check.
- **Safe to repeat:** yes.
- **Needs a person:** Tim's answer to Q1 before the run.

## Step 6: agentLint, deterministic checks
- **Goal:** a pure function that says whether a repo's agent files are ready.
- **Covers:** R5
- **Decisions:** DEC-11, DEC-12, DEC-22, DEC-23, DEC-24, DEC-25, DEC-26
- **Files:** `packages/core/src/agentlint.ts` (new), `packages/core/src/index.ts` (export it), `packages/core/test/agentlint.test.ts` (new) with fixtures as inline objects in the test file.
- **Interfaces:** `agentLint(input: AgentLintInput, options?: AgentLintOptions): AgentFinding[]` and `readiness(findings: AgentFinding[]): { ready: boolean, block: number, warn: number }` in `packages/core/src/agentlint.ts`.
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
- **Interfaces:** `detectBuildTypes(tree: string[], manifests: Record<string, string>): string[]` in `packages/core/src/buildtypes.ts`.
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
- **Interfaces:** `GitRunner` and `runGitChecks(runner: GitRunner, cwd: string): Promise<AgentFinding[]>` in `packages/mcp/src/gitchecks.ts`; CLI `plumbline-mcp doctor [--json]` in `packages/mcp/src/cli.ts`.
- **Do:** implement G1 to G4, P3 and P4 as DEC-29 says, and the doctor output and exit codes as DEC-30 says. Tests make temporary git repos with `git init` under `os.tmpdir()`, with no network. Run the finished `doctor` on this repo and paste its output into "Notes from the run". Don't edit this repo's pinned files to fix its own findings; list them in the notes.
- **Check:** `npm test` passes; `node packages/mcp/dist/src/cli.js doctor --json` in the repo root prints JSON that `node -e "JSON.parse(require('fs').readFileSync(0,'utf8'))"` accepts.
- **Tests:** each git check; exit codes 0 and 1; `--json` shape.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 9: The `--check` GitHub Action
- **Goal:** a pull request in a repo with a locked plan runs onplan's maintain mode automatically and fails when the code and the plan disagree.
- **Covers:** R8
- **Decisions:** Q10, DEC-73, DEC-79
- **Files:** `templates/agent-files/files/plan-check.yml.tmpl`, `.github/workflows/plan-check.yml` (new), `docs/ONPLAN.md`.
- **Interfaces:** workflow template `templates/agent-files/files/plan-check.yml.tmpl` and this repo's workflow `.github/workflows/plan-check.yml`, both running `npm run plan --silent -- --check "$GITHUB_WORKSPACE"` on `pull_request`.
- **Do:** implement DEC-79. The workflow checks out the repo with `fetch-depth: 0`, checks out the onplan tool at `claude/overnight-build` into `.onplan-tool`, sets up Node 22, runs `npm ci` in the tool folder and runs `npm run plan --silent -- --check "$GITHUB_WORKSPACE"`. Copy the template into this repo as `.github/workflows/plan-check.yml` and document it in `docs/ONPLAN.md`. The action is read-only: it never edits the plan.
- **Check:** `npm test` passes; `npm run plan -- --check .` exits 0 locally; the workflow file has `pull_request` under `on:` and runs the check command.
- **Tests:** a test reads `templates/agent-files/files/plan-check.yml.tmpl` and checks the trigger, Node 22, `fetch-depth: 0` and the `--check` command.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 10: `--check` output for CI
- **Goal:** when the action fails, its log says exactly which side to change for every disagreement.
- **Covers:** R8
- **Decisions:** Q10, DEC-73, DEC-79
- **Files:** `packages/planner/src/maintain.ts`, `packages/planner/src/cli.ts`, `packages/planner/test/maintain.test.ts`, `docs/ONPLAN.md`.
- **Interfaces:** `checkRepo(repo: string, opts?: CheckOptions): { findings: DriftFinding[], summary: string }` and `formatFindings(findings: DriftFinding[]): string` in `packages/planner/src/maintain.ts`; CLI `npm run plan -- --check [repo] [--json]` in `packages/planner/src/cli.ts`.
- **Do:** implement DEC-79's output contract: one summary line, which is `The plan and the code agree.` when there are no findings and `<N> disagreement(s): <check> <count>, ...` when there are, then one line per finding with the check, the location, the text and the update label; exit 0 when there are no findings and 1 when there are; `--json` prints `{ summary, findings }` and changes nothing else. Keep `checkRepo` pure of network calls and make tests cover each check kind.
- **Check:** `npm test` passes; `npm run plan -- --check . --json` prints JSON with `summary` and `findings`.
- **Tests:** a repo that matches its plan passes; each finding kind is caught and formatted with the right update label; exit codes 0 and 1.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Phase 3: Git-only changes

## Step 11: One way to change a repo: branch, commit, PR
- **Goal:** every write onplan makes to a user's repo goes through one function that can't touch the default branch.
- **Covers:** R9
- **Decisions:** DEC-09, DEC-35, DEC-36
- **Files:** `packages/server/src/github.ts`, `packages/server/test/github-write.test.ts` (new), `scripts/e2e/mocks.mjs`.
- **Interfaces:** `proposeFilesPr(repo: RepoRef, base: string, files: Record<string, string | null>, title: string, body: string): Promise<string>` and `assertProposalRef(ref: string, base: string): void` in `packages/server/src/github.ts`.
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
- **Interfaces:** `applyFixes(input: AgentLintInput, findings: AgentFinding[]): Record<string, string>` in `packages/core/src/agentfix.ts`; CLI `plumbline-mcp fix` in `packages/mcp/src/cli.ts`; action `propose-fix` in `apps/web/app/api/projects/[id]/[action]/route.ts`.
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
- **Interfaces:** `Team.sourceOfTruth: "hosted" | "repo"` in `packages/server/src/hub.ts`; action `source-setting` in `apps/web/app/api/projects/[id]/[action]/route.ts`.
- **Do:** implement DEC-40. This changes D14 and D18 for new projects: write that under "Needs a person" in PROGRESS.md and in the phase PR body, with the undo (revert this step's commit; existing projects are unaffected in both cases).
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** both modes for the PR check source and the plan save; an existing project stays `hosted` after migration.
- **Safe to repeat:** yes; the migration only adds a column.
- **Needs a person:** Tim's answer to Q2 before the run.

**End of phase 3:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/3-git-only`, open a PR from overnight/3-git-only into claude/overnight-build (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 7: Multi-model runs

## Step 26: The race runner
- **Goal:** `plumbline-mcp race --step N` hands one step to several agents and checks each result the same way.
- **Covers:** R14
- **Decisions:** DEC-09, DEC-14, DEC-45, DEC-46, DEC-47, DEC-48, Q4
- **Files:** `packages/mcp/src/race.ts` (new), `packages/mcp/src/cli.ts` (`race`), `packages/mcp/test/race.test.ts` (new), `packages/mcp/test/fixtures/fake-agent-pass.mjs`, `fake-agent-fail.mjs` and `fake-agent-hang.mjs` (new), `README.md` (a Races section).
- **Interfaces:** `runRace(options: RaceOptions): Promise<RaceResult[]>` in `packages/mcp/src/race.ts`; CLI `plumbline-mcp race --step N [--agents claude,codex] [--timeout 30] [--check "CMD"] [--upload]` in `packages/mcp/src/cli.ts`.
- **Do:** first create the branch: `git switch -c overnight/7-multi-model` while on overnight/3-git-only. Implement DEC-45 to DEC-48. Fake agents are node scripts: pass edits a file so the Check passes and prints Claude-style JSON with `total_cost_usd`; fail edits nothing; hang sleeps past the timeout. Tests set agent commands through a `plumbline.race.json` in the temp repo. The run never calls real `claude` or `codex`.
- **Check:** `npm test` passes; the race test gets passed, failed and timed out for the three fakes, three worktrees exist afterwards, and the original branch's head is unchanged.
- **Tests:** worktree setup, timeout, cost parsing from recorded Claude and Codex output samples saved as fixtures, the scoreboard table.
- **Safe to repeat:** yes.
- **Needs a person:** a first real race on a small step with Claude Code and Codex signed in.

---

## Later

Moved here by Q10 (2026-12-21). These are not built now; they stay in the plan so the work is not lost. Their requirements are listed under "Later and dropped" in SPEC.md.

### Step 2: Production start check
- **Goal:** proof that the commands Coolify's Railpack build runs produce a working server, and the server says which commit it runs.
- **Covers:** R1 (later)
- **Decisions:** DEC-13, DEC-14, SPEC D-O4
- **Files:** `apps/web/app/api/health/route.ts`, `scripts/start-check.mjs` (new), `package.json` (root script `start-check`), `.env.example` (`SOURCE_COMMIT`).
- **Do:** the original text is in git history; build it when deploying the web app again.
- **Check:** `npm run build:web && node scripts/start-check.mjs` → prints "start check: ok" and exits 0.
- **Tests:** the start check is the test for this step.
- **Safe to repeat:** yes.
- **Needs a person:** turning on the source-commit setting in Coolify if the docs say it is off by default.

### Step 3: Environment coverage and Coolify guide
- **Goal:** Tim can finish the Coolify setup from one document, and no variable is undocumented.
- **Covers:** R2 (later)
- **Decisions:** DEC-15, DEC-16
- **Files:** `packages/server/test/env.test.ts` (new), `docs/COOLIFY.md` (new), `.env.example`, `docs/DEPLOY.md`.
- **Do:** the original text is in git history; build it when deploying the web app again.
- **Check:** `npm test` passes, including the env coverage test.
- **Tests:** `packages/server/test/env.test.ts`.
- **Safe to repeat:** yes.
- **Needs a person:** Tim fills the empty variables in Coolify and deploys.

### Step 4: Live smoke test
- **Goal:** one command shows Tim what works on the real deployment, end to end.
- **Covers:** R3 (later)
- **Decisions:** DEC-07, DEC-17, DEC-18
- **Files:** `scripts/live-smoke.mjs` (new), `scripts/e2e/run.mjs`, `scripts/check-live.mjs`.
- **Do:** the original text is in git history; build it when deploying the web app again.
- **Check:** `npm run build:web && npm run e2e` → ends with "ALL PASSED" and includes the live-smoke lines.
- **Tests:** the e2e step.
- **Safe to repeat:** yes; each run makes a new throwaway account and deletes its project.
- **Needs a person:** running it against https://onplan.dev after deploying, and `scripts/drift-eval.mjs` with a real key.

### Step 23: Repo state from GitHub
- **Goal:** per linked repo: default-branch head, branches, open PRs with age, stale flag, mergeable state, CI state and drift flag.
- **Covers:** R12 (later)
- **Decisions:** DEC-04, DEC-05, DEC-41
- **Files:** `packages/server/src/github.ts`, `packages/server/src/mission.ts` (new), `packages/server/src/db.ts` (`repo_state`), `packages/server/test/mission.test.ts` (new), `scripts/e2e/mocks.mjs`.
- **Do:** the original text is in git history; build it with the mission control page.
- **Check:** `npm test` passes.
- **Tests:** PR classification (stale, unmergeable, each CI state, drift); cache reuse under 5 minutes and refresh after; cached data with its age when GitHub returns 500.
- **Safe to repeat:** yes.
- **Needs a person:** none.

### Step 24: What's live
- **Goal:** mission control knows which commit each deployment runs.
- **Covers:** R13 (later)
- **Decisions:** DEC-05, DEC-08, DEC-42, DEC-43
- **Files:** `packages/server/src/deploys.ts` (new), `packages/server/src/db.ts`, `apps/web/app/api/coolify/[token]/route.ts` (new), `apps/web/app/api/projects/[id]/[action]/route.ts` (`deploy-setting`), `apps/web/app/dashboard/[id]/page.tsx`, `packages/server/test/deploys.test.ts` (new), `scripts/e2e/mocks.mjs`, `docs/API.md`, `docs/COOLIFY.md`.
- **Do:** the original text is in git history; build it with the mission control page.
- **Check:** `npm test` passes.
- **Tests:** Coolify adapter against the mock; GitHub Deployments adapter; behind-by count; the notification route returns 404 for a wrong token and marks the state stale for the right one; the Coolify token is stored sealed.
- **Safe to repeat:** yes.
- **Needs a person:** a Coolify API token and the notification URL set in Coolify (written in docs/COOLIFY.md).

### Step 25: The mission control page
- **Goal:** one screen for all of a user's projects.
- **Covers:** R12, R13 (later)
- **Decisions:** DEC-07, DEC-10, DEC-44
- **Files:** `apps/web/app/mission/page.tsx` (new), `apps/web/app/api/mission/refresh/route.ts` (new), `apps/web/app/dashboard/page.tsx` (link), `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Do:** the original text is in git history; build it after steps 23 and 24.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** the e2e step; a server test of the function that builds the rows.
- **Safe to repeat:** yes.
- **Needs a person:** none.

### Step 27: The scoreboard
- **Goal:** race results show on the project's page.
- **Covers:** R15 (later)
- **Decisions:** DEC-04, DEC-06, DEC-49, SPEC D-O3
- **Files:** `apps/web/app/api/races/route.ts` (new), `packages/server/src/hub.ts`, `packages/server/src/db.ts` (`races`), `apps/web/app/dashboard/[id]/page.tsx`, `packages/mcp/src/cli.ts` (`--upload`), tests in `packages/server/test`, `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Do:** the original text is in git history; build it when the hosted pages are extended again.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** auth, storage, the page block.
- **Safe to repeat:** yes.
- **Needs a person:** none.

### Dropped by Q10: steps 14 to 22
Steps 14 (Intake), 15 (Draft), 16 (Find open choices and decide), 17 (Check the plan), 18 (Lock), 19 (New choices during the build), 20 (Two models outline the build), 21 (Acceptance criteria per step) and 22 (Learning from earlier builds) are dropped from this build. `npm run plan` covers them as a command-line tool (DEC-73 to DEC-79). Their full text stays in git history.

---

## Final check
- **Goal:** everything verified once more and written up, so Tim can review in the morning.
- **Covers:** R4 to R11, R14 (verification only)
- **Decisions:** none
- **Files:** `README.md`, `docs/API.md`, `BUILD.md` (Agent log lines and milestone ticks only), `PROGRESS.md`
- **Interfaces:** None (verification only).
- **Do:** on the last phase branch: run the four commands in the Check; run `node packages/mcp/dist/src/cli.js doctor` on this repo and paste the result into "Notes from the run"; add the new commands and pages to README.md; add one Agent log line per finished phase to BUILD.md and tick the milestones for the finished phases only; rewrite "Run status" in PROGRESS.md, ending with a line that says only RUN COMPLETE. Commit and push the branch.
- **Check:** `npm ci && npm test && npm run build:web && npm run e2e` → all exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** reviewing and merging the phase PRs.
