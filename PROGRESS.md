# Progress

Last updated: 2026-12-21 by Claude (finishing onplan on `claude/overnight-build`, PR #3)

This file records the 2026-12-21 finishing run: what is done, what failed, and what is left. Steps and their checks are in BUILD_STEPS.md; what onplan is and why is in SPEC.md and docs/ONPLAN.md.

## Run status

Done on `claude/overnight-build` (PR #3), except for what the repo's permission settings block (listed under Open questions).

- Commits (local only, push denied): `4ae82bb` step 1 revise patches, `f793fbc` step 2 exit rule, `54ec404` steps 3-4 sample run + resume fixes, `29b8e95` step 5 prepared plan updates.
- Full `npm test` passes: 118 tests (core 21, mcp 10, planner 39, server 48), 0 failures.
- PR #3 description updated with Update 6. CI passed on the previous remote head; the four new commits could not be pushed so CI has not run on them.
- Left for Tim: copy `docs/plan-updates/{spec,build-steps,decisions}-proposed.md` over `SPEC.md`, `BUILD_STEPS.md`, `DECISIONS.md`; push the four local commits; run the sample with real Anthropic and DeepSeek keys; review and merge PR #3.

## What's done

- **Step 1 (revise returns patches):** `packages/planner/src/revise.ts` applies section and find/replace patches; prompt `revise.v3.md`; engine applies patches and retries a bad patch once; tests in `packages/planner/test/revise.test.ts` and `engine.test.ts`. Q6/Q7 model defaults applied in `packages/planner/src/config.ts` (Sonnet 5.5 writes plans, Haiku 5.5 + DeepSeek outline). Full `npm test` passed (115 tests).
- **Step 2 (exit rule):** engine stops when an outline round has no `guess` items or at maxRounds; `final/LEFTOVERS.md`, run-log Exit section and the final message list what's left; tests in `engine.test.ts`; docs/ONPLAN.md step 8, built/still-to-build, open decisions and docs/WORKFLOW-TEST.md updated. Full `npm test` passed (116 tests).
- **Steps 3-4 (sample run + intent stage):** `npm run plan` on `docs/workflow-test/tool-runs/real-sample/idea.md` (Slug CLI) with a $10 budget cap. The Anthropic key was missing and the DeepSeek key returned 401, so all calls ran in manual mode with manual stand-ins and $0.00 was spent. Clean replay in `run-clean/`: intent (3 flows, 9 examples, trace check clean), draft (38 catalog questions), round 0 (2 lint items dismissed), outline round 1 (2 guesses -> 1 person choice DEC-11), revise returned 4 section/find patches, outline round 2 had 0 items (exit rule stopped, nothing left open), preview (9 examples ok), generalize (1 proposed catalog question). Two resume bugs found and fixed: a manual preview answer re-ran the outline round, and a manual generalize answer was skipped; both have tests. Full `npm test` passed (118 tests). Details in `docs/workflow-test/tool-runs/real-sample/README.md`.
- **What failed:** DeepSeek API call with the key in the environment: `401 Authentication Fails ... api key ... is invalid`. No Anthropic key present. Real API model ids (`claude-sonnet-5-5`, `claude-haiku-5-5`) and the beta/effort parameters are therefore untested against the real APIs.
- **Step 5 (onplan's own plan):** prepared in `docs/plan-updates/` (Q6-Q10 recorded, DEC-75 to DEC-80 added, Q10 restructure of BUILD_STEPS.md, Interfaces line on every active step, Exact strings and Data shapes sections, Dependencies section, R8 rewritten for the `--check` GitHub Action, step 13 "either" reworded, "(Slack or email)" reworded). Copied the repo plus the three proposed files to a scratch copy and ran `node packages/planner/dist/src/cli.js --check <copy>`: `The plan and the code agree.` (exit 0). The repo files themselves could not be edited (see Open questions).

## Blocked

None.

## Open questions for Tim

- **Plan files cannot be edited (DECISIONS.md, BUILD_STEPS.md, SPEC.md):** `.claude/settings.json` denies edits to these files (and `Edit(./.claude/**)` denies changing the settings). The requested Q6-Q10 decisions, exit-rule decision, Q10 step restructure and the Interfaces lines needed for `npm run plan -- --check` to pass are prepared as complete replacement files in `docs/plan-updates/` (`spec-proposed.md`, `build-steps-proposed.md`, `decisions-proposed.md`) and verified with `--check` on a scratch copy. Copy them over the three repo files to apply.
- **Push to `claude/overnight-build`:** `.claude/settings.json` denies `git push*claude/*`, which matches this branch. Commits are local only.

- Should `.claude/settings.json` allow edits to DECISIONS.md, BUILD_STEPS.md and SPEC.md (and pushes to `claude/overnight-build`) for this task? The deny list is from the earlier overnight run and pins those files.
- The task names `docs/PROGRESS.md`, but the repo keeps its status file at the root as `PROGRESS.md` (AGENTS.md: "Status: PROGRESS.md"). This run updates the root file; should a copy live in `docs/`?
- The DeepSeek key in the environment was rejected with 401; which key should the real cross-company run use? And does the Anthropic key need to be exported for the real run?
- Should `cli_unknown_flags` from the sample run be merged into `templates/agent-files/gap-catalog.json`? It is proposed in `docs/workflow-test/tool-runs/real-sample/run-clean/catalog-additions.json`, not merged.
- Q6/Q7 say Sonnet writes and Haiku outlines; the repo's model ids were `claude-sonnet-5-5` and `claude-haiku-5-5` (config now uses those). If the real API expects different ids (for example `claude-sonnet-5-6`), which ids should the defaults use?

## Decision log

- 2026-12-21 Q6-Q10 answers and the exit rule are recorded in the task; DECISIONS.md is blocked (above), so they are recorded here and in `docs/plan-updates.md` until Tim applies them.
