# Progress

Last updated: 2026-12-21 by Claude (finishing onplan on `claude/overnight-build`, PR #3)

This file records the 2026-12-21 work: what is done, what failed, and what is left. Steps and their checks are in BUILD_STEPS.md; what onplan is and why is in SPEC.md and docs/ONPLAN.md.

## Product correction (Tim, 2026-12-21)

onplan is a **web product**. "CLI" meant that a coding CLI (Claude Code, Codex, Cursor) does the programming, while onplan plans the project and keeps the coding CLI on track. Q10 is reversed by DEC-81: build steps 1 to 27 are all active again (2 to 4 deploy, 9 and 10 hosted checks and findings, 14 to 22 the workflow as web pages, 23 to 25 mission control, 27 scoreboard), and the `--check` GitHub Action is an addition (step 28), not a replacement. The planning engine (`packages/planner`, `npm run plan`, `--check`) is the backend the website runs, plus the check that watches the coding CLI's pull requests.

Product flow planned for: sign up on onplan.dev, describe the idea, answer the questions, approve the plan; the plan goes to the repo; Claude Code builds from it and pulls the next step through the Claude connector; `--check` runs on every pull request and reports drift back to the site. Hosting is Coolify on Tim's Contabo VPS, with the Anthropic and DeepSeek keys set as environment variables there. Q6 to Q9 and the exit rule stay as answered.

## Run status

Done on `claude/overnight-build` (PR #3), except for what the repo's permission settings block (listed under Open questions). Not pushed: Tim pushes this branch himself.

- Commits: `4ae82bb` step 1 revise patches, `f793fbc` step 2 exit rule, `54ec404` steps 3-4 sample run + resume fixes, `29b8e95` step 5 prepared plan updates, `d420c4e` and `0aac92e` progress/CI notes, plus this correction commit (docs/plan-updates rewritten, docs reframed, PROGRESS.md).
- Full `npm test` passes: 118 tests (core 21, mcp 10, planner 39, server 48), 0 failures.
- Scratch-copy `--check`: `node packages/planner/dist/src/cli.js --check <scratch copy with proposed plan files>` printed `The plan and the code agree.` and exited 0.
- Left for Tim: copy `docs/plan-updates/{spec,build-steps,decisions}-proposed.md` over `SPEC.md`, `BUILD_STEPS.md`, `DECISIONS.md`; push this branch; run the sample with real Anthropic and DeepSeek keys; review and merge PR #3.

## What's done

- **Step 1 (revise returns patches):** `packages/planner/src/revise.ts` applies section and find/replace patches; prompt `revise.v3.md`; engine applies patches and retries a bad patch once; tests in `packages/planner/test/revise.test.ts` and `engine.test.ts`. Q6/Q7 model defaults applied in `packages/planner/src/config.ts` (Sonnet 5.5 writes plans, Haiku 5.5 + DeepSeek outline).
- **Step 2 (exit rule):** engine stops when an outline round has no `guess` items or at maxRounds; `final/LEFTOVERS.md`, run-log Exit section and the final message list what's left; tests in `engine.test.ts`; docs/ONPLAN.md and docs/WORKFLOW-TEST.md updated.
- **Steps 3-4 (sample run + intent stage):** `npm run plan` on `docs/workflow-test/tool-runs/real-sample/idea.md` (Slug CLI) with a $10 budget cap. The Anthropic key was missing and the DeepSeek key returned 401, so all calls ran in manual mode with manual stand-ins and $0.00 was spent. Clean replay in `run-clean/`: intent (3 flows, 9 examples, trace check clean), draft (38 catalog questions), round 0 (2 lint items dismissed), outline round 1 (2 guesses -> 1 person choice DEC-11), revise returned 4 section/find patches, outline round 2 had 0 items (exit rule stopped, nothing left open), preview (9 examples ok), generalize (1 proposed catalog question). Two resume bugs found and fixed (manual preview and manual generalize); both have tests. Details in `docs/workflow-test/tool-runs/real-sample/README.md`.
- **What failed:** DeepSeek API call with the key in the environment: `401 Authentication Fails ... api key ... is invalid`. No Anthropic key present. Real API model ids (`claude-sonnet-5-5`, `claude-haiku-5-5`) and the beta/effort parameters are therefore untested against the real APIs.
- **Step 5 / correction (onplan's own plan):** `docs/plan-updates/` updated for the web-product framing: Q6-Q9 and exit rule recorded, Q10 reversed by DEC-81, DEC-82 added for the `--check` GitHub Action and its report back to the site (`POST /api/plan-check`), all build steps 1 to 27 restored plus step 28 (the `--check` Action and drift report), Interfaces line on every step 1 to 28 and Final, SPEC restored to the web product (product flow, R1 to R25 plus R26, pages, API, Coolify hosting with Anthropic and DeepSeek keys as env vars) with Exact strings, Data shapes and Dependencies sections, step 13 "either" and step 16 "Decide screen" reworded, "(Slack or email)" reworded. Scratch copy passes `--check`. docs/ONPLAN.md, docs/WORKFLOW-TEST.md and this file reframe the engine as the backend the website runs plus the check that watches the coding CLI's pull requests. Repo plan files themselves could not be edited (see Open questions).

## Blocked

None.

## Open questions for Tim

- **Plan files cannot be edited (DECISIONS.md, BUILD_STEPS.md, SPEC.md):** `.claude/settings.json` denies edits to these files (and `Edit(./.claude/**)` denies changing the settings). The updated plan is prepared as complete replacement files in `docs/plan-updates/` (`spec-proposed.md`, `build-steps-proposed.md`, `decisions-proposed.md`) and verified with `--check` on a scratch copy. Copy them over the three repo files to apply.
- **Push to `claude/overnight-build`:** `.claude/settings.json` denies `git push*claude/*`; Tim said he will push this branch himself.
- **Things I chose in the restored plan that DECISIONS.md does not settle yet (please confirm):**
  - Step 28's drift report endpoint: `POST /api/plan-check`, body `PlanCheckReport` `{ repo, commit, summary, findings }`, auth with the project's agent token, response `{ "stored": true }` (401 bad token, 400 bad body). Where the report is stored (reuse `agent_checks` or a new table) is left to the step; DEC-82 says "stores the result".
  - The GitHub Actions secret name for the agent token is `PLUMBLINE_TOKEN`; phase 8's branch is `overnight/8-plan-check`.
  - Step 28 is one combined step for the Action and the drift report (requirement R26). If you want them split into two steps, say so.
  - Interface names I wrote into the restored steps (for example `intakeQuestions`, `draftPlan`, `findChoices`, `renderDecisions`, `strangerRead`, `outlineBuild`, `writeAcceptance`, `lockPlan`, `lessonsForUser`, `getRepoState`, `buildMissionRows`, `readCoolifyDeployment`, `readGithubDeployments`) are plan-level names; check they match what you want in code.
- The task names `docs/PROGRESS.md`, but the repo keeps its status file at the root as `PROGRESS.md` (AGENTS.md: "Status: PROGRESS.md"). This run updates the root file; should a copy live in `docs/`?
- The DeepSeek key in the environment was rejected with 401; which key should the real cross-company run use? And does the Anthropic key need to be exported for the real run?
- Should `cli_unknown_flags` from the sample run be merged into `templates/agent-files/gap-catalog.json`? It is proposed in `docs/workflow-test/tool-runs/real-sample/run-clean/catalog-additions.json`, not merged.
- Q6/Q7 say Sonnet writes and Haiku outlines; the repo's model ids were `claude-sonnet-5-5` and `claude-haiku-5-5` (config now uses those). If the real API expects different ids (for example `claude-sonnet-5-6`), which ids should the defaults use?

## Decision log

- 2026-12-21 Q6-Q10 answers and the exit rule are recorded in the task; DECISIONS.md is blocked (above), so they are recorded in `docs/plan-updates/decisions-proposed.md` until Tim applies them.
- 2026-12-21 Tim corrected the product framing: onplan is a web product; Q10 is reversed by DEC-81 and the `--check` GitHub Action is an addition (step 28, DEC-82). Q6-Q9 and the exit rule stay as answered.
