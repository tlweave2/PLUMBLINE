A live test planned a tiny habit tracker: 40 questions in three sets, about 17 minutes, $1.39, then it failed. This fixes the seven findings. All tests use fake AI answers; the live test has not been repeated.

## 1. Only questions a person can answer
- **Before:** every guess became a question, including test setup, fakes, file wrappers and CSS sizes. The loop ran until no guess was left.
- **After:** each question is sorted into "user" or "builder". Builder questions get the planner's best pick, are written into DECISIONS.md ending "Decided by onplan.", and never reach Choices. Guesses about building details alone don't start another round. One plan asks about 15 questions; past that, small ones with a safe default are decided too. Cost, look, users, hosting, stack, data and privacy are always asked, so those can go past 15.
- **How:** new prompts `sort.v3`, `outline.v4` and `intent.v3` label each question, and `audience.ts` overrules a label when the wording is plainly about tests, fakes or CSS.
- **Test:** `questions.test.ts` runs the habit tracker with 12 building details and 10 user questions, a third of the building details mislabelled. It asks 15 or fewer, none about tests, fakes or CSS.

## 2. A second model that fails
- **Before:** "second ran out of output tokens; raise maxTokens for it in the config" stopped the plan and was shown on the page.
- **After:** the failure is logged, recorded as a `plan_model_failed` event, and the round finishes with the other outliner. A failed call's tokens now count towards the spend. A drafter failure, or reaching the month's AI budget, still stops the plan, with a plain message. If every outliner fails, the plan finishes and the page says the last check couldn't run.
- **Test:** `questions.test.ts`, `planrun.test.ts`, `jobs.test.ts`.

## 3. Cost
- **Before:** up to 4 rounds, and the spend was only updated when a step ended.
- **After:** `ONPLAN_PLAN_MAX_ROUNDS` defaults to 2, and the waiting page shows "AI spend on this plan so far: $x of $y", updated after every AI call.
- **Test:** `create.test.ts`, `planrun.test.ts`, and the status check in `flow.mjs`.

## 4. One press of Start
- **Before:** Start on the home page opened New project, which had a second Start.
- **After:** one press makes the project and starts its plan. Signed out, it continues by itself after sign-up, through the new `/start`.
- **Test:** `flow.mjs` (signed in, through sign-up, empty box, another site) and `walk.spec.mjs`.

## 5. Text on the Check page
- **Before:** "(which is my guess)., when", a double space that looked single, raw backticks, and ids like DEC-13 and R1–R12.
- **After:** punctuation is fixed, spaces that matter show as ␣, backticks are code, and ids are hidden here, on Choices, Look, Build and in settings. The plan's own files, shown under "Read the plan", keep their ids because agents use them.
- **Test:** `usertext.test.ts`, and the rendered page in `flow.mjs`.

## 6. What onplan assumed
- **Before:** "eu, us ca, us other", "no", a legal name of "answer", and $25 a month with a $0 budget.
- **After:** "European Union, California, other US states", "Free, with no payments". onplan doesn't store a legal name, so when the AI has none to give it is asked as a question instead of filled with a placeholder. Budget, hosting and look are no longer assumed when they are also asked, and assumed costs follow the picked budget.
- **Test:** `questions.test.ts`, `usertext.test.ts`, and the Assumed list on Postgres in `flow.mjs`.

## 7. Set numbers
- **Before:** "Your choices", then "Round 1" for the second set.
- **After:** "Set 1: 9 questions", "Set 2: 1 question".
- **Test:** `questions.test.ts`, `jobs.test.ts`, `flow.mjs`.

## Existing tests that changed
Expected values changed only where this request changes the behaviour: 4 rounds to 2, "Paid: no" to "Paid: No", "Regions: eu, us ca" to the readable names, "Round n" and "Your choices" to "Set n", and `/api/start` going to `/start`. The mock AI's "Which test framework?" question is now a building detail that must not appear, so a user-level question took its place. The check that "Got it" keeps the typed idea moved to its own browser test.

## Checks run
- `npm test`: 429 passed, 0 failed, 1 skipped (the skip was there before)
- `npm run build:web`: passed
- `npm run e2e`: 142 checks passed, on the local database and on Postgres 18
- `npm run e2e:browser`: 32 passed

## After merging
If `ONPLAN_PLAN_MAX_ROUNDS` is set in Coolify, that value still wins over the new default of 2. The command-line planner keeps its own default of 4.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
