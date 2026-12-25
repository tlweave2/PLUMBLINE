# onplan HTTP API

The contract for every HTTP route in `apps/web/app`. Update this file in the same commit as any route change. Errors are JSON `{ "error": "message" }` with a 4xx or 5xx status unless noted. Browser routes use the signed session cookie and check the request's Origin (CSRF). Agent routes use `Authorization: Bearer` with the project's agent token or an OAuth access token.

Form posts from a browser (Accept includes `text/html`, no bearer token) never end on a bare status page. They answer 303 back to the page the form is on with `?msg=` or `?err=`; a missing session answers 303 to `/login?next=...&err=...`. Every other client gets the plain status codes. Each form post writes one log line, `[form] route=... session=yes|no same_origin=yes|no origin=... host=... forwarded_host=... -> 303 /path err="..."`, without cookies, tokens or form contents.

GET and HEAD requests on any host other than the one in `ONPLAN_PUBLIC_URL` answer 308 to the same path there. Not redirected: other methods, requests with an `Authorization` header, `/api/health`, `/health`, `/mcp`, `/.well-known/*`, `/oauth/*`, or anything when `ONPLAN_PUBLIC_URL` is unset.

## Health and admin
| Method | Path | Auth | What it does |
|---|---|---|---|
| GET | `/api/health`, `/health` | none | Booleans and labels for what this deployment has configured (database kind, ai (a key is set), serverAi (onplan plans with its own AI), secondModel, githubApp, githubSignIn, secrets present, commit). Never values. |
| GET | `/api/metrics` | `ONPLAN_ADMIN_TOKEN` bearer | Usage counts for the owner. |
| POST | `/api/digest` | `ONPLAN_ADMIN_TOKEN` bearer | Sends due daily digests (called by a scheduler once a day). |

## Accounts
| Method | Path | Auth | What it does |
|---|---|---|---|
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | form post | Email and password accounts (scrypt), session cookie. |
| GET | `/api/auth/github` | none | Starts Sign in with GitHub (GitHub App user authorization). |
| GET | `/api/auth/github/callback` | GitHub | Finishes GitHub sign-in. |
| POST | `/api/start` | same origin | The home page's box: makes a project from `idea`, starts its plan and redirects to `/p/[id]`. Signed out, it keeps `idea` in the HttpOnly cookie `plm_idea` (2 KB, 30 minutes) and goes to sign-up, then `/start`. An empty or too long idea goes back to `/` with `err`. |
| GET | `/start` | session | Where sign-up and log-in continue after the home page's Start: makes the project from the `plm_idea` cookie, clears the cookie and redirects to `/p/[id]`. Without the cookie it goes to `/new` and makes nothing. |
| POST | `/api/intro` | session, same origin | Hides the first-run cards on `/new` for this account. |
| POST | `/api/invite/[token]` | session | Joins a project with a one-time invite. |

## Projects
| Method | Path | Auth | What it does |
|---|---|---|---|
| POST | `/api/new` | session | The New project page: makes a project from `idea` and/or `repo` (or `repo_pick`), with the optional intake fields and `images` of `plan-step` `start`, starts the planner and redirects to `/p/[id]`. If the planner can't start, the project is not kept. |
| POST | `/api/projects` | session | Creates a project without a plan, for scripts and tests; `generate=1` with a description or repo redirects to `/new` with both filled in. Takes any of a name, a description and a repo (a GitHub link or `owner/name`). With no name, one is made from the repo or the description. A repo already linked to one of your projects redirects to that project. |
| POST | `/api/projects/[id]/[action]` | session, member | `plan` save, `rotate` agent token, `repo` link (also connects the GitHub App at once when it is installed there and the person's GitHub sign-in can push to the repo; the same happens for a repo given to `/api/projects`), `apply` or `dismiss` a proposal, `review` AI plan review, `invite`, `remove-member`, `delete`, `digest-setting`, `digest-test`, `writeback-setting`, `writeback`, `propose-fix`, `source-setting`, `deploy-setting`, `url-checks`. Redirects to `/p/[id]/settings`; `apply`, `dismiss`, `propose-fix`, `url-checks` and a `review` that found something go to `/p/[id]`. |
| POST | `/api/projects/[id]/plan-step` | session, member | Planner engine actions: `start` (idea, optional intake fields and image files), `intent-answer`, `answer`, `preview-answer`, `change-decision` (owner), `create-repo` (`name`: makes a private repo with the person's GitHub sign-in, gives the App access, then does `lock`; 10 an hour), `use-repo` (`repo` or `repo_pick`), `lock` (`stop_hook`: one pull request, or the first commit when the repo is empty), `resume` (run the failed step again), `start-over` (drop an unfinished run), `paste` (`task_id`, `result`: the answer the person's own AI gave to the current step; checked like `submit_result`, and refused with `?err=`). When onplan's own AI is off, `start` goes straight to the first step instead of queueing a job. Answer fields: `intent_<id>_ok`, `_text`, `_drop`; `answer_<id>` with `answer_<id>_text`; `preview_<id>` with `_text`; written text wins over the picked answer. `has_sensitive=1` needs `confirm_sensitive=1`, which accepts the proposed answer on the stack, hosting, users, look and cost choices left alone. Form posts become the shared answers.md text and parser errors show on the page. |
| POST | `/api/projects/[id]/shown?what=token` | session, member | The page has shown a one-time secret (`token`, `invite` or `hook`, the Coolify notification address): clears the cookie that carried it, so it shows once. 204, or 400 for another `what`. Those cookies hold `<project id>.<value>`, are sent only to `/p/<project id>` and last two minutes. |
| GET | `/api/projects/[id]/status` | session, member | Where the plan is, for the waiting page: `{ phase, turn, job: { id, label, status } or null, spent, message }`; `turn` changes when the plan moves or an answer is refused; `spent` is the plan's AI spend so far, such as `$0.42 of $20.00`, or null before there is a run or when onplan's own AI is off. 401 without a login, 404 for someone else's project. |
| GET | `/api/projects/[id]/uploads/[sha]` | session, member | Serves a project's uploaded look image with the sniffed type, `X-Content-Type-Options: nosniff` and `Content-Disposition: inline`. Never public. |
| POST | `/api/teams` | open only when `ONPLAN_OPEN_TEAMS=1` | Anonymous team creation for scripts and local tests. |
| GET, PUT | `/api/plan` | agent token | Read or replace the hosted BUILD.md (CLI `push` and `pull`). |
| POST | `/api/races` | agent token | Upload race results `{ results: RaceResult[] }` for the project's Scoreboard. |
| POST | `/api/plan-check` | agent token | Upload a `--check` report `{ repo, commit, summary, findings }`; returns `{ "stored": true }`, 401 for a bad token, 400 for a bad body. |
| GET | `/api/milestones` | agent token | Open milestones with `id`, `title` and `check` command as `{ "milestones": [...] }`. |
| POST | `/api/milestone-check` | agent token | CI reports `{ repo, commit, results: [{ milestone, passed, outputTail }] }`; refuses a repo mismatch or a commit not on the default branch when the App is installed; ignores milestones whose step PROGRESS.md in the repo doesn't show as done; stores the last failing output tail and ticks a milestone only when its check passed and Design items exist. |
| POST | `/api/check-report` | agent token | The stop hook reports `{ milestone, command, passed, outputTail? }` exactly like MCP `report_check`; shows on the project page as "agent says pass/fail" and never ticks a milestone. |
| GET | `/api/feedback` | none | Thumbs up or down on a drift comment (links in the PR comment). |

## GitHub
| Method | Path | Auth | What it does |
|---|---|---|---|
| POST | `/api/github` | `x-hub-signature-256` with `GITHUB_WEBHOOK_SECRET` | GitHub App webhook: installations, pull requests (drift check), merges (auto-log, and proposals when onplan's own AI is on), and `check_run`: when GitHub finishes the repo's `onplan plan check` or `onplan milestone checks` job, the App reads its annotations into the drift report or ticks milestones. Milestones only count from the default branch, the plan check only from a pull request of the repo itself. Needs no AI. |

| POST | `/api/coolify/[token]` | per-project URL token | Coolify deploy notification: marks repo state stale and refreshes from Coolify's API. Wrong token returns 404. |
| POST | `/api/mission/refresh` | session, same origin | Forces a fresh read of every project's repo state and deployments for the signed-in user, then redirects to `/mission`. |

## MCP and OAuth (Claude custom connector)
| Method | Path | Auth | What it does |
|---|---|---|---|
| GET, POST, DELETE | `/mcp` | agent token or OAuth bearer | Hosted MCP server: `get_plan` (starts with a work order), `log_change`, `raise_question`, `claim_milestone`, `report_check`. With an OAuth bearer also `start_plan`, `next_task`, `submit_result` and the prompt `plan_with_onplan` (docs/CONNECTOR.md). |
| GET | `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/mcp` | none | Protected-resource metadata. |
| GET | `/.well-known/oauth-authorization-server` | none | Authorization-server metadata. |
| POST | `/oauth/register` | none | Dynamic client registration. |
| GET, POST | `/oauth/authorize` | session | Consent screen; binds the connection to one project, or to a new one (`team_id=new`). |
| POST | `/oauth/token`, `/oauth/revoke` | client | PKCE token exchange, refresh, revoke. |

## Public pages and feeds
| Method | Path | Auth | What it does |
|---|---|---|---|
| GET | `/help` | none | How it works. |
| GET | `/t/[slug]` | none | Public team page. |
| GET | `/t/[slug]/feed.xml` | none | Atom feed of the agent log, drift flags and questions. |
| GET | `/demo` | none | Read-only demo project. |

## Rate limits
Sign-up, login and other abuse-prone routes use the in-memory limiter in `apps/web/lib/ratelimit.ts` (per IP or per account, fixed window). A limited request gets status 429.
