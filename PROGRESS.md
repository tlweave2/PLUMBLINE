# Progress

Last updated: 2026-12-21 by Claude (finishing onplan on `claude/overnight-build`, PR #3)

This file records the 2026-12-21 finishing run: what is done, what failed, and what is left. Steps and their checks are in BUILD_STEPS.md; what onplan is and why is in SPEC.md and docs/ONPLAN.md.

## Run status

In progress. Working on `claude/overnight-build` only.

## What's done

- **Step 1 (revise returns patches):** `packages/planner/src/revise.ts` applies section and find/replace patches; prompt `revise.v3.md`; engine applies patches and retries a bad patch once; tests in `packages/planner/test/revise.test.ts` and `engine.test.ts`. Q6/Q7 model defaults applied in `packages/planner/src/config.ts` (Sonnet 5.5 writes plans, Haiku 5.5 + DeepSeek outline). Full `npm test` passed (115 tests).
- **Step 2 (exit rule):** engine stops when an outline round has no `guess` items or at maxRounds; `final/LEFTOVERS.md`, run-log Exit section and the final message list what's left; tests in `engine.test.ts`; docs/ONPLAN.md step 8, built/still-to-build, open decisions and docs/WORKFLOW-TEST.md updated. Full `npm test` passed (116 tests).

## Blocked

- **DECISIONS.md, BUILD_STEPS.md, SPEC.md cannot be edited:** `.claude/settings.json` denies edits to these files (and `Edit(./.claude/**)` denies changing the settings). The requested Q6-Q10 decisions, exit-rule decision, Q10 step restructure and the Interfaces lines needed for `npm run plan -- --check` to pass all require editing these files. Prepared text is in `docs/plan-updates.md` for Tim to apply.
- **Push to `claude/overnight-build`:** `.claude/settings.json` denies `git push*claude/*`, which matches this branch. Commits are local only.

## Open questions for Tim

- Should `.claude/settings.json` allow edits to DECISIONS.md, BUILD_STEPS.md and SPEC.md (and pushes to `claude/overnight-build`) for this task? The deny list is from the earlier overnight run and pins those files.
- The task names `docs/PROGRESS.md`, but the repo keeps its status file at the root as `PROGRESS.md` (AGENTS.md: "Status: PROGRESS.md"). This run updates the root file; should a copy live in `docs/`?

## Decision log

- 2026-12-21 Q6-Q10 answers and the exit rule are recorded in the task; DECISIONS.md is blocked (above), so they are recorded here and in `docs/plan-updates.md` until Tim applies them.
