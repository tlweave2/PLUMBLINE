# Docs: main is the deploy branch, and the new flow written down

**Merge last, after `overnight/flow-5-build`.** This branch is stacked on it.

## Needs Tim

**AGENTS.md** still names the old branch, and agents may not edit it. CLAUDE.md needs no change; it only imports AGENTS.md.

| Line | Change to |
|---|---|
| 47 | Never push to, merge into or rebase `main`, the deploy branch. |
| 55 | The default branch is `main`. |
| 103 | ...built with Railpack from branch `main`: ... (rest unchanged) |

`.github/copilot-instructions.md` and `.cursor/rules/onplan.mdc` are generated from AGENTS.md, so they follow when you next run `onplan-mcp sync-agents`.

Also check that Coolify deploys from `main`, and change the repo's default branch on GitHub.

## Before

- The docs named `claude/lucid-mayer-p3san4` as the deploy branch.
- docs/ONPLAN.md, README.md and SPEC.md described the old project and plan pages.
- There was no guide for someone using the site.

## After

- SPEC.md, BUILD_STEPS.md, docs/COOLIFY.md and docs/DEPLOY.md say `main`. BUILD.md D24 records it.
- docs/ONPLAN.md, docs/DESIGN.md, README.md and SPEC.md describe the new flow: Idea, Check, Choices, Look, Repo, Build, then Settings.
- docs/USING.md is new: numbered steps from idea to build, linked from README.md.

## How

Text only, no code. Left alone on purpose: old log lines, `OVERNIGHT-PROMPT.md` and `docs/plan-updates/`, which record past runs.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 156, mcp 35, server 163, planner 55 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 134 checks pass |
| `npm run e2e:browser` | 26 of 26 pass |
| `npm run plan -- --check` | the plan and the code agree |

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
