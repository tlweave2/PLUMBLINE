People now plan and build with the AI they already have. onplan runs no AI by default and asks nobody for a key. All tests use scripted answers: no real AI, connector or GitHub repo has run this yet.

## 1. Planning through the user's AI
- **Before:** the planner called Anthropic with the server's key.
- **After:** the `/mcp` connector has `start_plan`, `next_task` and `submit_result`, and a "Plan with onplan" prompt that drives the loop. A wrong answer comes back as an error listing each problem, and the plan doesn't move. Building questions are decided; the person's questions go to the project page (Check, Choices, Look), where only a person can answer them.
- **How:** the same planner engine and prompts. Each AI call becomes a task in the new `plan_tasks` table, and the answer is checked before anything is saved. The planning tools need an OAuth login, so a pasted agent token doesn't get them. The consent screen now offers "A new project". `start_plan` never replaces a plan; with `new_project` it makes another project and moves the connection to it.
- **Test:** `ownai.test.ts` and `scripts/e2e/ownai.mjs` take a whole plan to the Repo step through tool calls only, with no AI call by onplan.

## 2. No connector
- **After:** the project page shows "Plan with any AI": a button that copies the step's full prompt and a box for the answer, with the same checks. After a refusal the problems are listed and the prompt asks the AI to fix them. The page moves on by itself when a connected AI finishes a step.
- **Test:** `ownai.test.ts`, `ownai.mjs`, `ownai.spec.mjs`.

## 3. Build with no token
- **Before:** one command with an agent token, and an `ONPLAN_TOKEN` secret in the repo.
- **After:** "Read AGENTS.md and build the next milestone." Agent tokens are only under Settings, Advanced.
- **How:** locking a plan adds a "Build the next milestone" section to that project's AGENTS.md. The repo's workflow writes its results as notes on the GitHub check, and the GitHub App reads them. Milestones count only from the default branch, and the plan check only from the repo's own pull requests.
- **Limit:** without onplan's own AI, the drift check on a pull request covers what code can tell: the milestone in the title, and design changes. The plan check in GitHub covers the rest. Merges are logged, but no plan changes are suggested.
- Repos locked earlier keep their old workflow and secret, and the old routes still work.

## 4. Server AI is opt-in
- It needs both `ANTHROPIC_API_KEY` and `PLAN_WITH_SERVER_AI=true`. Off, no page mentions AI spend. The "Missing from the plan" review in Settings needs onplan's own AI, so it is hidden too.

## 5. Docs
- `docs/USING.md`, `/help` and `docs/CONNECTOR.md`, plus API, DEPLOY, COOLIFY, ONPLAN, README, `.env.example` and DEC-100.

## Before or after merging
1. **This turns the live site's own AI off.** To keep it, set `PLAN_WITH_SERVER_AI=true` in Coolify first.
2. **GitHub App, Permissions & events:** add **Checks: Read-only** and subscribe to **Check run**, then accept the new permission on each installation. Until then, milestones don't tick by themselves for newly locked repos.
3. Try one plan with Claude through the connector. How well a real AI follows the loop is untested.

## Existing tests that changed
Expected values changed only where this request changes the behaviour:
- `maintain.test.ts`, `plansession.test.ts`: the workflow has no `ONPLAN_TOKEN` and calls no onplan address.
- `product.test.ts`, `flow.mjs`: a signed-in connector also lists the three planning tools.
- `deploy-safety.test.ts`: the App manifest asks for Checks: read and `check_run`.
- `flow.mjs`, `walk.spec.mjs`, `review.spec.mjs`: Build shows the sentence instead of the command, and no token. The new repo gets no secret, so the check that its token works is gone.
- `flow.mjs` and the older browser tests run with `PLAN_WITH_SERVER_AI=true`; the new tests run without it.

## Checks run
- `npm test`: 438 passed, 0 failed, 1 skipped (the skip was there before)
- `npm run build:web`: passed
- `npm run e2e`: 221 checks passed, on the local database and on Postgres 18
- `npm run e2e:browser`: 33 passed

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
