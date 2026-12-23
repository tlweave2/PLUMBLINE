# Deploying onplan on Coolify (https://onplan.dev)

The short checklist for Coolify settings is [COOLIFY.md](COOLIFY.md).

This is the click-by-click guide for production: Coolify on Tim's Contabo VPS, the app at https://onplan.dev, and a Postgres 18 resource in the same Coolify project. The plan (SPEC.md D-O4, DEC-13, DEC-81) uses Coolify's Railpack build with `npm ci`, `npm run build:web` and `npm run start -w apps/web`; there is no Dockerfile.

Nothing in this file contains real secrets. Put every value in Coolify's Environment Variables screen, never in the repo.

Variable names use the `ONPLAN_` prefix. The old `PLUMBLINE_` names are still read as a fallback for now, with a one-line warning in the log; rename them in Coolify when convenient.

## What you need

- A Contabo VPS with Coolify installed and ports 80 and 443 reachable from the internet.
- The GitHub repo `tlweave2/PLUMBLINE` and the branch to deploy (`claude/overnight-build` now, or `main` after merge).
- The domain `onplan.dev` at your registrar.
- An Anthropic API key (Claude Sonnet 5.6 writes plans, Claude Haiku 5.5 runs outline checks) and a DeepSeek API key (second outline model). Both go in Coolify as environment variables: `ANTHROPIC_API_KEY` and `DEEPSEEK_API_KEY`.
- Optional: a Resend API key and verified sender for email digests.

## How the server runs

- Install: `npm ci` in the repo root.
- Build: `npm run build:web` (builds `packages/core`, `packages/mcp`, `packages/server`, `packages/planner` and then `apps/web`).
- Start: `npm run start -w apps/web` (Next.js `next start`), listening on the `PORT` environment variable (Coolify sets `PORT=3000` for the app; Next.js reads it directly).
- Database: `DATABASE_URL` points at Coolify's Postgres resource. Tables are created and updated on server start by `apps/web/instrumentation.ts` (it calls `migrate` in `packages/server/src/db.ts`, which only uses `create table if not exists` and `alter table ... add column if not exists`).
- Health: `GET /health` opens the database, returns `{"status":"ok","ok":true,...}` with status 200, and returns 503 if the database cannot be reached. Both `/health` and `/api/health` list which features are configured (`database`, `ai`, `secondModel`, `githubApp`, `githubSignIn`, `sessionSecret`, `publicUrl`, `adminToken`, `commit`: booleans and labels only, never values).

## 1. DNS records at the registrar

Add these at the registrar for `onplan.dev` (TTL 300, or the registrar's default):

| Type | Name | Value | Purpose |
| --- | --- | --- | --- |
| A | `@` | IPv4 address of the Contabo VPS | `onplan.dev` points at Coolify |
| CNAME | `www` | `onplan.dev` | `www.onplan.dev` follows the apex (or add a second A record to the same IPv4) |
| AAAA | `@` | IPv6 address of the VPS, only if the VPS has one | optional IPv6 |

Wait until `dig +short onplan.dev` (or `nslookup onplan.dev`) returns the VPS address before requesting HTTPS. Coolify's Traefik proxy gets and renews the Let's Encrypt certificate automatically once the domain resolves to the server.

## 2. Create the Postgres resource in Coolify

1. Open Coolify at `http://VPS-IP:8000` (or your Coolify URL) and sign in.
2. Open the project for onplan (create one named `onplan` if needed).
3. Click **+ New Resource** → **Database** → **PostgreSQL**.
4. Set **Name** to `onplan-postgres`, **PostgreSQL Version** to `18`, and leave the default database/user or set them (for example database `onplan`, user `onplan`).
5. Click **Deploy**. Wait for the resource to show as running.
6. Open the database resource → **General** and copy the **Internal Database URL** (it looks like `postgres://USER:PASSWORD@onplan-postgres:5432/onplan?sslmode=disable` or uses the container name shown in Coolify). You will paste it as `DATABASE_URL` on the app.
7. On the database's **Backups** tab, turn on a scheduled backup (for example daily, keep 7). Tim should confirm backups are on before real users arrive.

The app and the database share the Coolify project network, so the app connects with the internal URL; the database port is not published publicly.

## 3. Create the app in Coolify

1. In the same Coolify project, click **+ New Resource** → **Application**.
2. Choose **Public Repository** (or **Private Repository** with your GitHub App) and enter `https://github.com/tlweave2/PLUMBLINE` (repo `tlweave2/PLUMBLINE`).
3. Branch: `claude/overnight-build` for now; switch to `main` after PR #3 is merged.
4. Build Pack: **Railpack** (the plan's choice, D-O4). If your Coolify version shows only **Nixpacks**, that works too: use the same three commands below and leave the Dockerfile field empty.
5. **Base Directory**: `/` (the repo root; the app is in the `apps/web` workspace).
6. Under **Build** set:
   - Install Command: `npm ci`
   - Build Command: `npm run build:web`
   - Start Command: `npm run start -w apps/web`
7. Under **Network** set **Ports Exposes** to `3000` (Coolify injects `PORT=3000`; Next.js listens on `PORT`).
8. Under **Health Checks** set **Health Check Path** to `/health`, port `3000`, and a start period of at least 60 seconds (the first build and database migration take a moment).
9. Leave **Watch Paths** empty so every push deploys, and set **Restart Policy** to `unless-stopped`.
10. Click **Save**. Do not deploy yet; set the environment variables and domain first (steps 4 and 5).

## 4. Set environment variables in Coolify

Open the app → **Configuration** → **Environment Variables** → **Add Environment Variable** (or paste the block below in **Developer view** and replace every value). Every variable in `.env.example` is listed here; no real values are in the repo.

Required for production:

| Variable | Value / where it comes from |
| --- | --- |
| `DATABASE_URL` | The **Internal Database URL** copied from the `onplan-postgres` resource in step 2 |
| `ONPLAN_SESSION_SECRET` | Generate once with `openssl rand -hex 24` (or `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`); signs login cookies and OAuth state |
| `ONPLAN_PUBLIC_URL` | `https://onplan.dev` (no trailing slash); used in links, OAuth metadata and the connector |
| `ANTHROPIC_API_KEY` | Anthropic Console → API keys; used for plan drafting, PR drift checks and merge proposals |
| `DEEPSEEK_API_KEY` | DeepSeek console → API keys; used for the second outline model in the planning engine |
| `ONPLAN_MODEL` | `claude-haiku-5-5` (small model for the first pass and PR checks) |
| `ONPLAN_PLAN_MODEL` | `claude-sonnet-5-6` (model that writes and checks plans, Q6) |
| `ONPLAN_SECOND_BASE_URL` | `https://api.deepseek.com/anthropic` (second outline model endpoint, Q7) |
| `ONPLAN_SECOND_API_KEY` | The same DeepSeek key as `DEEPSEEK_API_KEY` |
| `ONPLAN_SECOND_MODEL` | `deepseek-chat` |
| `ONPLAN_PLAN_MAX_ROUNDS` | Optional; maximum outline rounds for one website plan run (default 4) |
| `ONPLAN_PLAN_RUN_BUDGET_USD` | Optional; AI spend limit for one website plan run in US dollars (default 20) |
| `ONPLAN_PROJECT_BUDGET_USD` | Optional; monthly AI spend limit per project in US dollars (default 25) |
| `ONPLAN_PRICES` | Optional JSON price overrides per million tokens per model |
| `GITHUB_APP_ID` | GitHub App settings → About → App ID (step 6) |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App settings → Private keys → Generate; paste the PEM with literal `\n` for newlines if Coolify's field is single-line |
| `GITHUB_WEBHOOK_SECRET` | A random hex string you make up and paste in the App's webhook settings (step 6) |
| `GITHUB_APP_CLIENT_ID` | GitHub App settings → OAuth credentials → Client ID |
| `GITHUB_APP_CLIENT_SECRET` | GitHub App settings → OAuth credentials → Generate client secret |
| `GITHUB_APP_SLUG` | The App's URL slug (for example `onplan`) used for install links |

Set these when you need the feature:

| Variable | Value / notes |
| --- | --- |
| `NODE_ENV` | `production` (Coolify usually sets this itself) |
| `PORT` | `3000` (Coolify sets it; the app reads it) |
| `HOSTNAME` | Leave unset unless the host needs a bind address |
| `SOURCE_COMMIT` | Set by Coolify at build time; leave empty locally. Shown by `/api/health` |
| `ONPLAN_DATA_DIR` | Only for local PGlite without `DATABASE_URL`; leave unset in production |
| `ONPLAN_OPEN_TEAMS` | Leave unset in production; `1` allows anonymous `POST /api/teams` for scripts and local testing |
| `ONPLAN_DRIFT_MODEL` | Optional; defaults to `ONPLAN_MODEL` |
| `GITHUB_API_URL` | Optional override (GitHub Enterprise or local mocks); leave unset for github.com |
| `GITHUB_WEB_URL` | Optional override for GitHub's web base (testing only); leave unset |
| `ANTHROPIC_BASE_URL` | Optional override for Anthropic's API base (proxies or local mocks); leave unset |
| `RESEND_API_KEY` | Resend API key for email digests; leave unset to disable email |
| `DIGEST_FROM` | Verified sender for digest email (for example `onplan <digest@onplan.dev>`) |
| `RESEND_API_URL` | Optional Resend API base override (testing only) |
| `ONPLAN_DIGEST_ALLOW` | Optional comma-separated extra webhook prefixes for digests |
| `ONPLAN_ADMIN_TOKEN` | Random hex token; enables `GET /api/metrics` and `POST /api/digest` with `Authorization: Bearer <token>` |

CLI-only variables (not read by the server; keep them in your own shell or a local `.env`):

| Variable | Notes |
| --- | --- |
| `ONPLAN_URL` | Hosted app URL, for example `https://onplan.dev`, for `onplan-mcp` push and pull |
| `ONPLAN_TOKEN` | A project's agent token; also use it as the `ONPLAN_TOKEN` secret in the repo's GitHub Actions for the `--check` Action |
| `ONPLAN_AUTHOR` | Name to log entries under (default: git user.name) |
| `ONPLAN_FILE` | Path to BUILD.md when it is not found automatically |

Click **Save**. Coolify redeploys when environment variables change.

## 5. Set the domain and HTTPS

1. On the app → **Configuration** → **Domains**, enter `https://onplan.dev` and add it. Add `https://www.onplan.dev` too if you want the www host to answer.
2. Save. Coolify's proxy (Traefik) requests a Let's Encrypt certificate for the domain. If DNS is still propagating, wait for step 1 and click **Redeploy**.
3. Under **Configuration** → **General**, set **Direction** to `https://onplan.dev` if Coolify asks which URL to use.
4. Make sure the VPS firewall allows inbound TCP 80 and 443 (Coolify's installer normally opens them).

## 6. GitHub App setup (connector, PR check and sign-in)

1. GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**. Use `github-app-manifest.json` as a guide.
2. **Homepage URL**: `https://onplan.dev`.
3. **Callback URL** (for "Continue with GitHub" sign-in): `https://onplan.dev/api/auth/github/callback`.
4. **Webhook URL**: `https://onplan.dev/api/github`. Create a random **Webhook secret** and copy it to `GITHUB_WEBHOOK_SECRET`.
5. **Permissions**: Repository permissions → **Contents: Write**, **Pull requests: Write**, **Workflows: Write**, **Metadata: Read**. The App must be **public** so any GitHub user can install it.
6. **Subscribe to events**: **Pull request**, **Push** and **Installation repositories**.

An App that already exists needs these permissions changed in its GitHub settings, and each existing installation has to accept the new permissions before plan PRs and fixes work.

For the Repo step (making a private repo for a new project) three more are needed. Only the first can be set in the manifest; tick the other two by hand in the App's settings under **Permissions & events**:

| Where | Permission | Access | What it's for |
|---|---|---|---|
| Repository permissions | Secrets | Read and write | Stores the agent token as the repo's `ONPLAN_TOKEN` secret |
| Repository permissions, or Account permissions if GitHub lists it there | Repository creation | Read and write | Makes the private repo with the person's own sign-in |
| Account permissions | GitHub App installation repository access | Read and write | Adds the new repo to the person's App installation |

After changing an App that already exists, its owner opens GitHub, Settings, Applications, Installed GitHub Apps, onplan, and accepts the new permissions. People who signed in with GitHub before should sign in again. Without these permissions nothing breaks: onplan says what GitHub refused, offers to create the repo on GitHub instead, and shows the secret as one step to do by hand.
7. Click **Create GitHub App**. Copy the **App ID** to `GITHUB_APP_ID`. Generate a **Private key** and paste it into `GITHUB_APP_PRIVATE_KEY` (with literal `\n` if needed). Copy the **Client ID** and generate a **Client secret** for `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET`. Copy the App's URL slug into `GITHUB_APP_SLUG`.
8. In the App → **Install App**, install it on `tlweave2/PLUMBLINE` (and any repo you want onplan to read). Then link the repo (`owner/name`) on the project page in onplan.
9. Save and redeploy the app in Coolify so the new environment variables take effect.
10. **Claude connector**: follow [CONNECTOR.md](CONNECTOR.md). The connector URL is `https://onplan.dev/mcp`; it needs `ONPLAN_PUBLIC_URL`, `ONPLAN_SESSION_SECRET`, the GitHub OAuth variables and HTTPS. Claude Code pulls the next step from the locked plan through this connector.
11. **`--check` GitHub Action**: the plan lock pull request adds `.github/workflows/onplan.yml` for you (copy of `templates/agent-files/files/plan-check.yml.tmpl`). With the App's Secrets permission onplan also stores the agent token as the `ONPLAN_TOKEN` Actions secret. Without it, add a GitHub Actions repository secret named `ONPLAN_TOKEN` holding that project's agent token; the project page shows this step with a link to the repo's Actions secrets page until the first plan-check report arrives. The workflow runs `npm run plan -- --check` on every pull request and posts drift to `POST /api/plan-check` on the site. It checks out the tool at `${{ vars.ONPLAN_TOOL_REF }}` with a default of `main` and installs only `packages/core` and `packages/planner`. To pin it, set the repository variable `ONPLAN_TOOL_REF` to a tag or commit. The `milestone-checks` job checks out the repo and runs `npm ci` when there is a `package-lock.json`; other ecosystems' checks must install their own dependencies. A repo locked before this change keeps its old `.github/workflows/onplan.yml` until you copy the new one in.

Tune the PR check before trusting it: `ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs`.

## 7. Deploy and check it is live

1. Click **Deploy** on the app. Watch the deployment logs: install `npm ci`, build `npm run build:web`, start `npm run start -w apps/web`. The server logs show Next.js listening on `PORT` and the startup migration creates the tables.
2. From your machine run:

```bash
curl -fsS https://onplan.dev/health
# {"status":"ok","ok":true}

curl -fsS https://onplan.dev/api/health
# {"ok":true,"database":"postgres","sessionSecret":true,"publicUrl":true,"anthropicKey":true,"githubApp":true,"adminToken":...}

node scripts/check-live.mjs https://onplan.dev
```

3. Open https://onplan.dev/login?mode=signup, sign up, create a project, and connect Claude (docs/CONNECTOR.md). `scripts/check-live.mjs` prints PASS/TODO lines and tells you which account or key is still missing.
4. To prove the same start path locally without Docker (Docker is not installed on this machine), run:

```bash
npm run build:web
PORT=3000 npm run start -w apps/web
curl -fsS http://localhost:3000/health
```

Without `DATABASE_URL` this uses the local PGlite database; to test Postgres locally set `DATABASE_URL=postgres://...` before starting. The app listens on `PORT` either way.

## Troubleshooting

- **502 or certificate error right after deploy:** DNS still points elsewhere or ports 80/443 are closed. Check `dig +short onplan.dev` and the Coolify proxy logs, then redeploy.
- **`/health` returns 503:** the app cannot reach Postgres. Check `DATABASE_URL` is the internal URL and the database resource is running. `sslmode=disable` is expected on the internal network; external Postgres URLs usually need `sslmode=require`.
- **Login cookies fail or OAuth rejects:** `ONPLAN_SESSION_SECRET` is unset or `ONPLAN_PUBLIC_URL` has a trailing slash or wrong scheme. Both must be set in Coolify.
- **Build runs out of memory:** build with `NODE_OPTIONS=--max-old-space-size=4096 npm run build:web` in the Build Command; the Contabo VPS has enough RAM for this normally.
- **Migrations did not run:** check the app logs for `instrumentation` startup errors; `GET /health` also triggers the same open-and-migrate path and returns 503 with the error message if the database is unreachable.

## Rollback

In Coolify, open the app → **Deployments** → pick the previous successful deployment → **Redeploy**. Database changes are additive (`create table if not exists`, `alter table ... add column if not exists`), so an older app version still runs against the newer schema.

## Live model length test

The planner has a real-model test that runs a tiny idea ("a command-line tool that counts words in a file") through intent and draft with the default models and asserts no `max_tokens` error, valid JSON, every required slot filled and a cost under $1. It is skipped by default so CI and `npm test` stay offline. To run it with a real key:

```bash
ONPLAN_LIVE_TEST=1 ANTHROPIC_API_KEY=... npm test -w packages/planner
```

It uses the same default model config as `npm run plan` (Claude Sonnet 5.6 writes, Claude Haiku 5.5 outlines) and prints the run's cost.
