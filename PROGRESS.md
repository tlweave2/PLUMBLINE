# Progress

Last updated: 2026-12-19T06:10Z by claude (plan written, run not started)

The overnight run updates this file after every step. Tim reads it in the morning: Run status, then Blocked, then Needs a person. Steps and their checks are in BUILD_STEPS.md; what onplan is and why is in SPEC.md.

## Run status

Not started. When the run finishes it replaces this paragraph with: start and finish time, steps done, steps blocked with one line each, the PR or compare link for each phase, the exact commands that pass now, and a last line that reads only RUN COMPLETE.

## Steps

| Step | Status | Commit | Check run | Updated |
|---|---|---|---|---|
| 1 Baseline | not started | | | |
| 2 Production start check | not started | | | |
| 3 Environment coverage and Coolify guide | not started | | | |
| 4 Live smoke test | not started | | | |
| 5 AGENTS.md as the source | not started | | | |
| 6 agentLint, deterministic checks | not started | | | |
| 7 Build-type detection | not started | | | |
| 8 Git checks and doctor | not started | | | |
| 9 Hosted checks on push and PR | not started | | | |
| 10 Show the findings | not started | | | |
| 11 Branch, commit, PR only | not started | | | |
| 12 Fixes as pull requests | not started | | | |
| 13 Repo copy as source of truth | not started | | | |
| 14 Intake | not started | | | |
| 15 Draft | not started | | | |
| 16 Find open choices and decide | not started | | | |
| 17 Check the plan | not started | | | |
| 18 Lock | not started | | | |
| 19 New choices during the build | not started | | | |
| 20 Two models outline the build | not started | | | |
| 21 Acceptance criteria per step | not started | | | |
| 22 Learning from earlier builds | not started | | | |
| 23 Repo state from GitHub | not started | | | |
| 24 What's live | not started | | | |
| 25 Mission control page | not started | | | |
| 26 Race runner | not started | | | |
| 27 Scoreboard | not started | | | |
| F Final check | not started | | | |

Status is one of: not started; in progress (what's done / what's left); done; blocked. A done row names the short commit hash and the check command with "pass".

## Phase branches and PRs

| Phase | Branch | Base | PR |
|---|---|---|---|
| 1 Deploy-ready | overnight/1-deploy | claude/overnight-build | not opened |
| 2 Agent-file monitor | overnight/2-agent-files | overnight/1-deploy | not opened |
| 3 Git-only changes | overnight/3-git-only | overnight/2-agent-files | not opened |
| 4 Planning workflow | overnight/4-planning | overnight/3-git-only | not opened |
| 5 Plan upgrades | overnight/5-plan-upgrades | overnight/4-planning | not opened |
| 6 Mission control | overnight/6-mission-control | overnight/5-plan-upgrades | not opened |
| 7 Multi-model runs | overnight/7-multi-model | overnight/6-mission-control | not opened |

## Blocked

Nothing yet. Each entry: the step, the error as seen (a few lines), what was tried, any stash name, and what unblocks it.

## Needs a person

- Tim: answer Q6 to Q10 in DECISIONS.md before the run (Q1 to Q5 are answered; Q10 is which web steps to drop now that onplan is a CLI first, see docs/ONPLAN.md). The run stops before step 1 while any is still open.
- Tim: merge in this order: PR #1, PR #2, the plan PR (branch claude/overnight-build), then each phase PR from 1 to 7.
- Tim: fill the empty env vars in Coolify (list in SPEC.md, Environments) and deploy; then run `node scripts/check-live.mjs https://onplan.dev`, `node scripts/live-smoke.mjs https://onplan.dev` (after phase 1) and `node scripts/drift-eval.mjs` with a real Anthropic key in the shell.
- Tim: turn on Coolify's scheduled Postgres backups.
- Tim: decide when to rename the repo, packages and CLI to onplan (SPEC.md Q-O2).

## Surprises and discoveries

None yet. Each entry: date, what was unexpected, and short evidence.

## Decision log

- 2026-12-19 Pin every build choice in DECISIONS.md before the run — why: choices left to the run aren't reliable across runs or models — by: Tim
- 2026-12-19 Keep Coolify's Railpack build, no Dockerfile — why: it is already set up and fits the npm-workspaces repo — by: claude (plan)
- 2026-12-19 Product name onplan, code keeps Plumbline names for now — why: Tim's call to build it as onplan; a rename mid-build breaks paths — by: Tim and claude

## Notes from the run

None yet. Record versions picked, API endpoints and fields used (Coolify, GitHub, Claude Code and Codex flags), the doctor output, and anything a reviewer should know.
