## Needs Tim

Nothing has to be set for the fixes in this PR to work. Merge it, then redeploy the onplan app in Coolify. No agent did either.

These only you can set. Until you do, GitHub sign-in, private repos, Lock and PR checks stay off:

- **Coolify → onplan app → Environment Variables:** `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_SLUG`. Values come from the GitHub App's settings page; docs/COOLIFY.md has the steps.

If you normally open www.onplan.dev, log in once on https://onplan.dev after the deploy. Projects made from www are saved and will be there.

## Before

I walked the live site at `ccab54f` with new accounts. **Creating a project from a fresh account on https://onplan.dev worked**, so the report comes from a case around it. The server logged nothing about forms, so I can't prove which one you hit. Two look exactly like your report:

- **On www.onplan.dev**, every form sent you to onplan.dev, where the login cookie doesn't exist. You landed on "Log in", though the project had been saved.
- **With the project name empty**, the browser blocked the form, so nothing was sent.

## After

Every failed form shows its reason on the page and writes a `[form]` line in the log.

| # | Bug | Cause | Fix |
|---|---|---|---|
| 1 | www ended on "Log in" | The login cookie belongs to one host, and redirects go to the other | Pages always open on the public address |
| 2 | Create with only a description did nothing | Name was a required field | Name is optional; an empty form says what's missing |
| 3 | Pasted GitHub links refused | Only exact `owner/name` parsed | Links, `.git` and trailing slashes work |
| 4 | A refused form came back empty | The redirect loads a fresh page | Typed text is put back |
| 5 | Create after the session ended lost the text, no reason shown | Redirect had no message | Says nothing was saved; text is back after login |
| 6, 7 | Bare text pages for "Log in first" and a failed origin check | Routes answered text to browsers | Back to a page with a message |
| 8 | Quick start on an unreadable repo left a broken project | Project made before the repo was read | Repo checked first |
| 9 | Quick start on a repo already in use was a dead end | Refused with no link | Opens your existing project |
| 10 | "Working..." never went away; one slow job held up everyone | Message came from the URL; one global worker | Message follows the job; 4 projects run at once |
| 11 | Typing was wiped every 5 seconds during a job | The page reloaded itself | It waits while there is typed text |
| 12 | Mission control showed dashes with no reason | GitHub errors were swallowed | Each row says why, links to the project, and errors are logged |
| 13 | Buttons looked dead; double presses sent twice | No pressed state | "Working..." and one submit |
| 14 | Bare 404 pages | No error pages | Not-found and error pages |
| 15 | The planner gave command-line instructions | CLI text shown on the website | Website wording |
| 16 | No form logging | None existed | One line per post, without cookies, tokens or contents |
| 17 | A database error gave a blank page | Not caught | Message and an `[error]` line |
| 18 | A blank budget variable stopped the planner (local only) | Blank counted as $0 | Blank means the default |
| 19 | A job cut off by a redeploy locked every button | Looked for only once, at start | Picked up again within seconds of going stale |
| 20 | A plan that failed partway was stuck | No retry | Try again, Start over |
| 21 | Send answers refused over a hidden checkbox | It sat in a closed section | Open, called "Keep the plan's answer" |

## How

- `apps/web/lib/form.ts` wraps every form route; `apps/web/proxy.ts` handles the address. API and MCP clients still get plain status codes.
- A project and its owner are now saved in one statement.
- `npm run e2e` left its web server running, so the next run could fail or test old code. Fixed.
- New CI job `browser` runs the Playwright tests on Postgres 18. It hasn't run yet; this PR is its first run.
- New dev dependency: `@playwright/test` 1.63.0 (DEC-92).

docs/LIVE-BUGS.md has the recorded requests, and what I couldn't reach on the live site.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 155, mcp 35, server 144 pass; planner 51 pass, 1 skipped (needs a real key); 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 105 checks pass |
| `npm run e2e:browser` | 25 of 25 pass, on Postgres 18 with production settings |
| `npm run plan -- --check` | the plan and the code agree |

Every browser test fails on `main` except the one for dropped database connections, which passes on both.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
