# Build steps

Spec: SPEC.md. Decisions: DECISIONS.md. Status: PROGRESS.md. Product decisions: BUILD.md. Rules: AGENTS.md. Work one step at a time.

These steps build onplan's next layers (SPEC.md explains the product and what already exists). Nine phases, each on its own branch, each useful even if the run stops after it. Branches stack: phase 1 starts from `claude/overnight-build` and each later phase starts from the end of the one before. Nothing here is merged by the run; Tim reviews and merges the phase PRs in order.

| Phase | Branch | Steps | What Tim gets if the run stops here |
|---|---|---|---|
| 1 Deploy-ready | `overnight/1-deploy` | 1–4 | A start check, an env check, a Coolify guide and a live smoke test to put the base live at onplan.dev |
| 2 Agent-file monitor | `overnight/2-agent-files` | 5–10 | `doctor` and the dashboard say whether a repo's agent files are ready |
| 3 Git-only changes | `overnight/3-git-only` | 11–13 | Fixes to agent files arrive as pull requests |
| 4 Planning workflow | `overnight/4-planning` | 14–19 | onplan walks a person from an idea to a locked plan: intake, AI draft, open choices, the person decides, check, lock |
| 5 Plan upgrades | `overnight/5-plan-upgrades` | 20–22 | Two-model comparison, acceptance criteria per step, learning from earlier builds |
| 6 Mission control | `overnight/6-mission-control` | 23–25 | One screen with every repo's PRs and what is live |
| 7 Multi-model runs | `overnight/7-multi-model` | 26–27 | The same step run by Claude Code and Codex, with a scoreboard |
| 8 Plan check action | `overnight/8-plan-check` | 28 | A GitHub Action runs `--check` on every pull request and reports drift to the site |
| 9 Design section | `design-section` | 29–36 | A Design section with numbered items, approval before milestones, check-based milestones and PR drift on design |
| 10 Rename | `onplan-rename` | 37 | The product, packages, CLI, docs, agent files and env vars are named onplan |
| 11 Model calls and jobs | `fix/model-calls-and-jobs` | 38 | Model calls stream with real max_tokens, a monthly AI budget and background jobs with progress |
| Final | last phase branch | F | Everything checked again, docs and BUILD.md log updated |

Every step: write the tests first and see them fail, then make them pass. `npm test` must pass at the end of every step, with no fewer tests than before. Every step lists the DECISIONS.md entries it depends on; build exactly what they say. If a step needs a choice that no decision covers, don't make it: mark the step blocked with the question. Before step 1, check DECISIONS.md: if any open question is still marked [open], write them under "Blocked" in PROGRESS.md and stop the run.

---

## Phase 1: Deploy-ready

## Step 1: Baseline
- **Goal:** a known-good starting point recorded in PROGRESS.md.
- **Covers:** none (baseline)
- **Decisions:** none
- **Files:** `PROGRESS.md` only
- **Interfaces:** None (baseline check only).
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
- **Interfaces:** `GET /api/health` response gains `commit: string | null` in `apps/web/app/api/health/route.ts`; `scripts/start-check.mjs` is a CLI script.
- **Do:** Coolify already builds this app with Railpack: install `npm ci`, build `npm run build:web`, start `npm run start -w apps/web`, port 3000, from branch main. Don't change those commands and don't add a Dockerfile. Add `commit` to `/api/health` exactly as DEC-13 says. Write `scripts/start-check.mjs` exactly as DEC-14 says. Look up in Coolify's docs (coolify.io/docs) whether Coolify passes `SOURCE_COMMIT` by default or needs a setting, and write what you found in "Notes from the run".
- **Check:** `npm run build:web && node scripts/start-check.mjs` → prints "start check: ok" and exits 0; `npm test` passes.
- **Tests:** the start check is the test for this step.
- **Safe to repeat:** yes.
- **Needs a person:** turning on the source-commit setting in Coolify if the docs say it is off by default.

## Step 3: Environment coverage and Coolify guide
- **Goal:** Tim can finish the Coolify setup from one document, and no variable is undocumented.
- **Covers:** R2
- **Decisions:** DEC-15, DEC-16
- **Files:** `packages/server/test/env.test.ts` (new), `docs/COOLIFY.md` (new), `.env.example`, `docs/DEPLOY.md` (one line at the top linking COOLIFY.md).
- **Interfaces:** `packages/server/test/env.test.ts` env coverage test; `docs/COOLIFY.md` documents every variable.
- **Do:** write the env coverage test exactly as DEC-15 says and see it fail on `docs/COOLIFY.md` being missing. Write `docs/COOLIFY.md` with the sections DEC-16 lists, for the setup that exists today: Coolify on Tim's Contabo VPS, one Coolify project holding the app and a Postgres 18 resource, domains https://onplan.dev and https://www.onplan.dev, Railpack with the three commands in step 2, branch main. Already set: `DATABASE_URL` (the Postgres resource's internal URL), `ONPLAN_PUBLIC_URL=https://onplan.dev`, `ONPLAN_MODEL`. Still empty, with where each value comes from: `ONPLAN_SESSION_SECRET` and `ONPLAN_ADMIN_TOKEN` (run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` once for each), `ANTHROPIC_API_KEY` (Anthropic Console, API keys), `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` and `GITHUB_WEBHOOK_SECRET` (the GitHub App; the webhook secret is made up the same way as the session secret), `RESEND_API_KEY` and `DIGEST_FROM` (only for the email digest). Webhook URL `https://onplan.dev/api/github`, callback URL `https://onplan.dev/api/auth/github/callback`. Checks after deploying: `node scripts/check-live.mjs https://onplan.dev`, `node scripts/live-smoke.mjs https://onplan.dev`, and `node scripts/drift-eval.mjs` with a real key set in the shell. No real values anywhere.
- **Check:** `npm test` passes, including the env coverage test.
- **Tests:** `packages/server/test/env.test.ts`.
- **Safe to repeat:** yes.
- **Needs a person:** Tim fills the empty variables in Coolify and deploys.

## Step 4: Live smoke test
- **Goal:** one command shows Tim what works on the real deployment, end to end.
- **Covers:** R3
- **Decisions:** DEC-07, DEC-17, DEC-18
- **Files:** `scripts/live-smoke.mjs` (new), `scripts/e2e/run.mjs`, `scripts/check-live.mjs`.
- **Interfaces:** `scripts/live-smoke.mjs` is a CLI script; `scripts/e2e/run.mjs` calls it as its last step.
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
- **Files:** `packages/core/src/agentfiles.ts`, `packages/core/test/agentfiles.test.ts`, `packages/mcp/src/cli.ts` (`init`, `sync-agents`, `doctor`), `packages/mcp/test/agents.test.ts`, then the generated `.github/copilot-instructions.md` and `.cursor/rules/onplan.mdc`.
- **Interfaces:** `chooseSource(files: Partial<Record<"CLAUDE.md" | "AGENTS.md", string>>, prefer?: "CLAUDE.md" | "AGENTS.md"): SourceChoice` and `inSync(source: "CLAUDE.md" | "AGENTS.md", content: string, existing: Record<string, string | undefined>): string[]` in `packages/core/src/agentfiles.ts`; CLI commands `init`, `sync-agents`, `doctor` in `packages/mcp/src/cli.ts`.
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
- **Goal:** `onplan-mcp doctor` gives a full readiness report for the repo on disk, including git state.
- **Covers:** R6, R7
- **Decisions:** DEC-07, DEC-29, DEC-30
- **Files:** `packages/mcp/src/gitchecks.ts` (new), `packages/mcp/src/cli.ts`, `packages/mcp/test/gitchecks.test.ts` (new), `packages/mcp/test/doctor.test.ts` (new).
- **Interfaces:** `GitRunner` and `runGitChecks(runner: GitRunner, cwd: string): Promise<AgentFinding[]>` in `packages/mcp/src/gitchecks.ts`; CLI `onplan-mcp doctor [--json]` in `packages/mcp/src/cli.ts`.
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
- **Interfaces:** `handleGithubWebhook` in `packages/server/src/webhook.ts`; `storeAgentCheck(teamId: string, result: AgentCheckResult): Promise<void>` in `packages/server/src/hub.ts`; table `agent_checks` in `packages/server/src/db.ts`.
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
- **Interfaces:** `AgentFilesSummary` `{ ready: boolean, block: number, warn: number }` in `packages/server/src/hub.ts`; dashboard block in `apps/web/app/dashboard/[id]/page.tsx`; `get_plan` text line `Agent files: ready` or `Agent files: N blocking problems`.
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
- **Interfaces:** `applyFixes(input: AgentLintInput, findings: AgentFinding[]): Record<string, string>` in `packages/core/src/agentfix.ts`; CLI `onplan-mcp fix` in `packages/mcp/src/cli.ts`; action `propose-fix` in `apps/web/app/api/projects/[id]/[action]/route.ts`.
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
- **Interfaces:** `sourceOfTruth: "hosted" | "repo"` on the team record in `packages/server/src/hub.ts`; action `source-setting` in `apps/web/app/api/projects/[id]/[action]/route.ts`.
- **Do:** implement DEC-40. This changes D14 and D18 for new projects: write that under "Needs a person" in PROGRESS.md and in the phase PR body, with the undo (revert this step's commit; existing projects are unaffected in both cases).
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** both modes for the PR check source and the plan save; an existing project stays `hosted` after migration.
- **Safe to repeat:** yes; the migration only adds a column.
- **Needs a person:** Tim's answer to Q2 before the run.

**End of phase 3:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/3-git-only`, open a PR from overnight/3-git-only into overnight/2-agent-files (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 4: Planning workflow

> Waits on Q10: `npm run plan` (DEC-73) already does this workflow as a command-line tool. Tim decides whether these web steps are dropped.

The spec for this phase is docs/PLANNING-WORKFLOW.md: the steps, the prompts, the inputs and the output JSON shapes. Build them exactly as written there and in the decisions each step lists.

## Step 14: Intake
- **Goal:** a person can start a plan for a project by answering the fixed questions for its build types, with defaults filled in, in dependency order.
- **Covers:** R16
- **Decisions:** DEC-27, DEC-38, DEC-55, DEC-56, DEC-57, DEC-62, Q8
- **Files:** `packages/core/src/intake.ts` (new), `scripts/gen-templates.mjs` (also copies `templates/agent-files/intake.json`), `packages/core/src/templates.ts` (regenerated), `packages/server/src/db.ts` (`plan_sessions`), `packages/server/src/plansession.ts` (new: load, save, state changes), `apps/web/app/dashboard/[id]/plan/page.tsx` (new, Intake section), `apps/web/app/api/projects/[id]/plan-step/route.ts` (new, step `intake`), `apps/web/app/dashboard/[id]/page.tsx` (link), tests in `packages/core/test` and `packages/server/test`, `docs/API.md`.
- **Interfaces:** `intakeQuestions(tree: string[], manifests: Record<string, string>, description: string): IntakeQuestion[]` in `packages/core/src/intake.ts`; `POST /api/projects/[id]/plan-step` with `step=intake`.
- **Do:** first create the branch: `git switch -c overnight/4-planning` while on overnight/3-git-only. Implement DEC-55 to DEC-57 and DEC-62.
- **Check:** `npm test` and `npm run build:web` pass; tests show a Next.js repo gets the common, web, api, full-stack and deploy questions in group order with defaults filled, and saved answers record `source: "default"` for untouched defaults; a description "a command-line tool" with no repo suggests the CLI type, and its question list has no `missing_keys` or `secrets` question and shows the CLI wording of `hosting`.
- **Tests:** detection to question list for three repo shapes and one description with no repo; `only_for` and `type_overrides`; ordering; saving answers.
- **Safe to repeat:** yes; the migration only adds a table.
- **Needs a person:** Tim's answer to Q8 before the run.

## Step 15: Draft
- **Goal:** one button turns the intake answers into SPEC.md and BUILD_STEPS.md.
- **Covers:** R17
- **Decisions:** DEC-07, DEC-58, DEC-59, DEC-60, DEC-72, Q6
- **Files:** `packages/core/src/planflow.ts` (new: the workflow's AI calls and their validators), `packages/server/src/plansession.ts`, the plan page (Draft section), the `plan-step` route (step `draft`), `scripts/e2e/mocks.mjs` (tag routing), `.env.example` and `docs/COOLIFY.md` (`ONPLAN_PLAN_MODEL`), tests.
- **Interfaces:** `draftPlan(input: DraftInput, llm: Llm): Promise<DraftResult>` in `packages/core/src/planflow.ts`; `POST /api/projects/[id]/plan-step` with `step=draft`.
- **Do:** implement the Draft call from docs/PLANNING-WORKFLOW.md step 2 and the Import call from step 0 (DEC-72) with DEC-58, the mock routing in DEC-59 and the model setting in DEC-60. Draft and import return AGENTS.md too; code writes CLAUDE.md (`@AGENTS.md`) and PROGRESS.md (rows from the steps).
- **Check:** `npm test` passes; tests with a fake `Llm` cover a valid draft, a draft that fails lint and is retried once, a second failure that changes nothing, and an import whose step count doesn't match the source and is rejected.
- **Tests:** as in the Check.
- **Safe to repeat:** yes.
- **Needs a person:** Tim's answer to Q6 before the run.

## Step 16: Find open choices and decide
- **Goal:** onplan lists every open choice with evidence or options, and the person settles them on one screen; code writes DECISIONS.md.
- **Covers:** R18, R19
- **Decisions:** DEC-58, DEC-61, DEC-63, DEC-64
- **Files:** `packages/core/src/planflow.ts` (word scan, Choices call, DECISIONS.md renderer, Decisions-line rewriter), `packages/server/src/plansession.ts`, the plan page (Choices section), the `plan-step` route (steps `choices` and `decide`), tests.
- **Interfaces:** `findChoices(input: ChoicesInput, llm: Llm): Promise<ChoiceCandidate[]>`, `renderDecisions(choices: ChoiceCandidate[], answers: ChoiceAnswer[]): string` and `rewriteDecisionsLines(buildStepsMd: string, choices: ChoiceCandidate[]): string` in `packages/core/src/planflow.ts`.
- **Do:** implement workflow step 3 (word scan, structure checks, Choices call) and step 4 (decision screen, DECISIONS.md renderer, Revise call) from docs/PLANNING-WORKFLOW.md with DEC-61, DEC-63 and DEC-64. The repo excerpt bundle for a linked repo is: the tree, the manifest files (as `getRepoSnapshot` returns them), and every `process.env` name found in the tree's source files (read with `getFile` from at most 40 source files in tree order, skipping tests, `dist` and `node_modules`).
- **Check:** `npm test` passes; tests show every scan and structure hit lands in a choice, a person choice can't be saved with nothing picked, "Accept all of these" accepts only non-person choices, DECISIONS.md renders in this repo's format, Decisions lines are rewritten, and a Revise answer that changes a requirement id is rejected.
- **Tests:** as in the Check, plus a validator test that rejects `answered_by_repo` evidence naming a file not in the tree.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 17: Check the plan
- **Goal:** a plan can't move on until lint finds no blocking problem and a stranger read finds no gap.
- **Covers:** R20
- **Decisions:** DEC-58, DEC-65, DEC-61
- **Files:** `packages/core/src/agentlint.ts` (add B6, B7, B8 and F12 from the checklist), `packages/core/src/planflow.ts` (Stranger call), `packages/server/src/plansession.ts`, the plan page (Check section), the `plan-step` route (step `check`), tests.
- **Interfaces:** `strangerRead(input: StrangerInput, llm: Llm): Promise<StrangerResult>` in `packages/core/src/planflow.ts`; checklist rules B6, B7, B8 and F12 in `packages/core/src/agentlint.ts`.
- **Do:** add checklist rules F12 and B6 to B8 to agentLint (B6 uses DEC-61's phrases), add the checklist's "New repos" rule to F8, A9 and A10 as DEC-65 says, and implement workflow step 5 with DEC-65.
- **Check:** `npm test` passes; this repo's own plan files pass B6 to B8 and F12 in the complete-repo fixture; a plan with a gap returns to `deciding` with the gap saved; a plan for an empty repo whose AGENTS.md names `src/cli.ts` and `npm test` passes A9 and A10 when step 1's Files line creates `src/cli.ts` and `package.json`.
- **Tests:** each new rule; the New repos rule; the gap loop.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 18: Lock
- **Goal:** a checked plan goes into the repo as one pull request, and agents are told not to start before that.
- **Covers:** R21
- **Decisions:** DEC-35, DEC-66
- **Files:** `packages/server/src/plansession.ts`, `packages/server/src/db.ts` (`plan_locks`), the plan page (Lock section), the `plan-step` route (step `lock`), `packages/server/src/hub.ts` (`extras`), `packages/mcp/src/server.ts`, tests, `scripts/e2e/flow.mjs`.
- **Interfaces:** `lockPlan(projectId: string, files: Record<string, string>): Promise<{ prUrl: string }>` in `packages/server/src/plansession.ts`; table `plan_locks` in `packages/server/src/db.ts`; `POST /api/projects/[id]/plan-step` with `step=lock`.
- **Do:** implement DEC-66. Add an e2e step that runs a whole plan session against the mocks (intake, draft, choices, the person's answers, check, lock) and sees one PR with the seven files in the mock GitHub and no write to the base branch.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** lock refused before `checked`; lock without write access shows the docs; `get_plan` lines for locked and unlocked.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 19: New choices during the build
- **Goal:** when an agent hits a choice the plan doesn't cover, it stops and the choice comes back to the person.
- **Covers:** R22
- **Decisions:** DEC-67
- **Files:** `packages/server/src/hub.ts` (`raiseQuestion`), `packages/server/src/webhook.ts` (decision-citing drift flags), `packages/server/src/plansession.ts`, tests.
- **Interfaces:** `raiseQuestion(teamId: string, question: string): Promise<{ id: number }>` in `packages/server/src/hub.ts`; decision-citing drift flags in `packages/server/src/webhook.ts`.
- **Do:** implement DEC-67.
- **Check:** `npm test` passes; a test calls `raise_question` over the hosted MCP on a locked project and sees the choice, the state change and the reply text; deciding and locking again opens "Plan: update 1".
- **Tests:** as in the Check, plus the drift-flag path.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 4:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/4-planning`, open a PR from overnight/4-planning into overnight/3-git-only (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 5: Plan upgrades

> Waits on Q10: the tool already has outline rounds by several models, confirmed examples as acceptance tests, and the catalog's learning step (DEC-73).

## Step 20: Two models outline the build
- **Goal:** differences between two models' readings of the plan become open choices.
- **Covers:** R23
- **Decisions:** DEC-58, DEC-60, DEC-68, Q7
- **Files:** `packages/core/src/planflow.ts` (Outline and Outline-diff calls, file-set comparison), `packages/server/src/plansession.ts`, the plan page (an Outline button in the Choices section), the `plan-step` route (step `outline`), `.env.example` and `docs/COOLIFY.md` (the three second-model variables), tests.
- **Interfaces:** `outlineBuild(input: OutlineInput, llm: Llm): Promise<OutlineResult>` and `diffOutlines(a: OutlineResult, b: OutlineResult): OutlineDifference[]` in `packages/core/src/planflow.ts`.
- **Do:** first create the branch: `git switch -c overnight/5-plan-upgrades` while on overnight/4-planning. Implement upgrade A from docs/PLANNING-WORKFLOW.md with DEC-68. Look up DeepSeek's Anthropic-format endpoint at api-docs.deepseek.com and write it in docs/COOLIFY.md as the example value for `ONPLAN_SECOND_BASE_URL`, and record it in "Notes from the run".
- **Check:** `npm test` passes; with two fake `Llm`s that disagree on one step's files and one assumption, two choice candidates appear tagged `outline`.
- **Tests:** as in the Check, plus the "Needs ONPLAN_SECOND_MODEL" path.
- **Safe to repeat:** yes.
- **Needs a person:** Tim's answer to Q7 before the run, and the second model's key in Coolify later.

## Step 21: Acceptance criteria per step
- **Goal:** each step's meaning is pinned by checkable criteria, schema and API shapes before any code.
- **Covers:** R24
- **Decisions:** DEC-58, DEC-69, Q9
- **Files:** `packages/core/src/planflow.ts` (Acceptance call and ACCEPTANCE.md renderer, test stub writer), `packages/server/src/plansession.ts` (acceptance docs included in lock), the plan page, the `plan-step` route (step `acceptance`), tests.
- **Interfaces:** `writeAcceptance(input: AcceptanceInput, llm: Llm): Promise<AcceptanceResult>` and `writeTestStubs(acceptance: AcceptanceResult, repoShape: RepoShape): Record<string, string>` in `packages/core/src/planflow.ts`.
- **Do:** implement upgrade B from docs/PLANNING-WORKFLOW.md with DEC-69.
- **Check:** `npm test` passes; tests show ACCEPTANCE.md sections, stub files only for the repo shapes DEC-69 names, and `open_choices` landing as candidates.
- **Tests:** as in the Check.
- **Safe to repeat:** yes.
- **Needs a person:** Tim's answer to Q9 before the run.

## Step 22: Learning from earlier builds
- **Goal:** choices that came up mid-build are asked up front in the same person's next plan.
- **Covers:** R25
- **Decisions:** DEC-04, DEC-71
- **Files:** `packages/server/src/db.ts` (`lessons`), `packages/server/src/plansession.ts`, `packages/core/src/intake.ts` (extra questions), tests.
- **Interfaces:** `lessonsForUser(userId: string, buildTypes: string[]): Promise<Lesson[]>` in `packages/server/src/plansession.ts`; table `lessons` in `packages/server/src/db.ts`.
- **Do:** implement DEC-71.
- **Check:** `npm test` passes; a lesson from one project appears in the same owner's next intake with a shared build type, and never in another user's.
- **Tests:** as in the Check, plus the limit of 10.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 5:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/5-plan-upgrades`, open a PR from overnight/5-plan-upgrades into overnight/4-planning (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 6: Mission control

## Step 23: Repo state from GitHub
- **Goal:** per linked repo: default-branch head, branches, open PRs with age, stale flag, mergeable state, CI state and drift flag.
- **Covers:** R12
- **Decisions:** DEC-04, DEC-05, DEC-41
- **Files:** `packages/server/src/github.ts` (repo, branches, open PRs, one PR, check runs), `packages/server/src/mission.ts` (new), `packages/server/src/db.ts` (`repo_state`), `packages/server/test/mission.test.ts` (new), `scripts/e2e/mocks.mjs`.
- **Interfaces:** `getRepoState(teamId: string, repo: RepoRef): Promise<RepoState>` in `packages/server/src/mission.ts`; table `repo_state` in `packages/server/src/db.ts`.
- **Do:** first create the branch: `git switch -c overnight/6-mission-control` while on overnight/5-plan-upgrades. Implement DEC-41 exactly.
- **Check:** `npm test` passes.
- **Tests:** PR classification (stale, unmergeable, each CI state, drift); cache reuse under 5 minutes and refresh after; cached data with its age when GitHub returns 500.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 24: What's live
- **Goal:** mission control knows which commit each deployment runs.
- **Covers:** R13
- **Decisions:** DEC-05, DEC-08, DEC-42, DEC-43
- **Files:** `packages/server/src/deploys.ts` (new), `packages/server/src/db.ts`, `apps/web/app/api/coolify/[token]/route.ts` (new), `apps/web/app/api/projects/[id]/[action]/route.ts` (`deploy-setting`), `apps/web/app/dashboard/[id]/page.tsx` (deploy settings form), `packages/server/test/deploys.test.ts` (new), `scripts/e2e/mocks.mjs` (mock Coolify endpoints), `docs/API.md`, `docs/COOLIFY.md` (API token and notification steps).
- **Interfaces:** `readCoolifyDeployment(app: CoolifyConfig): Promise<DeploymentInfo>` and `readGithubDeployments(repo: RepoRef): Promise<DeploymentInfo[]>` in `packages/server/src/deploys.ts`; `POST /api/coolify/[token]`.
- **Do:** implement DEC-42 and DEC-43. Record the Coolify endpoints and field names used in "Notes from the run".
- **Check:** `npm test` passes.
- **Tests:** Coolify adapter against the mock; GitHub Deployments adapter; behind-by count; the notification route returns 404 for a wrong token and marks the state stale for the right one; the Coolify token is stored sealed.
- **Safe to repeat:** yes.
- **Needs a person:** a Coolify API token and the notification URL set in Coolify (written in docs/COOLIFY.md).

## Step 25: The mission control page
- **Goal:** one screen for all of a user's projects.
- **Covers:** R12, R13
- **Decisions:** DEC-07, DEC-10, DEC-44
- **Files:** `apps/web/app/mission/page.tsx` (new), `apps/web/app/api/mission/refresh/route.ts` (new), `apps/web/app/dashboard/page.tsx` (link), `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Interfaces:** `buildMissionRows(userId: string): Promise<MissionRow[]>` in `packages/server/src/mission.ts`; page `apps/web/app/mission/page.tsx`; `POST /api/mission/refresh`.
- **Do:** implement DEC-44 exactly. Add an e2e step with a seeded project, an open PR in the mock GitHub and a deployment in the mock Coolify, and find all three on the page.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** the e2e step; a server test of the function that builds the rows.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 6:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/6-mission-control`, open a PR from overnight/6-mission-control into overnight/5-plan-upgrades (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 7: Multi-model runs

## Step 26: The race runner
- **Goal:** `onplan-mcp race --step N` hands one step to several agents and checks each result the same way.
- **Covers:** R14
- **Decisions:** DEC-09, DEC-14, DEC-45, DEC-46, DEC-47, DEC-48, Q4
- **Files:** `packages/mcp/src/race.ts` (new), `packages/mcp/src/cli.ts` (`race`), `packages/mcp/test/race.test.ts` (new), `packages/mcp/test/fixtures/fake-agent-pass.mjs`, `fake-agent-fail.mjs` and `fake-agent-hang.mjs` (new), `README.md` (a Races section).
- **Interfaces:** `runRace(options: RaceOptions): Promise<RaceResult[]>` in `packages/mcp/src/race.ts`; CLI `onplan-mcp race --step N [--agents claude,codex] [--timeout 30] [--check "CMD"] [--upload]` in `packages/mcp/src/cli.ts`.
- **Do:** first create the branch: `git switch -c overnight/7-multi-model` while on overnight/6-mission-control. Implement DEC-45 to DEC-48. Fake agents are node scripts: pass edits a file so the Check passes and prints Claude-style JSON with `total_cost_usd`; fail edits nothing; hang sleeps past the timeout. Tests set agent commands through a `onplan.race.json` in the temp repo. The run never calls real `claude` or `codex`.
- **Check:** `npm test` passes; the race test gets passed, failed and timed out for the three fakes, three worktrees exist afterwards, and the original branch's head is unchanged.
- **Tests:** worktree setup, timeout, cost parsing from recorded Claude and Codex output samples saved as fixtures, the scoreboard table.
- **Safe to repeat:** yes.
- **Needs a person:** a first real race on a small step with Claude Code and Codex signed in.

## Step 27: The scoreboard
- **Goal:** race results show on the project's page.
- **Covers:** R15
- **Decisions:** DEC-04, DEC-06, DEC-49, SPEC D-O3
- **Files:** `apps/web/app/api/races/route.ts` (new), `packages/server/src/hub.ts` and `packages/server/src/db.ts` (`races`), `apps/web/app/dashboard/[id]/page.tsx` (Scoreboard block), `packages/mcp/src/cli.ts` (`--upload`), tests in `packages/server/test`, `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Interfaces:** `POST /api/races` accepting `{ results: RaceResult[] }` with an agent token; table `races` in `packages/server/src/db.ts`; Scoreboard block in `apps/web/app/dashboard/[id]/page.tsx`.
- **Do:** implement DEC-49 exactly.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass; the e2e step uploads a recorded result with the agent token and finds it in the Scoreboard block; an upload without a token gets 401.
- **Tests:** auth, storage, the page block.
- **Safe to repeat:** yes.
- **Needs a person:** none.

**End of phase 7:** run `npm test && npm run build:web && npm run e2e`, push with `git push -u origin overnight/7-multi-model`, open a PR from overnight/7-multi-model into overnight/6-mission-control (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then start the next phase from this branch.

---

## Phase 8: Plan check action

## Step 28: The `--check` GitHub Action and drift report
- **Goal:** a pull request in a repo with a locked plan runs onplan's maintain mode automatically, fails when the code and the plan disagree, and reports the drift back to the site.
- **Covers:** R26
- **Decisions:** DEC-73, DEC-74, DEC-79, DEC-82
- **Files:** `templates/agent-files/files/plan-check.yml.tmpl`, `.github/workflows/plan-check.yml` (new), `apps/web/app/api/plan-check/route.ts` (new), `packages/server/src/hub.ts` (store the result), `packages/planner/src/maintain.ts`, `packages/planner/test/maintain.test.ts`, `docs/ONPLAN.md`, `docs/API.md`.
- **Interfaces:** workflow template `templates/agent-files/files/plan-check.yml.tmpl`; `checkRepo(repo: string, opts?: CheckOptions): { findings: DriftFinding[], summary: string }` and `formatFindings(findings: DriftFinding[]): string` in `packages/planner/src/maintain.ts`; `POST /api/plan-check` accepting `{ repo: string, commit: string, summary: string, findings: DriftFinding[] }` with `Authorization: Bearer <agent token>` and returning `{ stored: true }`.
- **Do:** first create the branch: `git switch -c overnight/8-plan-check` while on overnight/7-multi-model. Implement DEC-79 and DEC-82. The workflow checks out the repo with `fetch-depth: 0`, checks out the onplan tool at `claude/overnight-build` into `.onplan-tool`, sets up Node 22, runs `npm ci` in the tool folder, runs `npm run plan --silent -- --check "$GITHUB_WORKSPACE" --json`, and posts the JSON result to `POST /api/plan-check` with the project's agent token from the `ONPLAN_TOKEN` secret. The site stores the result and shows it with the project's agent-file findings. The action is read-only on the repo: it never edits the plan.
- **Check:** `npm test` passes; `npm run plan -- --check .` exits 0 locally; the workflow file has `pull_request` under `on:` and runs the check command; `POST /api/plan-check` stores a result for a valid agent token and returns 401 for a missing or wrong token.
- **Tests:** a test reads `templates/agent-files/files/plan-check.yml.tmpl` and checks the trigger, Node 22, `fetch-depth: 0` and the `--check` command; route tests for storage and auth; the maintain-mode tests.
- **Safe to repeat:** yes.
- **Needs a person:** adding the `ONPLAN_TOKEN` secret to the repo's GitHub Actions secrets and copying the workflow into the repo being checked.

**End of phase 8:** run `npm test`, push with `git push -u origin overnight/8-plan-check`, open a PR from overnight/8-plan-check into claude/overnight-build (`gh pr create`, or write the compare link in PROGRESS.md if gh isn't signed in), write the link in PROGRESS.md, then do the Final check on this branch.

---

## Phase 9: Design section

## Step 29: Design section in the plan format
- **Goal:** BUILD.md has a `## Design` section with numbered S items, and milestones list the design items they deliver and a runnable check with its result.
- **Covers:** R27
- **Decisions:** DEC-83
- **Files:** `packages/core/src/plan.ts`, `packages/core/src/index.ts`, `packages/core/test/plan.test.ts`, `README.md`.
- **Interfaces:** `parsePlan` fills `plan.design`; `addDesignItem(md, text)`, `setMilestoneCheck(md, id, passed, date)`, `designProgress(plan)`, `nextTask(plan)`, `isRunnableCheck(check)`, `checkCommand(check)` and `milestoneMissing(plan, m)` exported from `packages/core/src/index.ts`.
- **Do:** parse a `## Design` section of `- **S1** ...` items in order, parse `delivers: S1, S2`, `check:` and `check result: pass|fail (YYYY-MM-DD)` on milestone lines, write the milestone format back, tick a milestone only when its check passed and every design item it delivers exists, leave legacy milestones without a check parseable and tickable by hand, and describe the format in README.md.
- **Check:** `npm test` passes with the new parser, writer and progress tests.
- **Tests:** `packages/core/test/plan.test.ts` covers S item numbering, milestone delivers and check fields, `setMilestoneCheck`, `designProgress`, `nextTask` and legacy plans.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 30: Draft the Design first and ask questions
- **Goal:** the AI drafts the Design section from the idea and the repo snapshot and asks about every unclear point before any milestone is written.
- **Covers:** R28
- **Decisions:** DEC-83
- **Files:** `packages/core/src/generate.ts`, `packages/core/test/generate.test.ts`, `packages/server/src/project.ts`, `packages/server/src/db.ts`, `packages/server/test/design.test.ts` (new).
- **Interfaces:** `draftDesign(llm, input)` in `packages/core/src/generate.ts` returns `{ design, questions }`; `startDesignDraft(hub, team, llm, options)`, `answerDesignQuestions(hub, team, llm, answers)`, `approveDesign(hub, team, llm)` and `loadDesignDraft(hub, teamId)` in `packages/server/src/project.ts`; table `design_drafts` in `packages/server/src/db.ts`.
- **Do:** draft only the Design items and questions with the model, store the draft in `design_drafts`, refuse approval while questions are unanswered, draft again after the answers, write milestones only after approval, and keep `planMd` empty until then.
- **Check:** `npm test` passes, including the design draft test with a fake model.
- **Tests:** `packages/server/test/design.test.ts` covers questions before milestones, refusal of early approval, answers, approval and the written plan; `packages/core/test/generate.test.ts` covers the Design draft call.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 31: Milestones that pass a check and deliver design items
- **Goal:** a milestone is complete only when its runnable check passed and every design item it delivers exists; model merge advice never completes a milestone.
- **Covers:** R29
- **Decisions:** DEC-83
- **Files:** `packages/server/src/hub.ts`, `packages/server/src/merge.ts`, `packages/server/test/product.test.ts`, `packages/server/test/design.test.ts`.
- **Interfaces:** `applyProposal(teamId, id)` in `packages/server/src/hub.ts` refuses a `complete_milestone` proposal until the check passed and the design items exist; `packages/server/src/merge.ts` stops proposing milestone completion.
- **Do:** make merge proposals advisory text only, refuse a completion in `applyProposal` while `milestoneMissing(plan, milestone)` is not empty, and record the check result through `setMilestoneCheck` when a runnable check passes.
- **Check:** `npm test` passes with tests that a merge proposal cannot tick a milestone and a failed check leaves it open.
- **Tests:** `packages/server/test/design.test.ts` and `packages/server/test/product.test.ts` cover the refused completion and the check-based tick.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 32: The PR check names the design item a change breaks
- **Goal:** the PR drift check reads the Design section and flags a change that breaks a design item with the exact item id.
- **Covers:** R30
- **Decisions:** DEC-83
- **Files:** `packages/server/src/drift.ts`, `packages/server/test/drift.test.ts`.
- **Interfaces:** verdict `breaks_design` in `VERDICTS`; `DriftResult` gains `designItem` and `designChange`; `designSectionChanged(files)` in `packages/server/src/drift.ts`.
- **Do:** put the Design items into the review prompt, add `breaks_design` with the cited `S#` checked against the plan, render `this breaks S#` in the comment with the item text, and raise no flag when the cited item does not exist.
- **Check:** `npm test` passes with drift tests for `breaks_design` and an invented item id.
- **Tests:** `packages/server/test/drift.test.ts` covers `breaks_design`, the comment text and validation of the design item id.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 33: A PR that changes the design needs the owner's approval
- **Goal:** a PR that edits the Design section is flagged as a design change that only counts after the project owner approves and merges it.
- **Covers:** R30
- **Decisions:** DEC-83
- **Files:** `packages/server/src/drift.ts`, `packages/server/test/drift.test.ts`.
- **Interfaces:** `designSectionChanged(files)` detects edits to the Design section; `checkDrift(llm, plan, pr)` sets `designChange: true`; `shouldComment(result)` comments on a design change; `renderComment(result, plan, links)` adds the owner-approval note.
- **Do:** detect added or removed Design headings and `S#` lines in the BUILD.md patch, attach `designChange: true` even to a trivial change, comment on it regardless of confidence, and add the note that the change only counts after the project owner approves and merges it.
- **Check:** `npm test` passes with drift tests for a Design section edit and a clean PR.
- **Tests:** `packages/server/test/drift.test.ts` covers `designSectionChanged`, the comment note and a PR that edits no Design.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 34: The agent loop returns the next design item and what is left
- **Goal:** `get_plan` returns the next unbuilt design item or failing check, and `log_change` says what is still left.
- **Covers:** R31
- **Decisions:** DEC-83
- **Files:** `packages/mcp/src/server.ts`, `packages/mcp/test/server.test.ts`.
- **Interfaces:** `get_plan` output gains `Next: ...` and `Design: N/M items built.`; `log_change` output gains `Still left: ...` and `Still unbuilt Design items: ...`; structured content gains `next` and `design`.
- **Do:** add the `Next:` line from `nextTask(plan)`, the Design count line, and the still-left reply with the unbuilt design item ids, keeping the existing not-locked warning, summary and Agent files lines.
- **Check:** `npm test` passes with the MCP server tests for `get_plan` and `log_change`.
- **Tests:** `packages/mcp/test/server.test.ts` covers the next failing check, the next unbuilt item, the Design count and the still-left reply.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 35: The project page shows built and unbuilt design items
- **Goal:** the project page shows each design item as built or not built, and old plans without a Design section keep working with a prompt to add one.
- **Covers:** R32
- **Decisions:** DEC-83
- **Files:** `apps/web/app/dashboard/[id]/page.tsx`, `apps/web/app/api/projects/[id]/[action]/route.ts`, `scripts/e2e/flow.mjs`, `scripts/e2e/mocks.mjs`, `packages/server/test/product.test.ts`.
- **Interfaces:** project actions `design-draft`, `design-answer` and `design-approve` in `apps/web/app/api/projects/[id]/[action]/route.ts`; `Design` block, Design draft forms and old-plan prompt in `apps/web/app/dashboard/[id]/page.tsx`.
- **Do:** render the `Design` block with `built` or `not built` for each item, show the draft, answer and approve forms, prompt for a `## Design` section when the plan has none, and extend the e2e flow to find the Design block and the old-plan prompt.
- **Check:** `npm test`, `npm run build:web` and `npm run e2e` pass.
- **Tests:** `scripts/e2e/flow.mjs` checks the Design block and the old-plan prompt; `packages/server/test/product.test.ts` covers the design actions.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 36: Design section docs and end-to-end check
- **Goal:** the Design section is documented in the plan files and the full check passes on this repo.
- **Covers:** R27, R28, R29, R30, R31, R32
- **Decisions:** DEC-83
- **Files:** `SPEC.md`, `DECISIONS.md`, `BUILD_STEPS.md`, `PROGRESS.md`.
- **Interfaces:** None (docs and verification only).
- **Do:** record DEC-83 in `DECISIONS.md`, add the Design section rules, exact strings and data shapes to `SPEC.md`, add the Design section steps to `BUILD_STEPS.md`, and record the commands and results in `PROGRESS.md`.
- **Check:** `npm ci && npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** none new; the full suite and the plan check are the test.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Final check
- **Goal:** everything verified once more and written up, so Tim can review in the morning.
- **Covers:** R1 to R26 (verification only)
- **Decisions:** none
- **Files:** `README.md`, `docs/API.md`, `BUILD.md` (Agent log lines and milestone ticks only), `PROGRESS.md`
- **Interfaces:** None (verification only).
- **Do:** on the last phase branch: run the four commands in the Check; run `node packages/mcp/dist/src/cli.js doctor` on this repo and paste the result into "Notes from the run"; add the new commands and pages to README.md; add one Agent log line per finished phase to BUILD.md and tick M11 to M16 only where every step of that phase is done; rewrite "Run status" in PROGRESS.md, ending with a line that says only RUN COMPLETE. Commit and push the branch.
- **Check:** `npm ci && npm test && npm run build:web && npm run e2e` → all exit 0.
- **Tests:** none new.
- **Safe to repeat:** yes.
- **Needs a person:** reviewing and merging the phase PRs.

---

## Phase 10: Rename

## Step 37: Rename to onplan
- **Goal:** the product, packages, CLI, docs, agent files and environment variables are named onplan, with the old environment variable names still read as a fallback.
- **Covers:** R33
- **Decisions:** DEC-84
- **Files:** `packages/core/src/env.ts` (new), `packages/core/src/index.ts`, `packages/core/test/env.test.ts` (new), `packages/mcp/package.json`, `packages/server/package.json`, `packages/planner/package.json`, `apps/web/package.json`, `.env.example`, `docs/DEPLOY.md`, `docs/COOLIFY.md`, `docs/DESIGN.md`, `.github/workflows/plan-check.yml`, `templates/agent-files/files/plan-check.yml.tmpl`, `AGENTS.md`, `SPEC.md`, `DECISIONS.md`, `README.md`.
- **Interfaces:** `readEnv(name, source?)` in `packages/core/src/env.ts` reads `ONPLAN_<NAME>` and falls back to `PLUMBLINE_<NAME>` with a one-line warning; CLI `onplan-mcp`; packages `@onplan/core`, `@onplan/server`, `@onplan/mcp`, `@onplan/planner`.
- **Do:** rename every user-facing name, package name, CLI command, doc, template and comment to onplan; rename environment variables to `ONPLAN_*` through `readEnv`; rename the Actions secret to `ONPLAN_TOKEN` and regenerate `templates.ts` and the generated agent files; keep old sealed tokens and drift comment markers readable; leave git history, the GitHub repo name and URLs to it alone.
- **Check:** `npm ci && npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/core/test/env.test.ts` covers `ONPLAN_*`, the old fallback and its one-line warning; the full suite covers the renamed packages, CLI and templates.
- **Safe to repeat:** yes.
- **Needs a person:** renaming the GitHub repo and the Coolify app if Tim wants it.

---

## Phase 11: Model calls and jobs

## Step 38: Model calls, spend cap and background jobs
- **Goal:** model calls stream with real token limits, every project has a monthly AI budget, and long AI work runs as background jobs with visible progress.
- **Covers:** R34
- **Decisions:** DEC-85
- **Files:** `packages/core/src/llm.ts`, `packages/core/src/planflow.ts`, `packages/core/src/generate.ts`, `packages/core/test/llm.test.ts` (new), `packages/core/test/max-tokens.test.ts` (new), `packages/server/src/usage.ts` (new), `packages/server/src/jobs.ts` (new), `packages/server/src/db.ts`, `packages/server/src/project.ts`, `packages/server/src/review.ts`, `packages/server/src/merge.ts`, `packages/server/src/webhook.ts`, `packages/server/src/firstreport.ts`, `packages/server/src/plansession.ts`, `packages/server/test/usage.test.ts` (new), `packages/server/test/jobs.test.ts` (new), `apps/web/lib/jobs.ts` (new), `apps/web/instrumentation.ts`, `apps/web/app/api/projects/route.ts`, `apps/web/app/api/quickstart/route.ts`, `apps/web/app/api/projects/[id]/plan-step/route.ts`, `apps/web/app/api/projects/[id]/[action]/route.ts`, `apps/web/app/dashboard/[id]/page.tsx`, `apps/web/app/dashboard/[id]/plan/page.tsx`, `scripts/e2e/mocks.mjs`, `scripts/e2e/flow.mjs`, `.env.example`, `docs/COOLIFY.md`, `docs/DEPLOY.md`.
- **Interfaces:** `anthropicLlm` streams and takes `onUsage`; `recordUsage(hub, teamId, model, usage, source)`, `spentThisMonth(hub, teamId)`, `assertBudget(hub, teamId)`, `meteredLlm(hub, teamId, source, llm)` in `packages/server/src/usage.ts`; `enqueueJob`, `runJobOnce`, `startJobWorker`, `recoverStaleJobs`, `registerJobHandler`, `latestJob`, `jobLabel` in `packages/server/src/jobs.ts`; tables `llm_usage` and `jobs`.
- **Do:** stream SSE responses in `anthropicLlm` with a 10 minute AbortSignal timeout and the max_tokens error; pass maxTokens at every call site; record token usage and cost for every website model call; enforce the monthly project budget and skip drift and merge calls over budget with an event; add the jobs table, worker, heartbeat, restart recovery and handlers; move AI generate, Design and plan steps onto jobs; show the running job, meta refresh, disabled buttons and monthly spend on the project and plan pages; make the e2e mocks reject low max_tokens and poll pages for job results.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/core/test/llm.test.ts` and `packages/core/test/max-tokens.test.ts` cover streaming, the max_tokens error and per-call limits; `packages/server/test/usage.test.ts` covers pricing, budget refusal and drift skipping; `packages/server/test/jobs.test.ts` covers one job at a time, heartbeat and stale resume.
- **Safe to repeat:** yes.
- **Needs a person:** setting `ONPLAN_PROJECT_BUDGET_USD` and `ONPLAN_PRICES` in Coolify if the defaults need changing.

---

## Phase 12: GitHub App and deploy safety

## Step 39: Make the GitHub App and deploy safe for other users
- **Goal:** the GitHub App can open plan and fix pull requests for any user, production refuses to start on local PGlite by accident, `/health` reports which features are on without values, and the plan-check workflow pins the tool ref and installs only what `--check` needs.
- **Covers:** R35
- **Decisions:** DEC-86
- **Files:** `github-app-manifest.json`, `packages/server/src/db.ts`, `packages/server/src/health.ts` (new), `packages/server/src/index.ts`, `packages/server/src/plansession.ts`, `packages/server/test/deploy-safety.test.ts` (new), `packages/server/test/plansession.test.ts`, `packages/planner/test/maintain.test.ts`, `apps/web/app/api/health/route.ts`, `apps/web/app/health/route.ts`, `apps/web/app/dashboard/[id]/page.tsx`, `templates/agent-files/files/plan-check.yml.tmpl`, `.github/workflows/plan-check.yml`, `packages/core/src/templates.ts`, `scripts/check-live.mjs`, `scripts/e2e/flow.mjs`, `docs/DEPLOY.md`.
- **Interfaces:** `healthFeatures(env?)` in `packages/server/src/health.ts` returns booleans and labels for the enabled features; `openFromEnv` throws `DATABASE_URL must be set in production` without `DATABASE_URL` or `ONPLAN_DATA_DIR`; `lockPlan` adds `.github/workflows/onplan.yml` to the plan PR.
- **Do:** update the manifest permissions, events and visibility; add the production database guard; return feature flags from both health routes; pin the workflow template to `ONPLAN_TOOL_REF` with default `v0.1.0`, cache npm and install only the core and planner workspaces; add the workflow file to the lock PR; show the ONPLAN_TOKEN secret step on the project page until a plan-check report arrives; document the permission change and tag in `docs/DEPLOY.md`.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/server/test/deploy-safety.test.ts` covers the manifest, the production DB guard and health fields with no secrets; `packages/server/test/plansession.test.ts` and `scripts/e2e/flow.mjs` cover the lock PR file list including the workflow; `packages/planner/test/maintain.test.ts` covers the pinned ref and limited install.
- **Safe to repeat:** yes.
- **Needs a person:** changing permissions on an existing GitHub App and accepting them in each install; cutting the `v0.1.0` tag.

---

## Phase 13: The real planner engine behind the website

## Step 40: Put the real planner engine behind the website
- **Goal:** the website runs `packages/planner`'s `PlanRun` through stored runs and background jobs, shows one screen per phase built from the run's files, locks final/ as one PR, keeps learning admin-only and routes drift-raised choices to a replan run.
- **Covers:** R36
- **Decisions:** DEC-87
- **Files:** `packages/planner/src/store.ts` (new), `packages/planner/src/engine.ts`, `packages/planner/src/source.ts`, `packages/planner/src/prompts.ts`, `packages/planner/src/index.ts`, `packages/planner/test/store.test.ts` (new), `packages/planner/test/live.test.ts` (new), `packages/server/src/runstore.ts` (new), `packages/server/src/planrun.ts` (new), `packages/server/src/db.ts`, `packages/server/src/plansession.ts`, `packages/server/src/webhook.ts`, `packages/server/src/jobs.ts`, `packages/server/src/accounts.ts`, `packages/server/src/index.ts`, `packages/server/test/planrun.test.ts` (new), `packages/server/test/plansession.test.ts`, `apps/web/lib/jobs.ts`, `apps/web/app/dashboard/[id]/plan/page.tsx`, `apps/web/app/api/projects/[id]/plan-step/route.ts`, `apps/web/app/admin/catalog/page.tsx` (new), `apps/web/next.config.mjs`, `scripts/e2e/mocks.mjs`, `scripts/e2e/flow.mjs`, `scripts/e2e/run.mjs`, `docs/ONPLAN.md`, `docs/DEPLOY.md`, `.env.example`, `docs/COOLIFY.md`.
- **Interfaces:** `RunStore` and `FsStore` in `packages/planner/src/store.ts`; `sourceFromIdea`, `sourceFromSnapshot`, `readRepoFileFromDir` in `source.ts`; `DbStore`, `createDbStore`, `activeRun`, `latestRun`, `saveRunMeta` in `packages/server/src/runstore.ts`; `planModelInfo`, `buildPlanConfig`, `buildPlanClients`, `runPlanStartJob`, `runPlanApplyJob`, `buildPlanAnswers`, `activeRunView`, `getRunFile`, `getRunFiles`, `listRunPaths`, `lockPlanRun`, `adoptReplanRun`, `listCatalogAdditions` in `packages/server/src/planrun.ts`; tables `plan_runs` and `plan_run_files`.
- **Do:** move PlanRun file access behind RunStore; add DbStore and the two tables; add source helpers and injected repo file reading; build the website config and metered clients from env; run plan-run/plan-apply jobs; rebuild the plan page per phase with shared parsers and error display; lock final/ through lockPlan; add the admin catalog page; route drift choices to adopt; remove the old runPlanStep steps and old route fields; add the live model test and docs.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/planner/test/store.test.ts` covers FsStore and the source helpers; `packages/server/test/planrun.test.ts` covers DbStore, the full website run, one outliner, BudgetReached, restart reuse, parser errors, old sessions and catalog additions; `scripts/e2e/flow.mjs` drives the new screens; `packages/planner/test/live.test.ts` runs the real-model test only when `ONPLAN_LIVE_TEST=1` and `ANTHROPIC_API_KEY` are set.
- **Safe to repeat:** yes.
- **Needs a person:** running the live model test with a real key.

---

## Phase 14: Intake, look and feel, screen sketches and decision changes

## Step 41: Ask the right things up front, sketch the screens, and let people change decisions later
- **Goal:** runs take an intake before the idea, turn stated answers into decisions, keep sensitive defaults unanswered, turn references and images into LOOK.md, sketch each main screen from validated layout trees, and let the owner change a locked decision through a replan and an update PR.
- **Covers:** R37
- **Decisions:** DEC-88
- **Files:** `packages/planner/src/intake.ts` (new), `packages/planner/src/layout.ts` (new), `packages/planner/src/images.ts` (new), `packages/planner/src/models.ts`, `packages/planner/src/choices.ts`, `packages/planner/src/intent.ts`, `packages/planner/src/collect.ts`, `packages/planner/src/source.ts`, `packages/planner/src/engine.ts`, `packages/planner/src/cli.ts`, `packages/planner/src/index.ts`, `packages/planner/prompts/intent.v2.md` (new), `packages/planner/prompts/draft.v3.md` (new), `packages/planner/prompts/sort.v2.md` (new), `packages/planner/prompts/preview.v2.md` (new), `packages/planner/prompts/look.v1.md` (new), `packages/planner/test/intake.test.ts` (new), `packages/server/src/db.ts`, `packages/server/src/uploads.ts` (new), `packages/server/src/planrun.ts`, `packages/server/src/accounts.ts`, `packages/server/src/index.ts`, `packages/server/test/intake.test.ts` (new), `apps/web/app/dashboard/[id]/plan/page.tsx`, `apps/web/app/api/projects/[id]/plan-step/route.ts`, `apps/web/app/api/projects/[id]/uploads/[sha]/route.ts` (new), `scripts/e2e/mocks.mjs`, `scripts/e2e/flow.mjs`, `docs/ONPLAN.md`.
- **Interfaces:** `renderIntake`, `parseIntake`, `normaliseIntake`, `intakeDecisions`, `intakeQuestionAnswers`, `intakeItems` in `packages/planner/src/intake.ts`; `validateLayout`, `validateScreens`, `renderLayoutHtml`, `renderLayoutAscii` in `layout.ts`; `sniffImage`, `loadImageFromPath` in `images.ts`; `CallImage` and `CallRequest.images` in `models.ts`; `Choice.topic` and `SENSITIVE_TOPICS` in `choices.ts`; `validateUploads`, `saveUpload`, `getUpload`, `serveUpload`, `uploadPath` in `packages/server/src/uploads.ts`; `startDecisionChange`, `loadLockedDecisions`, `parseDecisions` in `packages/server/src/planrun.ts`; table `plan_uploads`; CLI `--intake`, `--change`, `--why`.
- **Do:** add intake parsing/rendering and decision writing before intent; map intake fields to catalog ids and force open intake items to person choices; add upload storage, sniffing, limits, member-only serving and rate limiting; add image blocks to model clients and sha256-only call records; add `look.v1.md` and LOOK.md; add choice topics and sensitive default rendering; add screen layout validation, rendering and preview parsing; add the decision change path on website and CLI with replacing DECs and onlySteps; add tests and e2e coverage.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/planner/test/intake.test.ts` covers intake round-trip, intake DECs before intent, images by sha256, LOOK.md in final, you choose person choices, answered_by_plan, sensitive defaults and old choices, layout validation/rendering and wrong screens, change-decision replacing DECs and onlySteps, and CLI flags; `packages/server/test/intake.test.ts` covers upload limits and serving, non-owner refusal and the Plan: update 1 PR; `scripts/e2e/flow.mjs` drives intake with an image, a sensitive default, a screen sketch and a decision change.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Phase 15: One plan

## Step 42: One plan (BUILD.md), so the connector and PR check work
- **Goal:** the plan workflow produces one BUILD.md, adds it to the lock PR and stores it as the hosted plan, so MCP get_plan, milestones and PR drift checks work on a project planned on the website.
- **Covers:** R38
- **Decisions:** DEC-89
- **Files:** `packages/core/src/buildmd.ts` (new), `packages/core/src/index.ts`, `packages/core/test/buildmd.test.ts` (new), `packages/server/src/planrun.ts`, `packages/server/test/oneplan.test.ts` (new), `apps/web/app/dashboard/[id]/page.tsx`, `scripts/e2e/flow.mjs`, `docs/ONPLAN.md`.
- **Interfaces:** `buildMdFromPlanFiles({ specMd, buildStepsMd, decisionsMd, today })` returns `{ md, gaps }`; `lockPlanRun` adds `BUILD.md`, pushes the hosted plan and refuses blocking gaps.
- **Do:** add the pure conversion in core; add BUILD.md to the lock PR and push it to the hosted plan keeping log and questions; show the Finish the plan workflow link on the project page; add tests and the e2e get_plan check.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/core/test/buildmd.test.ts` covers conversion, missing checks and Design items; `packages/server/test/oneplan.test.ts` covers lock BUILD.md, hosted plan, get_plan before/after merge, blocking gaps and drift on a workflow project; `scripts/e2e/flow.mjs` checks get_plan after lock.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Phase 16: Milestone checks

## Step 43: Milestone checks that actually run, so builds get finished
- **Goal:** command checks run in the user's GitHub Actions and report results, URL checks run on the server after merges and from the project page, passing checks tick milestones only when Design items exist, and failures show their output tail.
- **Covers:** R39
- **Decisions:** DEC-90
- **Files:** `packages/core/src/plan.ts`, `packages/mcp/src/server.ts`, `packages/mcp/test/server.test.ts`, `packages/server/src/github.ts`, `packages/server/src/milestones.ts` (new), `packages/server/src/webhook.ts`, `packages/server/src/index.ts`, `packages/server/test/milestones.test.ts` (new), `apps/web/app/api/milestones/route.ts` (new), `apps/web/app/api/milestone-check/route.ts` (new), `apps/web/app/api/projects/[id]/[action]/route.ts`, `apps/web/app/dashboard/[id]/page.tsx`, `templates/agent-files/files/plan-check.yml.tmpl`, `.github/workflows/plan-check.yml`, `packages/core/src/templates.ts`, `packages/planner/test/maintain.test.ts`, `scripts/e2e/mocks.mjs`, `scripts/e2e/flow.mjs`, `docs/API.md`, `docs/ONPLAN.md`.
- **Interfaces:** `handleMilestones`, `handleMilestoneCheck`, `applyMilestoneResults`, `validateCheckUrl`, `runUrlChecks` in `packages/server/src/milestones.ts`; `setMilestoneCheck` takes an output tail; `nextTaskDetail` in core; `GET /api/milestones`, `POST /api/milestone-check`, project action `url-checks`.
- **Do:** add the two agent-token endpoints and default-branch check; record results on the hosted plan, tick only ready milestones, release claims, log and event; add URL checks with private-host refusal and call them after merges and from a button; add the workflow push job; show results on the project page; include failing output in MCP Next and Still left; add tests and e2e.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/server/test/milestones.test.ts` covers auth, repo mismatch, default-branch refusal, pass ticking only with Design items, claims/log, failing output tail and URL refusals; `packages/mcp/test/server.test.ts` covers Next/Still left output; `packages/planner/test/maintain.test.ts` covers the push job; `scripts/e2e/flow.mjs` posts a passing result and checks the page.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Phase 17: Work order and Stop hook

## Step 44: Give the coding agent a work order, and don't let it finish while the check fails
- **Goal:** get_plan opens with a work order for the next milestone, report_check records agent-reported results without ticking milestones, drift reads the milestone from PR titles, and a Stop hook blocks finishing while the milestone check fails.
- **Covers:** R40
- **Decisions:** DEC-91
- **Files:** `packages/core/src/plan.ts`, `packages/mcp/src/server.ts`, `packages/mcp/test/server.test.ts`, `packages/server/src/drift.ts`, `packages/server/src/milestones.ts`, `packages/server/src/db.ts`, `packages/server/src/accounts.ts`, `packages/server/src/hub.ts`, `packages/server/src/planrun.ts`, `packages/server/src/index.ts`, `packages/server/test/stop-hook.test.ts` (new), `packages/server/test/oneplan.test.ts`, `packages/server/test/milestones.test.ts`, `packages/server/test/drift.test.ts`, `apps/web/app/api/check-report/route.ts` (new), `apps/web/app/api/projects/[id]/plan-step/route.ts`, `apps/web/app/dashboard/[id]/page.tsx`, `templates/agent-files/files/onplan-stop.mjs` (new), `templates/agent-files/files/claude-settings.json.tmpl`, `templates/agent-files/files/AGENTS.md.tmpl`, `packages/core/src/templates.ts`, `scripts/gen-templates.mjs`, `packages/core/test/templates.test.ts`, `scripts/e2e/flow.mjs`, `.env.example`, `docs/COOLIFY.md`, `docs/API.md`, `docs/CONNECTOR.md`, `docs/ONPLAN.md`.
- **Interfaces:** `workOrder(plan)` in core; MCP `report_check` and `PlanBackend.reportCheck`; `POST /api/check-report`; `milestoneFromTitle` and `DriftResult.milestone`; `onplan-stop.mjs` with exported `parseMilestones`, `isRunnableCheck`, `checkCommand`, `pickMilestone`; `lockPlanRun(..., { stopHook })`.
- **Do:** add the work order and 30 KB cut; add report_check and check-report storage/page display; take the PR milestone from titles and give no_milestone; add work-order rules to the AGENTS template; write the Stop hook script, hook settings, Cursor hooks file and .onplan/ gitignore entry in the lock PR behind the ticked box; add tests and docs.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/server/test/stop-hook.test.ts` covers off switches, clean repos, milestone picking, blocking, cap/reset, timeout, report POST and parser agreement with core; `packages/server/test/oneplan.test.ts` covers the lock checkbox; `packages/server/test/milestones.test.ts` covers agent-reported results; `packages/mcp/test/server.test.ts` covers the work order, 30 KB cut and report_check; `packages/server/test/drift.test.ts` covers title milestones and no_milestone.
- **Safe to repeat:** yes.
- **Needs a person:** none.

---

## Phase 18: Existing repos and the agent loop

Spec for this phase: `docs/REPO-AND-AGENT-LOOP.md`. Milestone M18.

## Step 45: Read the repo before planning it
- **Goal:** a plan from an existing repo starts with a survey that picks the files to read, gets a repo map from the model, checks every path and command in it against the repo, and renders REPO_MAP.md in code; the CLI planner runs it on a folder.
- **Covers:** R41
- **Decisions:** DEC-103
- **Files:** `packages/planner/src/survey.ts` (new), `packages/planner/prompts/survey.v1.md` (new), `packages/planner/src/engine.ts`, `packages/planner/src/source.ts`, `packages/planner/src/index.ts`, `packages/planner/test/survey.test.ts` (new), `packages/planner/test/engine.test.ts`, `docs/REPO-AND-AGENT-LOOP.md`.
- **Interfaces:** `pickSurveyFiles(tree, manifests, buildTypes)`, `validateRepoMap(map, tree, manifests)` and `renderRepoMap(map)` in `packages/planner/src/survey.ts`; a `survey` phase before `intent` for repo sources; run files `input/survey-files.json`, `plan/REPO_MAP.json`, `plan/REPO_MAP.md` and `final/REPO_MAP.md`.
- **Do:** write the picker, validator and renderer exactly as section 2.2 of the spec says; add the survey prompt and register it; add the phase to the engine with the usual retry on refused answers, checking against the source tree or the tree the answer sends; keep old runs without a survey phase working; run the survey in the CLI planner from disk.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/planner/test/survey.test.ts` covers the picker's order and caps on Node, Next.js, Python and Go fixture trees, every validator rule, the renderer and the unverified tree; `packages/planner/test/engine.test.ts` covers survey then intent for repo sources, no survey for ideas, and resuming an old run.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 46: Plan from an existing repo on the website and the connector
- **Goal:** with your own AI or onplan's, a repo plan reads the repo first, plays back what's there now, plans only new work after a baseline step, and puts REPO_MAP.md in the lock PR; the connector's start_plan takes a repo.
- **Covers:** R42
- **Decisions:** DEC-103, DEC-104
- **Files:** `packages/server/src/ownai.ts`, `packages/server/src/planmcp.ts`, `packages/server/src/planrun.ts`, `packages/mcp/src/server.ts`, `packages/planner/src/engine.ts`, `packages/planner/src/lint.ts`, `packages/planner/prompts/intent.v4.md` (new), `packages/planner/prompts/draft.v4.md` (new), `packages/planner/prompts/outline.v5.md` (new), `apps/web/app/p/[id]/check.tsx`, `packages/server/test/ownai.test.ts`, `packages/server/test/oneplan.test.ts`, `packages/planner/test/lint.test.ts`, `packages/planner/test/engine.test.ts`, `scripts/e2e/flow.mjs`, `scripts/e2e/mocks.mjs`.
- **Interfaces:** `TASK_TITLE.survey` "Read the repo"; `start_plan(idea, new_project?, repo?)`; lint rule `rebuild` and the `## What exists` section required for repo sources; the baseline Step 1.
- **Do:** make the survey a task for your own AI and read the picked files with GitHub on the website; add the repo argument to start_plan with the Repo step's access check and the planPrompt line; add the new intent, draft and outline prompts; show What's there now with Not right boxes and the unverified note on the Check page; add the lint rules and the baseline step; seed PROGRESS.md with Already built; add REPO_MAP.md to the lock files.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/server/test/ownai.test.ts` covers the survey task over next_task and submit_result and start_plan with a repo; `packages/planner/test/lint.test.ts` covers `rebuild` and `## What exists`; `packages/server/test/oneplan.test.ts` covers REPO_MAP.md in the lock PR; `scripts/e2e/flow.mjs` starts from a mock repo, answers the survey and sees What's there now.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 47: next, done and ask for any agent
- **Goal:** every locked repo has `.onplan/onplan.mjs`, so any agent can get its work order, run the check and mark the step done, or ask a question, with plain commands and no token.
- **Covers:** R43
- **Decisions:** DEC-102, DEC-106
- **Files:** `templates/agent-files/files/onplan.mjs` (new), `scripts/gen-templates.mjs`, `packages/core/src/templates.ts`, `packages/server/src/planrun.ts`, `packages/server/test/onplan-script.test.ts` (new), `packages/server/test/oneplan.test.ts`, `docs/AGENT-LOOP.md` (new).
- **Interfaces:** `node .onplan/onplan.mjs next|done|ask|status [--json]` with the exit codes in section 3.2 of the spec; `withNextMilestone` writes the new Build the next milestone section; the `.gitignore` pair `.onplan/*` and `!.onplan/onplan.mjs`.
- **Do:** write the script with its own copies of the milestone parsers and picker, kept the same as `templates/agent-files/files/onplan-stop.mjs`; make the PROGRESS.md rows it writes read correctly with `notBuiltYet`; use milestone Mn as step n when PROGRESS.md rows hold the milestone titles, and work step by step otherwise; write questions with a leading `[Mn]` tag, or `[Sn]` and the PR title `Step N: <title>` in step mode; generate the template; write it, the new AGENTS.md section and the `.gitignore` pair in the lock PR; document the `--json` shapes.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/server/test/onplan-script.test.ts` runs the script in temp git repos for next, done, ask and status, the refusals, the timeout, the PROGRESS.md rows, a 1:1 plan and a plan where several steps make up one milestone, and parser agreement with core and the Stop hook; `packages/server/test/oneplan.test.ts` covers the lock files and the `.gitignore` rewrite.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 48: Agent questions reach the person
- **Goal:** MCP next_step gives the same work order as the script, questions can be tied to a milestone, and open questions that a pull request adds to BUILD.md show on the project page and are answered as a Plan: update PR.
- **Covers:** R44
- **Decisions:** DEC-105, DEC-106
- **Files:** `packages/mcp/src/server.ts`, `packages/core/src/plan.ts`, `packages/server/src/webhook.ts`, `packages/server/src/hub.ts`, `apps/web/app/p/[id]/build.tsx`, `packages/mcp/test/server.test.ts`, `packages/server/test/webhook.test.ts` (new), `scripts/e2e/flow.mjs`, `docs/API.md`.
- **Interfaces:** MCP `next_step`; `raise_question(question, author?, milestone?)`; `Question.milestone` and `Question.step`, read from and written as a leading `[Mn]` or `[Sn]` tag by `parseQuestion` and `formatQuestion`; a shared work order function in `packages/core/src/plan.ts`; webhook questions from pull requests marked "from PR #n"; the Waiting on you block.
- **Do:** add next_step and the milestone argument; share the work order logic between the script and MCP; read new open questions from a pull request's BUILD.md into the hosted plan; show and answer them on the Build view through the decision-change flow; comment once on the agent's pull request when the answer merges.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/mcp/test/server.test.ts` covers next_step and raise_question with a milestone; `packages/server/test/webhook.test.ts` covers questions from pull requests, no hosted plan and the single comment; `scripts/e2e/flow.mjs` raises, shows and answers a question.
- **Safe to repeat:** yes.
- **Needs a person:** none.

## Step 49: Update agent files for older repos, and the docs
- **Goal:** a locked project can add the agent loop to its repo with one pull request, and the docs explain the repo start and the agent loop.
- **Covers:** R45
- **Decisions:** DEC-102
- **Files:** `apps/web/app/p/[id]/settings/page.tsx`, `apps/web/app/api/projects/[id]/[action]/route.ts`, `packages/server/src/planrun.ts`, `packages/server/test/oneplan.test.ts`, `scripts/e2e/flow.mjs`, `docs/USING.md`, `docs/CONNECTOR.md`, `docs/ONPLAN.md`, `docs/API.md`, `docs/AGENT-LOOP.md`.
- **Interfaces:** Settings, Advanced, Update agent files; one open pull request at a time, linked when it exists.
- **Do:** add the button and its action with one pull request that adds the script, replaces the Build the next milestone section and fixes `.gitignore`; update the docs in plain, short words.
- **Check:** `npm test && npm run build:web && npm run e2e && npm run plan -- --check .` exits 0 and prints `The plan and the code agree.`
- **Tests:** `packages/server/test/oneplan.test.ts` covers the pull request's files and the single open pull request; `scripts/e2e/flow.mjs` sees the button on a locked project.
- **Safe to repeat:** yes.
- **Needs a person:** none.
