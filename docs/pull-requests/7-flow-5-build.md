# Build view and Settings: one page to hand the plan over and follow it

**Merge after `overnight/flow-4-repo`.** This branch is stacked on it.

## Before

- A project had two pages: the plan steps and an older page with every setting, form and result in one long list.
- After locking the plan, nothing said what to do next in one place.

## After

- A locked project's page is the **Build view**: one command to copy, the next milestone with its check and decisions, every milestone with its last result, drift, proposed changes, and who has what.
- A four-line first-build checklist ticks itself as your agent connects and claims a milestone. It goes away once a check passes.
- **Settings** (`/p/[id]/settings`) holds everything else, each section with a line on what it's for.
- `/dashboard/[id]` goes to the new page. A project with a plan but no planner run goes straight to Build.

## How

- `apps/web/app/p/[id]/build.tsx` and `settings/page.tsx` reuse the existing forms and API routes; the routes redirect to the page the form is on.
- `nextWork` in core gives the Build view and the agent's work order the same milestone.
- DEC-97.

## Removed

Nothing called these any more:

- `/api/quickstart`
- the `generate`, `design-answer` and `design-approve` actions and their jobs
- the `generate-plan` job, `generateProjectPlan` and the first drift report (`firstreport.ts`), which only Quick start used
- `draftDesign` and `completeDesignPlan` in core
- the old project page

Six tests went with them: 3 in `generate.test.ts`, and one each in `design.test.ts`, `product.test.ts` and `growth.test.ts`. So the unit test count drops from 414 to 409, with one new test. `max-tokens.test.ts` lost its two lines for the removed functions. The `design_drafts` table stays.

## Changes to know about

- **The agent files check moved into Drift**, and plan health into Settings next to BUILD.md. The prompt named no place for either.
- **Settings has a link the prompt didn't ask for:** "Plan this project again from an idea". Without it, projects made before the planner had no way to start a plan.
- **Browser and end-to-end tests now open the new pages.** They check the same things. Bug 19's test uses a `plan-run` job, because the job it used was removed.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 156, mcp 35, server 163, planner 55 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 134 checks pass, on PGlite and Postgres |
| `npm run e2e:browser` | 26 of 26 pass |
| `npm run plan -- --check` | the plan and the code agree |

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
