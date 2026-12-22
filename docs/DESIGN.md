# Design: keeping the doc true and getting the build finished

Draft for Tim to decide on. This file proposes a model; it changes no code and settles no decision until Tim answers the choices at the end.

## 1. What exists today

onplan already has the pieces for one shared plan, agent logging, milestone claims, a pull-request check and a structural plan check. Here is how each one actually works in the code now, and where the gaps are.

**Reading the plan (`get_plan`).** The MCP tool lives in `packages/mcp/src/server.ts`. It calls `backend.read()`. For a hosted project that is `Hub.backendFor` in `packages/server/src/hub.ts`, which merges the hosted `BUILD.md` with `log_entries` and `questions`, records a `get_plan` event, and appends `extras`: active claims, recent activity from the last 3 days, plan-health warnings from `packages/core/src/lint.ts`, the `Agent files: ...` line from `agentcheck.ts`, and `Plan not locked: don't start building yet.` when a plan session exists and is not `locked`. The local CLI serves the same tool over `PlanStore` in `packages/mcp/src/cli.ts` and `packages/core/src/store.ts`. **Gap:** calling `get_plan` is voluntary. Nothing blocks an agent that never calls it; only the snippet in `AGENTS.md` asks it to.

**Logging work (`log_change`).** In `packages/mcp/src/server.ts` it calls `backend.logChange`. Hosted, `Hub.insertLog` writes a row to `log_entries` and, if a milestone was named, extends that agent's claim by 4 hours. Local, `PlanStore.logChange` appends a line to the Agent log in `BUILD.md` through `packages/core/src/plan.ts`. **Gap:** `log_change` records what the agent says it did. It does not check the files, the tests or the step's Check command, and it never says whether the plan is still on track.

**Milestone claims (`claim_milestone`).** The tool is registered in `packages/mcp/src/server.ts`; the logic is `Hub.claim` in `packages/server/src/hub.ts`, backed by the `claims` table in `packages/server/src/db.ts`. Claims last 4 hours (`CLAIM_TTL_MS`), are refreshed by `log_change`, and are released when a completed milestone is applied. A claim on a done milestone is refused. **Gap:** claiming is advisory coordination between agents. It is not required before work starts, and it does not say what to do next.

**Marking done.** Milestones are ticked in two ways: a person edits the `BUILD.md` checkbox (or applies a proposal from the dashboard), or the merged-PR webhook runs `handleMerged` in `packages/server/src/merge.ts`, which asks a model which milestone (if any) the PR completes and files a proposal in `proposals`; a human applies it and `Hub.applyProposal` calls `setMilestoneDone`. **Gap:** "done" is judged by a model and a person reading the PR. The milestone's "done when" text is not executed. Nothing proves it is true.

**The PR drift check.** `packages/server/src/webhook.ts` handles `pull_request` events, calls `checkDrift` in `packages/server/src/drift.ts` (a model compares the PR diff with the plan's decisions, milestones and out-of-scope list) and posts one advisory comment only when confidence is high (D4, D10). The same comment can carry a `### Agent files` section from `packages/server/src/agentcheck.ts` when the PR adds blocking agent-file findings. **Gaps:** it runs only on GitHub pull requests; pushes, local commits and branches never get it. It is advisory and never fails a job. On a model outage it fails open and posts nothing. It judges meaning, not whether the milestone's check passes.

**`npm run plan -- --check`.** `checkRepo` and `formatFindings` in `packages/planner/src/maintain.ts` compare a locked plan with the code: files a done step lists exist, interfaces named on Interfaces lines are exported, done rows in `PROGRESS.md` name real commits, every dependency is pinned as the plan says, the plan's own lint rules pass, blocked notes become questions, and stale prompt/catalog versions are flagged. `packages/planner/src/cli.ts` prints `The plan and the code agree.` or the findings. Step 28 adds `templates/agent-files/files/plan-check.yml.tmpl` (run it on every PR, `--json`, post to `POST /api/plan-check`) and stores reports in `plan_checks` for the dashboard. **Gaps:** it checks structure and traceability, not runtime behavior; it does not require a doc change when code adds something new; and it is not required by branch protection.

**The planning workflow and other built pieces.** `packages/core/src/intake.ts`, `packages/core/src/planflow.ts` and `packages/server/src/plansession.ts` run intake, draft/import, choices and decide, check (agentLint plus stranger read), acceptance criteria and lock as one PR (`apps/web/app/dashboard/[id]/plan/page.tsx`). `packages/core/src/agentlint.ts` checks agent files deterministically. `packages/server/src/mission.ts` and `deploys.ts` cache repo state and read live deployments for `/mission`. `packages/mcp/src/race.ts` runs one step with several agents and uploads scores to `/api/races`.

**The 7-day stall warning.** `packages/core/src/lint.ts` warns when an open question is older than 7 days or when nothing has been logged for 7 days (`quiet`). `agentlint.ts` has the same 7-day question rule (S7) and a 3-day progress rule (P7). `mission.ts` counts pull requests untouched for 7 days as stale. **Gap:** these are warnings only. Nothing changes a milestone's state, notifies anyone reliably, or names the next action.

## 2. Proposed model

- **The plan files are the design doc, in the repo, changed only through pull requests.** `SPEC.md`, `BUILD_STEPS.md`, `DECISIONS.md`, `AGENTS.md` and `PROGRESS.md` live in git. Every change to them is a reviewable PR; no agent writes them directly to the default branch (the existing write guard already enforces `refs/heads/plumbline/...` branches only).
- **Every milestone's "done when" is a runnable check.** A milestone in `BUILD.md` (or a step's Check in `BUILD_STEPS.md`) names a test command or a URL. CI runs that check on the default branch after a merge. A milestone is ticked only when its check passes. The tick is done by code, not by a model or a person's memory.
- **`--check` runs on every PR, and main is protected.** Branch protection requires the `plan-check` job, so nothing merges without it. If a PR adds code the doc does not cover (a new endpoint, library, file, decision or scope), the PR must also change the doc, and that change must be a dated decision. Otherwise `--check` fails the PR and names the missing doc change.
- **Agents may propose doc changes; Tim approves them.** An agent can open a PR that edits the plan (for example a new decision, a clarified interface, or a ticked milestone if a check cannot tick it). The decision only lands when Tim (or a person he names) approves the PR. The model never records a decision by itself (D13).
- **`get_plan` returns the next failing check.** Instead of a summary plus free-text extras, `get_plan` says which check is failing and what to do next (for example the first unchecked milestone whose check is failing or not yet written). `log_change` replies with what is still failing after the change, not just "Logged".

## 3. How it flows end to end

```
idea / existing repo
      │
      ▼
planning loop (intake → draft → choices → decide → check → acceptance)
      │  lock PR: SPEC, BUILD_STEPS, DECISIONS, AGENTS, PROGRESS, ACCEPTANCE
      ▼
locked plan in repo  ──►  agent calls get_plan  ──►  next failing check / next step
      │                                              │
      │                                              ▼
      │                                    agent builds on a branch + opens PR
      │                                              │
      ▼                                              ▼
CI on PR: --check (code ↔ doc, new code needs a dated decision)  ──►  PR comment
      │
      ▼ (merge to main)
CI on main: run each milestone's "done when" check
      │
      ├─ passes → code ticks the milestone (commit or PR) → next milestone's check is now "next"
      └─ fails  → milestone stays open; get_plan returns this failing check
```

## 4. Choices for Tim

Each choice has 2 or 3 options, a recommendation and why.

**C1. Format of a milestone check.**
- A. A command in backticks inside the "done when" text, for example `done when: \`npm test\`` or `done when: \`node scripts/check-m3.mjs\``.
- B. A separate machine-readable block (YAML or JSON) per milestone, with `check:` and optional `url:`.
- C. Only a URL, and the page must return 200 with a known string.
- **Recommendation: A, with C allowed for deployed milestones (a URL as a second form).** Why: it reads naturally in `BUILD.md`, needs no new parser section, and works for tests and live URLs. B is cleaner for tooling but makes the plan less readable for people.

**C2. What happens to milestones without a runnable check.**
- A. They are blocked from being ticked by CI; a person may tick them with a comment and a dated decision.
- B. A person can tick them freely, with a warning that they have no check.
- C. The plan cannot be locked until every milestone has a check.
- **Recommendation: A.** Why: it keeps old plans working, makes the gap visible, and keeps the "person decides" rule for milestones that truly need human judgment (for example "Tim approves the copy").

**C3. How strict the PR doc rule is.**
- A. Strict by surface: a PR that adds a new exported symbol, route, dependency, top-level folder or scope item must include a matching doc change (new or edited decision/step/requirement), or `--check` fails.
- B. Advisory: comment on the PR and warn, never fail.
- C. Strict by judgment: a model reads the PR and says whether the doc needs a change, and a person decides.
- **Recommendation: A for deterministic surfaces, with a small escape hatch (`doc-exempt: <reason>` label or line, recorded in the PR).** Why: deterministic rules cannot be argued with and are cheap to run; a model judgment would recreate the noise the drift check already has.

**C4. Who can approve decisions (plan-file PRs).**
- A. Only the project owner (Tim on his projects); other members can comment and propose.
- B. The owner and any member with a maintainer role.
- C. Any member.
- **Recommendation: A for decisions (`DECISIONS.md` and scope changes), B for non-decision edits such as fixing a typo or ticking a check-verified milestone.** Why: decisions change what everyone builds; keeping them with the owner matches D13 and the "person decides" rule, while routine edits should not wait on one person.

**C5. How stalls are detected.**
- A. Keep the 7-day warnings and add a Mission control "stalled" column plus a weekly digest line; no automatic state change.
- B. Shorter, per-milestone timers: a milestone with no passing check and no agent log for N days (default 3) becomes "stalled" and appears at the top of `get_plan`.
- C. A scheduled job that opens a question on the plan after N days of no activity.
- **Recommendation: B, shown on Mission control and in `get_plan`, with the 7-day digest line from A.** Why: the next agent session is where a stall can actually be fixed, and a per-milestone timer is more useful than a project-wide quiet warning. C is useful later but adds a write path.

**C6. How this works for repos that aren't onplan's own.**
- A. A reusable GitHub Action and a small `onplan.config.json` in the user's repo (default branch, check commands, approval rule); onplan's site is optional for the report.
- B. Everything runs through onplan's hosted GitHub App; the repo installs the App and sets a required check.
- C. A CLI-only mode (`plumbline-mcp check --pr`) that the user wires into their own CI.
- **Recommendation: A first, with C as the fallback.** Why: any repo can adopt it with one workflow file and no account, matching the free local path; the hosted App can add the dashboard and drift report later (it already has `proposeFilesPr` and `/api/plan-check`).

**C7. Where milestone checks run and how results are cached.**
- A. GitHub Actions only: a workflow on `main` runs the checks, and a small bot commit (or PR) ticks `BUILD.md`; `get_plan` reads the last run from the action's report.
- B. onplan's server runs the checks (or calls GitHub Checks API) and stores results in the database.
- C. Both: Actions run them on main, and onplan stores the latest report for `get_plan` and Mission control.
- **Recommendation: C.** Why: Actions have the repo's toolchain and secrets, while onplan needs the latest state to answer `get_plan` and show Mission control. It reuses `plan_checks` storage.

**C8. How a tick lands on the default branch.**
- A. A bot opens a tiny PR that ticks the milestone; branch protection and review still apply.
- B. A bot commits the tick directly to `BUILD.md` on `main` (only that line).
- C. No commit: the tick is a status shown by onplan/GitHub, and `BUILD.md` is only updated by the next plan PR.
- **Recommendation: A.** Why: it respects the rule that the doc changes only through PRs and keeps an audit trail; B contradicts the rule, and C makes the doc drift from reality.

## 5. What it would take to build

In order, mapped to the existing `BUILD_STEPS.md` where they fit:

1. **Check syntax and parser (core).** Extend the milestone/step parser to read a backticked command or URL from "done when" / Check lines and reject ambiguous ones. Fits alongside step 6 (`agentlint`) and step 17 (`planflow` checks); tests in `packages/core`.
2. **Milestone check runner and workflow template.** A script/template that runs every open milestone's check on `main`, records pass/fail, and posts the result; reuse the pattern of step 28's `plan-check.yml.tmpl` and `/api/plan-check`. Add a `milestone_checks` (or extend `plan_checks`) table in `packages/server/src/db.ts` (step 28).
3. **Tick-on-green PR.** A small bot path that opens `plumbline/milestone-tick` PRs when a check passes (choice C8-A). Reuses `proposeFilesPr` from step 11 and the write guard from step 13.
4. **Strict PR doc rule in `--check`.** In `packages/planner/src/maintain.ts`, compare exported symbols/routes/dependencies/folders changed in the PR diff with the plan's Interfaces/Files/Dependencies; fail with a finding that names the missing doc change (step 17 / step 28). Add the escape hatch label.
5. **Approval gate for decisions.** GitHub branch protection + CODEOWNERS or a check that requires owner approval on `DECISIONS.md`/scope edits; document in `docs/DEPLOY.md` and `docs/COOLIFY.md` (step 24 deploy docs).
6. **Next-failing-check in `get_plan` and `log_change`.** Have `Hub.extras`/`backendFor` in `packages/server/src/hub.ts` compute the next failing check from stored check results and the plan; have `log_change` reply with what is still failing (step 10's `get_plan` line, step 19's reply text).
7. **Stall detection.** Add the per-milestone timer to `packages/core/src/lint.ts`/`agentlint.ts` and a Mission control column/digest line in `packages/server/src/mission.ts` and `digest.ts` (steps 22–25).
8. **Other repos.** Publish the reusable workflow/config (`onplan.config.json`, `check` command) and a CLI mode in `packages/mcp/src/cli.ts`; reuse the GitHub App and `/api/plan-check` from steps 9, 12 and 28.
9. **Tests and rollout.** Fake-clock and fake-CI tests in `packages/core/test`, `packages/planner/test` and `packages/server/test`; extend `scripts/e2e`; run against a scratch repo before turning on branch protection on Tim's repos.
