Stacked on `overnight/fix-live-bugs`. Merge that one first.

Most of prompt 0b (form logging, redirects with a message, error pages, Mission control reasons, one address, saving a project and its owner together) was needed for the live bugs, so it is in the first PR. This is the rest.

## Before

- A project's repo got the GitHub App only when GitHub sent its next webhook.
- `npm run e2e` ran only on PGlite, so a Postgres-only failure could ship.
- The public-address redirect had no unit tests.

## After

- Setting a repo (project page, new project, quick start) connects the App at once if it is installed there.
- CI runs `npm run e2e` on Postgres 18, then the browser tests.
- Tests cover the redirect, including that nothing happens when `ONPLAN_PUBLIC_URL` is unset.

## One difference from the prompt

The prompt says to store the installation whenever it is found. I also require the person's own GitHub sign-in to have push access to the repo. Otherwise anyone could type the name of someone else's private repo and get the App's access to it (DEC-93).

The older route has the same gap, and I left it alone: when a webhook arrives, the App is connected to whichever project has that repo name, with no check of who typed it. Worth closing before strangers use the site.

## What the new log lines show

| Line | Meaning |
|---|---|
| `[form] route=... session=no` | The post arrived without a login: wrong address or an expired session |
| `[form] ... same_origin=no origin=... host=...` | The page and the server disagree about the address |
| `[github] owner/name: App linked` | The App was connected. `not installed` and `not verified` say why it wasn't |
| `[job]`, `[mission]`, `[db]`, `[error]` | A failed AI job, a GitHub read, the database, a crash |

No create path behaved differently on Postgres and PGlite: all 106 e2e checks pass on both.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 158, mcp 35, server 148, planner 51 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 106 checks pass on PGlite and on Postgres 18 |
| `npm run e2e:browser` | 25 of 25 pass |
| `npm run plan -- --check` | the plan and the code agree |

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
