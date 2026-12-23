# What was broken on onplan.dev

Walked on 2026-12-23 against https://onplan.dev at commit `ccab54f` with Playwright and fresh accounts, then walked again locally with Postgres 18 in Docker, `NODE_ENV=production`, the Coolify start command, the values from `.env.example` and no GitHub App settings. Session cookie values, tokens and invite links are left out below.

`/api/health` on the live site during the walk: `githubApp` false, `githubSignIn` false, `ai` true, `secondModel` true, `adminToken` false.

## Why "creating a project saves nothing"

Creating a project from a fresh account on https://onplan.dev **worked**: 303 to the new project, the AI plan was written in under a minute, and the project showed on the dashboard and in Mission control. So the report comes from one of the cases around it. The server logged nothing about forms, so which one Tim hit can't be proved. Two of them look exactly like the report:

1. **Using www.onplan.dev (bug 1).** Every form on www answered with a redirect to onplan.dev. The session cookie belongs to www only, so the person landed on "Log in". The project **was** saved, but under a session the main address couldn't see.
2. **Leaving the project name empty (bug 2).** The browser refused to submit, so no request was sent.

After the fix, someone who only ever signed in on www has to log in once on onplan.dev. Their projects are there.

## The bugs

Each test is in `tests/browser/bugs.spec.mjs`, named by the number here. Each one failed on `main` and passes on the fix.

| # | What happened | Cause | Fix |
|---|---|---|---|
| 1 | From www, sign-up, create and refresh ended on "Log in" | Redirects go to `ONPLAN_PUBLIC_URL`, but the cookie is for the host that set it, and www served the site itself | `apps/web/proxy.ts` sends page views on any other host to the public address |
| 2 | Create project with only a description did nothing | The name field was `required`, so no request was sent | The name is optional and made from the description or repo; an empty form says what is missing |
| 3 | `github.com/o/r`, a trailing slash or `.git` was refused | Only exact `owner/name` parsed | `parseRepoInput` takes what people paste |
| 4 | A refused form came back empty | A redirect loads a fresh page | Typed text is kept in the browser tab and put back |
| 5 | Creating after the session ended went to "Log in" with no reason, and the text was lost | The redirect carried no message | It says nothing was saved, and the text is back after login |
| 6 | Project buttons after the session ended showed the bare text "Log in first" | The route answered 401 text to a browser | `formRoute` in `apps/web/lib/form.ts` sends browsers back to a page with the message |
| 7 | A failed same-origin check showed a bare text page | Same as 6 | Same as 6 |
| 8 | Quick start with a repo that can't be read made a project whose plan always failed | The project was made before the repo was read | The repo is checked first and nothing is made if it fails |
| 9 | Quick start with a repo already in use was a dead end | Refused with no link | Goes to your existing project; if it belongs to someone else, says so |
| 10 | "Working..." never went away, and one slow job held up everyone's | The message came from the URL; a single global worker | The message follows the job; up to 4 projects run at once, one job at a time in each |
| 11 | Typing while a job ran was wiped every 5 seconds | A meta refresh reloaded the page | A script checks for changes and leaves the page alone while there is typed text |
| 12 | Mission control showed dashes, with no reason and no links | GitHub errors were swallowed | Each row says why it's empty; errors are logged; names link to the project; an empty list says what to do |
| 13 | Buttons gave no sign they were pressed, and a second press sent the form twice | Nothing showed the pressed state | The button says "Working..." and ignores a second press |
| 14 | Unknown pages were a bare 404 | No not-found or error page | `app/not-found.tsx` and `app/error.tsx` |
| 15 | The planner told people to edit `answers.md` and run `npm run plan` | The engine's CLI text was shown on the website | The website has its own wording |
| 16 | Nothing about forms was logged | No logging | One `[form]` line per post, without cookies, tokens or contents |
| 17 | A database error inside a form gave a blank error page | Nothing caught it | A message on the page and an `[error]` line with the stack |
| 18 | With `ONPLAN_PLAN_RUN_BUDGET_USD=` left blank, the planner stopped at a $0 budget. Local only: live shows $20 | Blank counted as 0 | Blank counts as unset |
| 19 | A job cut off by a redeploy stayed "running" and locked every button | Stale jobs were only looked for once, at start | Looked for every 15 seconds and run again |
| 20 | A plan that failed partway had no way forward | No retry | "Try again" and "Start over" |
| 21 | Send answers was refused over questions the plan had already answered, with the needed checkbox hidden | The checkbox sat in a closed section | It is open, and called "Keep the plan's answer" |

Also changed, without a failure seen on the live site: the project and its owner are saved in one statement, a dropped Postgres connection no longer risks the process, and a failed first connection is tried again. `tests/browser/database.spec.mjs` covers the dropped connection; it passes on `main` too.

Existing behaviour, not changed: any account can link any repo it types, which stops others from linking it.

## Not tested on the live site

- Rotate token, Dismiss, Remove member and Propose fix: the button wasn't on the page in the state the test projects were in.
- Lock and Change decision: the live planner was stopped in round 3 to save AI spend. The local walk goes to the end of the plan. Locking needs the GitHub App.
- Everything behind the GitHub App, because it isn't set up on the server.

The walk spent about $1.61 of AI credit. The test projects were deleted. The test accounts (`test+<number>@example.com`) are still there, because the site has no way to delete an account.

## Requests recorded on the live site

One row per different answer. Repeated page views and static files are left out. "Cookie" is the name of a cookie the answer set. The only console errors were the 404s for a missing page and a missing project.

| Method | Address | Status | Redirect | Cookie |
|---|---|---|---|---|
| GET | onplan.dev/ | 200 | - |  |
| GET | onplan.dev/login | 200 | - |  |
| POST | onplan.dev/api/auth/signup | 303 | onplan.dev/dashboard | plm_session |
| GET | onplan.dev/dashboard | 200 | - |  |
| POST | onplan.dev/api/projects | 303 | onplan.dev/dashboard/[id]?msg=Working: writing the plan. This page refreshes by itself. | plm_flash |
| GET | onplan.dev/dashboard/[id] | 200 | - |  |
| GET | onplan.dev/mission | 200 | - |  |
| GET | www.onplan.dev/login | 200 | - |  |
| POST | www.onplan.dev/api/auth/signup | 303 | onplan.dev/dashboard | plm_session |
| GET | onplan.dev/dashboard | 307 | /login?next=/dashboard |  |
| GET | www.onplan.dev/dashboard | 200 | - |  |
| POST | www.onplan.dev/api/projects | 303 | onplan.dev/dashboard/[id]?msg=Project created. | plm_flash |
| GET | onplan.dev/dashboard/[id] | 307 | /login?next=/dashboard/[id] |  |
| GET | onplan.dev/mission | 307 | /login?next=/mission |  |
| GET | www.onplan.dev/mission | 200 | - |  |
| POST | www.onplan.dev/api/mission/refresh | 303 | onplan.dev/mission?msg=Refreshed. |  |
| POST | onplan.dev/api/projects | 303 | onplan.dev/dashboard?err=Team name is required |  |
| POST | onplan.dev/api/projects | 303 | onplan.dev/dashboard?err=Repo must look like owner/name |  |
| POST | onplan.dev/api/projects | 303 | onplan.dev/dashboard/[id]?msg=Project created. | plm_flash |
| POST | onplan.dev/api/quickstart | 303 | onplan.dev/dashboard?err=Enter a repo like owner/name |  |
| POST | onplan.dev/api/quickstart | 303 | onplan.dev/dashboard?err=tlweave2/PLUMBLINE is already linked to another project |  |
| POST | onplan.dev/api/quickstart | 303 | onplan.dev/dashboard/[id]?msg=Working: writing the plan. This page refreshes by itself. | plm_flash |
| GET | onplan.dev/nope | 404 | - |  |
| GET | onplan.dev/dashboard/t_nope | 404 | - |  |
| POST | onplan.dev/api/projects/[id]/plan | 303 | onplan.dev/dashboard/[id]?err=That does not look like a onplan BUILD.md (no milestones or decisions found) |  |
| POST | onplan.dev/api/projects/[id]/plan | 303 | onplan.dev/dashboard/[id]?msg=Saved here only: link a repo and give the App Contents: write to send this as a pull request |  |
| POST | onplan.dev/api/projects/[id]/url-checks | 303 | onplan.dev/dashboard/[id]?msg=No open URL checks to run. |  |
| POST | onplan.dev/api/projects/[id]/review | 303 | onplan.dev/dashboard/[id]?msg=The review found 1 missing item; see "Keeping up" below. |  |
| POST | onplan.dev/api/projects/[id]/apply | 303 | onplan.dev/dashboard/[id]?msg=Raised Q1. |  |
| POST | onplan.dev/api/projects/[id]/invite | 303 | onplan.dev/dashboard/[id]?msg=Invite link created. It works once and expires in 7 days. | plm_invite |
| POST | onplan.dev/api/projects/[id]/digest-setting | 303 | onplan.dev/dashboard/[id]?msg=Digest settings saved. |  |
| POST | onplan.dev/api/projects/[id]/digest-setting | 303 | onplan.dev/dashboard/[id]?err=That does not look like a Slack incoming-webhook URL (it should start with hooks.slack.com/services/). |  |
| POST | onplan.dev/api/projects/[id]/digest-test | 303 | onplan.dev/dashboard/[id]?err=no digest channel is set up |  |
| POST | onplan.dev/api/projects/[id]/repo | 303 | onplan.dev/dashboard/[id]?err=Repo must look like owner/name |  |
| POST | onplan.dev/api/projects/[id]/repo | 303 | onplan.dev/dashboard/[id]?msg=Repo linked. |  |
| POST | onplan.dev/api/projects/[id]/source-setting | 303 | onplan.dev/dashboard/[id]?msg=Source of truth: the hosted copy. |  |
| POST | onplan.dev/api/projects/[id]/writeback-setting | 303 | onplan.dev/dashboard/[id]?msg=Write-back on. It needs the GitHub App to have Contents: write. |  |
| POST | onplan.dev/api/projects/[id]/writeback | 303 | onplan.dev/dashboard/[id]?err=No BUILD.md has been pushed for this team yet. Run `onplan-mcp push` from your repo. |  |
| POST | onplan.dev/api/projects/[id]/deploy-setting | 303 | onplan.dev/dashboard/[id]?msg=Deploy source: none. |  |
| POST | onplan.dev/api/projects/[id]/deploy-setting | 303 | onplan.dev/dashboard/[id]?err=Coolify URL is required |  |
| POST | onplan.dev/api/projects/[id]/deploy-setting | 303 | onplan.dev/dashboard/[id]?msg=Deploy source: github. |  |
| POST | onplan.dev/api/mission/refresh | 303 | onplan.dev/mission?msg=Refreshed. |  |
| GET | onplan.dev/t/[slug]/feed.xml | 200 | - |  |
| POST | onplan.dev/api/projects/[id]/delete | 303 | onplan.dev/dashboard/[id]?err=Type the project name exactly (Btn b) to delete it. |  |
| POST | onplan.dev/api/projects/[id]/delete | 303 | onplan.dev/dashboard?msg=Btn b was deleted. |  |
| GET | onplan.dev/demo | 303 | onplan.dev/t/demo |  |
| GET | onplan.dev/t/demo | 200 | - |  |
| POST | onplan.dev/api/auth/logout | 303 | onplan.dev/ |  |
| POST | onplan.dev/api/auth/login | 303 | onplan.dev/login?mode=login&next=/dashboard&error=Wrong email or password |  |
| GET | onplan.dev/dashboard/[id]/plan | 200 | - |  |
| POST | onplan.dev/api/projects/[id]/plan-step | 303 | onplan.dev/dashboard/[id]/plan?err=Write the idea first. |  |
| POST | onplan.dev/api/projects/[id]/plan-step | 303 | onplan.dev/dashboard/[id]/plan?msg=Working: starting the plan run. This page refreshes by itself. |  |
| POST | onplan.dev/api/projects/[id]/plan-step | 303 | onplan.dev/dashboard/[id]/plan?err=The answers file isn't finished: P1: no answer yet.; … |  |
| POST | onplan.dev/api/projects/[id]/plan-step | 303 | onplan.dev/dashboard/[id]/plan?msg=Working: updating the plan. This page refreshes by itself. |  |
| POST | onplan.dev/api/projects/[id]/plan-step | 303 | onplan.dev/dashboard/[id]/plan?err=The answers file isn't finished: C1: no answer yet (Who is wordcount for?); … |  |
| POST | onplan.dev/api/projects/[id]/plan-step | 303 | onplan.dev/dashboard/[id]/plan?err=The answers file isn't finished: C13: no answer yet (What exactly do .python-version and .gitignore contain?); … |  |