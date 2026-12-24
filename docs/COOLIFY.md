# Coolify setup for onplan (https://onplan.dev)

Everything Tim must do in Coolify, in the order he does it. No real values belong in this file.

Variable names use the `ONPLAN_` prefix. The old `PLUMBLINE_` names are still read as a fallback for now, with a one-line warning in the log; rename them in Coolify when convenient.

## What's already set up

- Coolify on Tim's Contabo VPS, one Coolify project holding the Next.js app and a Postgres 18 resource.
- Domains: https://onplan.dev and https://www.onplan.dev.
- Railpack build with `npm ci`, `npm run build:web` and `npm run start -w apps/web`, port 3000, branch `main`.
- `DATABASE_URL` set to the Postgres resource's internal URL, `ONPLAN_PUBLIC_URL=https://onplan.dev`, and `ONPLAN_MODEL` are already set.

## Fill in the empty variables

| Variable | Required or optional | Where the value comes from |
| --- | --- | --- |
| `DATABASE_URL` | required | The Postgres resource's internal database URL in Coolify |
| `ONPLAN_DATA_DIR` | optional | Leave unset in production; local PGlite folder when `DATABASE_URL` is unset |
| `ONPLAN_CATALOG` | optional | Leave unset; the requirements catalog loads into Postgres on start. `off` skips it |
| `ONPLAN_CATALOG_DIR` | optional | Leave unset; folder of the catalog SQL files when not `catalog/db` |
| `NODE_ENV` | optional | `production`; Coolify usually sets it |
| `PORT` | optional | `3000`; Coolify sets it for the app |
| `HOSTNAME` | optional | Leave unset unless the host needs a bind address |
| `SOURCE_COMMIT` | optional | Set by Coolify at build time; leave empty locally |
| `ONPLAN_PUBLIC_URL` | required | `https://onplan.dev` (no trailing slash) |
| `ONPLAN_SESSION_SECRET` | required | Generate once with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ONPLAN_OPEN_TEAMS` | optional | Leave unset in production; `1` allows anonymous `POST /api/teams` for scripts and local tests |
| `PLAN_WITH_SERVER_AI` | optional | `true` lets onplan plan and check pull requests with its own AI, at your cost; needs `ANTHROPIC_API_KEY`. Leave unset and people plan with their own AI |
| `ANTHROPIC_API_KEY` | optional | Anthropic Console → API keys; used only when `PLAN_WITH_SERVER_AI` is `true` |
| `DEEPSEEK_API_KEY` | optional | DeepSeek console → API keys; second outline model |
| `ONPLAN_MODEL` | optional | Small Claude model for the first pass and PR checks, e.g. `claude-haiku-5-5` |
| `ONPLAN_PLAN_MODEL` | optional | Model that writes and checks plans (Q6), e.g. `claude-sonnet-5-6` |
| `ONPLAN_DRIFT_MODEL` | optional | PR drift model; defaults to `ONPLAN_MODEL` |
| `ONPLAN_SECOND_BASE_URL` | optional | Second outline model endpoint, e.g. `https://api.deepseek.com/anthropic` (Q7) |
| `ONPLAN_SECOND_API_KEY` | optional | API key for the second outline endpoint (the DeepSeek key) |
| `ONPLAN_SECOND_MODEL` | optional | Model name for the second outline endpoint, e.g. `deepseek-chat` |
| `ONPLAN_PLAN_MAX_ROUNDS` | optional | Maximum outline rounds for one website plan run (default 2) |
| `ONPLAN_PLAN_RUN_BUDGET_USD` | optional | AI spend limit for one website plan run in US dollars (default 20) |
| `ONPLAN_PROJECT_BUDGET_USD` | optional | Monthly AI spend limit per project in US dollars (default 25) |
| `ONPLAN_PRICES` | optional | JSON overrides for USD per million tokens per model |
| `GITHUB_APP_ID` | required for GitHub features | GitHub App settings → About → App ID |
| `GITHUB_WEBHOOK_SECRET` | required for GitHub features | A random hex string you make up and paste in the App's webhook settings |
| `GITHUB_APP_PRIVATE_KEY` | required for GitHub features | GitHub App → Private keys → Generate; paste the PEM with literal `\n` if needed |
| `GITHUB_APP_SLUG` | optional | The App's URL slug used for install links |
| `GITHUB_APP_CLIENT_ID` | required for GitHub sign-in | GitHub App → OAuth credentials → Client ID |
| `GITHUB_APP_CLIENT_SECRET` | required for GitHub sign-in | GitHub App → OAuth credentials → Client secret |
| `GITHUB_API_URL` | optional | Override GitHub's API base URL (GitHub Enterprise or local mocks) |
| `GITHUB_WEB_URL` | optional | Override GitHub's web base URL (testing only) |
| `ANTHROPIC_BASE_URL` | optional | Override Anthropic's API base URL (proxies or local mocks) |
| `RESEND_API_KEY` | optional | Resend API key for email digests |
| `DIGEST_FROM` | optional | Verified sender for digest email, e.g. `onplan <digest@onplan.dev>` |
| `RESEND_API_URL` | optional | Override Resend's API base URL (testing only) |
| `ONPLAN_DIGEST_ALLOW` | optional | Extra webhook URL prefixes to allow for digest posts, comma separated |
| `ONPLAN_ADMIN_TOKEN` | required for admin routes | Random hex string; enables `GET /api/metrics` and `POST /api/digest` |
| `ONPLAN_URL` | CLI only | Hosted app URL for push and pull, e.g. `https://onplan.dev` |
| `ONPLAN_TOKEN` | CLI only | Project agent token for push, pull, race upload and the `--check` Action secret |
| `ONPLAN_AUTHOR` | CLI only | Name to log entries under (default: git user.name) |
| `ONPLAN_FILE` | CLI only | Path to BUILD.md when it is not found automatically |

Generate random values with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` once for each secret.

## Reading the log
Every failed action writes a line. Search the app's log in Coolify for:

- `[form]`: one line per form post, with the route, whether a session was found, whether the same-origin check passed, and what the person was told. `session=no` right after a login points at a cookie or address problem; `same_origin=no` shows the Origin and Host that didn't match.
- `[error]`: an unexpected crash inside a form, with its stack.
- `[job]`: an AI job that failed. `[mission]`: GitHub or Coolify could not be read. `[db]`: the database could not be opened. `[github]`: whether the GitHub App was connected to a repo someone just added (`linked`, `not installed`, or `not verified` when their GitHub sign-in can't push to it).

A variable left blank in Coolify counts as unset and uses its default.

## GitHub App

- **Webhook URL:** `https://onplan.dev/api/github`
- **Callback URL:** `https://onplan.dev/api/auth/github/callback`
- **Repository permissions:** Contents read and write, Pull requests read and write, Workflows read and write, Secrets read and write, Checks read, Metadata read.
- **For the Repo step:** Repository creation read and write, GitHub App installation repository access read and write. Tick these by hand; the owner then accepts them on the installation (docs/DEPLOY.md, section 6).
- **Events:** Pull request, Push, Installation.
- Install the App on `tlweave2/PLUMBLINE` and any repo you want onplan to read.

## Source commit

`SOURCE_COMMIT` is set by Coolify at build time when the build source supports it; leave it empty locally. `GET /api/health` shows the first 40 characters, or `"unknown"` when it is unset.

## Daily digest

Create a Coolify scheduled task running once a day at 14:00 UTC:

```bash
curl -X POST -H "Authorization: Bearer $ONPLAN_ADMIN_TOKEN" https://onplan.dev/api/digest
```

## Coolify API token and notifications

For mission control (DEC-42 and DEC-43), create a Coolify API token with read access to applications and deployments. In the project's Settings, save the Coolify URL, token and application UUID; the token is stored sealed with the session secret. Copy the notification URL shown there into the Coolify application's webhook/notification settings. The URL token authenticates the notification; the body is never trusted for data.

## Backups

Turn on Coolify's scheduled Postgres backups (for example daily, keep 7) before real users arrive.

## Checks after deploying

```bash
node scripts/check-live.mjs https://onplan.dev
node scripts/live-smoke.mjs https://onplan.dev
ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs
```

`live-smoke.mjs` and `drift-eval.mjs` need the deployment live and a real key in your shell; no real key belongs in the repo.

## GitHub Actions workflow variables

These are not server variables; the `plan-check` and `milestone-checks` workflow jobs read them in the user's repo:

| Variable | Source | Notes |
| --- | --- | --- |
| `ONPLAN_API_URL` | repo variable | Base URL to post results to; defaults to `https://onplan.dev` |
| `GITHUB_REPOSITORY` | GitHub Actions | Set automatically |
| `GITHUB_SHA` | GitHub Actions | Set automatically |
| `ONPLAN_STOP_TIMEOUT_MS` | stop hook env | Override the 9 minute check timeout in milliseconds (tests only) |
| `ONPLAN_STOP_HOOK` | stop hook env | Set to `off` to turn off the Stop hook |
