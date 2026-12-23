Stacked on `overnight/flow-2-plan-page`. Merge the earlier ones first. Prompt 3 of the front end rewrite.

## Before

- The requirements catalog was loaded into Postgres, but the planner never read it.
- The planner asked only the 33 general questions in the catalog file, plus a few per build type, and left anything the idea didn't settle open.
- A project was named after the first words of the idea.

## After

- The planner also asks the requirements catalog's questions that fit the project, each with its recommended answer. The draft takes that answer when the idea doesn't settle the question.
- Any that still reach you arrive already picked, with the reason.
- The plan page lists **What onplan assumed**: every answer taken this way.
- A project made from an idea takes the product name the plan settled on. A name you typed stays.
- If the catalog isn't loaded or can't be read, planning goes on with the file alone and writes one log line.

## How

- `readRequirements` (packages/server/src/catalog.ts) reads the questions. `packages/planner/src/requirements.ts` reads the catalog's conditions, picks the first recommended answer that matches, and falls back to the last one when a condition can't be settled.
- The run record says which catalog and version it used.
- DEC-95.

## Changes to know about

- **It adds to the file's questions instead of replacing them.** The prompt read as a replacement, but the file asks build details the catalog doesn't, such as the lock file and exact versions.
- **An assumed answer can't be edited on the page yet.** To change one, start over and say it in your idea.
- **Not run against a real model.** The new questions make the drafter's prompt longer, so watch the first real plan's cost and result.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 158, mcp 35, server 156, planner 55 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 124 checks pass, on PGlite and Postgres |
| `npm run e2e:browser` | 25 of 25 pass |
| `npm run plan -- --check` | the plan and the code agree |

The to-do app example from catalog/README.md runs against the real catalog with a stand-in model that follows its instructions: no question is left open.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
