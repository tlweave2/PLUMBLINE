# M17: Fix the four problems from the first live plan

Found by planning and building a small Python project on the live site.

## 1. Plan check reported a command as missing code
- **Before:** `wordcount <file>` in a step's Interfaces line was read as a function, so the plan check said no file exports it.
- **After:** only names the code can declare count: `name(...)` and `Name<T>`.
- **How:** `declaredNames` in `packages/planner/src/maintain.ts`.

## 2. A milestone could tick before it was built
- **Before:** the workflow ran every open milestone's check. When two steps share a test command, building step 1 also ticked step 2.
- **After:** a result counts only when `PROGRESS.md` in the repo shows that step as done. This applies to command checks and web address checks.
- **How:** the workflow skips the other steps and says so. The server applies the same rule, so repos with the old workflow are covered too. The project's `AGENTS.md` now tells the AI to set the step to done.
- **Limits:** the rule applies when `PROGRESS.md` is the plan's table of steps; other repos work as before. It trusts what `PROGRESS.md` says, so review that line in the pull request. Milestones that already ticked stay ticked.

## 3. GitHub ignored the plan's Python version
- **Before:** checks ran on the runner's own Python.
- **After:** the milestone checks use the version in `.python-version`, or else the first `Python 3.x` in SPEC, DECISIONS or AGENTS.
- **Limit:** Node stays at 22, and Python packages are still not installed.

## 4. "Agent files" reported problems in a repo onplan had just set up
- **Before:** an empty repo is filled in two commits, and onplan checked the first one, which held only `SPEC.md`.
- **After:** the first commit holds a file that isn't checked, so the first check sees the full set.
- The check also stops reporting things onplan itself leaves out: a time on steps not started, Copilot and Cursor copies that don't exist, `.onplan/current-milestone`, decisions kept in `DECISIONS.md`, Python's `unittest`, and deploy notes when the only workflow is onplan's.
- Real gaps in a plan, such as no "Done means" section, are still reported.

## After merging
Repos locked earlier keep their old workflow file. To get the Python version there, copy `templates/agent-files/files/plan-check.yml.tmpl` over `.github/workflows/onplan.yml`.

## Existing tests that changed
- `flow.mjs`: the first file in an empty repo is `INTENT.md`, not `SPEC.md` (this is fix 4).
- `milestones.test.ts`: the fake GitHub gained `getFile`, which the real client always has. No expected value changed.

## Checks run
- `npm test`: 443 passed, 0 failed, 1 skipped (the skip was there before)
- `npm run build:web`: passed
- `npm run e2e`: 221 checks passed, on the local database and on Postgres
- `npm run e2e:browser`: 33 passed
- After these runs, one sentence in the generated `AGENTS.md` changed. The server tests and the own-AI end-to-end part were run again and passed.
- The new workflow steps were run as scripts in the tests, not yet on GitHub.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
