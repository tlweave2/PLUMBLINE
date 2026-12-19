# Progress

Last updated: 2026-12-19T05:45Z by claude (setup, before the run)

The overnight run writes here after every step. Tim reads it in the morning: Run status, then Blocked, then Needs Tim.

## Run status

Not started.

<!-- The run replaces the line above with: start and finish time, steps done, steps blocked (one line each), the exact commands that pass now, the PR link for each phase, and a final line saying the run is complete once every step is done or blocked. -->

## Steps

| Step | Status | Commit | Check run | Updated |
|---|---|---|---|---|
| 1 Baseline | not started | | | |
| 2 Container for Coolify | not started | | | |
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
| 14 Repo state from GitHub | not started | | | |
| 15 What's live | not started | | | |
| 16 Mission control page | not started | | | |
| 17 Race runner | not started | | | |
| 18 Scoreboard | not started | | | |
| F Final check | not started | | | |

Status is one of: not started, in progress: <done> / remaining: <left>, done, blocked.

## Phase branches and PRs

| Phase | Branch | Base | PR |
|---|---|---|---|
| 1 Deploy-ready | overnight/1-deploy | claude/overnight-build | |
| 2 Agent-file monitor | overnight/2-agent-files | overnight/1-deploy | |
| 3 Git-only changes | overnight/3-git-only | overnight/2-agent-files | |
| 4 Mission control | overnight/4-mission-control | overnight/3-git-only | |
| 5 Multi-model runs | overnight/5-multi-model | overnight/4-mission-control | |

## Blocked
<!-- Step <n>: the error as seen (a few lines) — tried: <what> — unblocks when: <what or who>. Note any stash. -->

## Needs Tim
- Decide Q7 in BUILD.md: AGENTS.md as the source when CLAUDE.md imports it (changes D19), and the repo copy winning over the hosted copy for new projects (changes D14/D18). The run builds as if both are yes (SPEC.md D-O1); saying no means reverting steps 5 and 13.
- Merge order: PR #1, then PR #2, then the setup PR (claude/overnight-build), then each phase PR in order.
- Deploy on Coolify at https://onplan.dev by following docs/COOLIFY.md once phase 1 is merged.
- Run `node scripts/check-live.mjs https://onplan.dev`, `node scripts/live-smoke.mjs https://onplan.dev` and `ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs` after deploying.

## Surprises and discoveries
<!-- YYYY-MM-DD finding, with short evidence -->

## Decision log
- 2026-12-19 Build as if the Q7 proposals are accepted — why: Tim wants agent files git-controlled — by: claude (setup), pending Tim
- 2026-12-19 Dockerfile deploy for Coolify — why: npm-workspaces monorepo; Dockerfile is predictable — by: claude (setup)

## Notes from the run
<!-- Versions picked, API endpoints and fields used, doctor output, anything a reviewer should know. -->
