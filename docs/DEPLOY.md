# Deploying Plumbline (hosted product)

You only need this to host the sign-up app, the shared team pages, the Claude connector, and the PR check. Local-only use (`plumbline-mcp`) needs none of it.

> Written without access to hosting, GitHub or Anthropic accounts. The code behind these steps is covered by tests and was run end to end through the real web server against **mock** GitHub and Anthropic servers (`GITHUB_API_URL` and `ANTHROPIC_BASE_URL` point it at them). The real services have not been called. After deploying, run `node scripts/check-live.mjs https://YOUR-DEPLOYMENT` and it will tell you what works and what is still missing.

## What needs which account

| You want | You need |
| --- | --- |
| Sign-up, projects, team pages, agent tokens, claims | A host (any Node 20+ host) and a Postgres database (`DATABASE_URL`) |
| Claude custom connector | The above on **public HTTPS**, and `PLUMBLINE_PUBLIC_URL` set to that URL |
| AI-written plans, merge proposals, PR drift checks | An **Anthropic API key** (`ANTHROPIC_API_KEY`) |
| PR check, merge logging, plan from a private repo | A **GitHub App** (id, private key, webhook secret) installed on the repo |
| Plan written back to the repo as a PR (optional) | The same App with **Contents: write** |

Nothing works without a database in production: the on-disk PGlite default is for local development.

## 1. Run it locally first

```bash
npm install && npm run build
PLUMBLINE_OPEN_TEAMS=1 npm run dev   # http://localhost:3000, data in .plumbline/data
```

Sign up at `/login?mode=signup`, create a project. Without `ANTHROPIC_API_KEY` you write the plan yourself on the project page.

## 2. Host it

On Vercel: import the repo, set **Root Directory** to `apps/web` and enable "Include source files outside of the Root Directory". Install command `cd ../.. && npm ci`; build command `cd ../.. && npm run build:web`. Add a free Postgres (Neon or Supabase) and set the variables below. Tables are created on first request.

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string |
| `PLUMBLINE_SESSION_SECRET` | yes | 16+ random characters (`openssl rand -hex 24`). Signs login cookies. |
| `PLUMBLINE_PUBLIC_URL` | yes | e.g. `https://plumbline.example.com`, no trailing slash |
| `ANTHROPIC_API_KEY` | for AI features | `PLUMBLINE_MODEL` / `PLUMBLINE_DRIFT_MODEL` pick the model (default `claude-haiku-5-5`) |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` | for the PR check | private key PEM; `\n` escapes are accepted |
| `PLUMBLINE_ADMIN_TOKEN` | optional | enables `GET /api/metrics` |
| `PLUMBLINE_OPEN_TEAMS` | no | `1` allows anonymous `POST /api/teams` (scripts, local testing). Leave unset in production. |

## 3. Register the GitHub App

1. GitHub → Settings → Developer settings → GitHub Apps → New. Use `github-app-manifest.json` as a guide.
2. Permissions: **Contents: read**, **Pull requests: write**, Metadata: read. Event: **Pull request**. Webhook URL: `https://YOUR-DEPLOYMENT/api/github`.
3. Generate a webhook secret and a private key; set the three `GITHUB_*` variables.
4. Install the App on your repo, and link that repo (`owner/name`) on the project page. One repo can belong to one project.
5. Optional write-back: add **Contents: write** to the App, then turn on "write the plan back" on the project page. Plumbline opens a PR; it never pushes to your default branch.

Tune the PR check before trusting it: `ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs`.

## 4. Connect Claude

Follow [CONNECTOR.md](CONNECTOR.md).

## What a PR does once it is live

- **Opened or updated:** checked against the plan on the base branch; a comment only if confident and citing a real decision. Advisory, never blocking.
- **Merged:** logged to the agent log automatically; the model may propose marking a milestone done, recording a decision, or raising a question. Nothing is applied until a project member clicks Apply.

## Cost

Each checked PR and each merge is one small-model call on a capped diff (about 24k characters); trivial changes (docs, lockfiles, tiny diffs) make no call. Plan generation is one call, two if the first answer fails validation.

## Teammates, feed, AI review

- **Invites:** the project owner makes a one-time link (valid 7 days) on the project page. Teammates sign up or log in, then join. Removing a member also revokes their Claude connector access to that project.
- **Feed:** every project has a public Atom feed at `/t/<slug>/feed.xml` (agent log, drift flags, questions). It is the only notification channel; there is no email service.
- **Install link:** set `GITHUB_APP_SLUG` to your App's slug and the project page links straight to the App install page.
- **Known limits:** no email verification or password reset (needs a mail service). Accounts are email + password only. Delete is permanent.
- **End-to-end check:** `npm run build:web && npm run e2e` runs the whole product against mock GitHub and Anthropic servers (sign-up, AI plan, Claude connector OAuth, claims, merge proposals, review, invites, delete).

## Sign in with GitHub, quick start, digest, demo

- **Sign in with GitHub** uses the same GitHub App. In the App's settings: copy the **Client ID**, generate a **client secret**, add the callback URL `https://YOUR-HOST/api/auth/github/callback`, and (to let anyone but you sign in or install it) make the App **public**. Optionally grant **Account permissions → Email addresses: Read-only**; without it people get a private GitHub address instead of their real one. Set `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET`, and the login page shows "Continue with GitHub". Email sign-up stays as a backup. A verified GitHub email that matches an existing account signs into that account.
- **Quick start:** signed-in people pick a repo (the ones where the App is installed and they have access, or any public repo by name). Plumbline creates the project, has the AI write the plan from the repo, and checks the latest few pull requests against it (the first drift report; stored privately, nothing is commented on GitHub). Needs `ANTHROPIC_API_KEY`.
- **Daily digest:** each project can paste a Slack incoming-webhook URL and/or tick "email everyone". Run `curl -X POST -H "Authorization: Bearer $PLUMBLINE_ADMIN_TOKEN" https://YOUR-HOST/api/digest` once a day from any scheduler (cron, a GitHub Actions schedule, your host's cron). Each project is sent at most once per 20 hours and only when something moved, drifted or is waiting. Email needs `RESEND_API_KEY` and `DIGEST_FROM` (a sender you have verified with Resend).
- **Demo:** `/demo` is a public, read-only sample project that refreshes itself. Nobody owns it and its token does not exist, so it cannot be edited from outside.
- **Agents:** the project page shows MCP config for Cursor, Copilot (VS Code) and Codex. `plumbline-mcp sync-agents` writes each agent's instruction file from one source: whichever of `CLAUDE.md` or `AGENTS.md` the repo already has, with `.github/copilot-instructions.md` and `.cursor/rules/plumbline.mdc` generated from it. `plumbline-mcp connect` writes the MCP config files.
