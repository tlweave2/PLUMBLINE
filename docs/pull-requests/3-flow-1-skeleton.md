Stacked on `overnight/flow-0b-errors`. Merge the earlier ones first. Prompt 1 of the front end rewrite.

## Before

- Three ways to start a plan (Quick start, New project, Plan with onplan), each making something different.
- The home page explained onplan but didn't let you start.

## After

- **Home** is one box, "What are you building, and for whom?", and Start. Signed out, your idea is kept through sign-up.
- **New project** (`/new`) has the idea box, "Start from an existing repo instead" and "More options". Start makes the project, names it from the idea and starts the planner.
- **One page per project** (`/p/[id]`) with a step bar: Idea, Check, Choices, Look, Repo, Build. Old plan links go there.
- **Dashboard** is the project list, one New project button and Mission control.
- **How it works** (`/help`) opens without signing in. New accounts see three short cards on `/new` until they press "Got it".
- A top bar on every page.

## How

- `/api/new` makes the project and starts the planner through the same code as the plan page (`apps/web/lib/startplan.ts`). If the planner can't start, no empty project is left behind and your text stays in the form.
- `/api/quickstart` and `/api/projects` with `generate=1` go to `/new` with the repo and description filled in.
- New column: `users.intro_seen_at`, added on start.
- BUILD.md: D22 (one path) and milestone M17.

## Changes to know about

- **The "first drift report" is no longer made.** It was part of Quick start, which ran before a plan was agreed. The code is still there.
- **The project page no longer drafts a Design by itself.** It links to the planner. The API still works.

The rest of the project page is unchanged here; a later PR in this stack replaces it.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 158, mcp 35, server 149, planner 51 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 120 checks pass |
| `npm run e2e:browser` | 25 of 25 pass |
| `npm run plan -- --check` | the plan and the code agree |

The browser tests for the live bugs now go through the new pages. Each still checks the same bug.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
