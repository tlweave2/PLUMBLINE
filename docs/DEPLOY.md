# Deploying Plumbline

You only need this if you host the shared team page, the remote MCP server and the PR drift check. Local-only use (`plumbline-mcp`) needs none of it.

> Written without access to a hosting, GitHub or Anthropic account. The code behind these steps (database, MCP over HTTP, webhook handling, PR comments) is covered by tests and was run through the real web server against **mock** GitHub and Anthropic servers (`GITHUB_API_URL` and `ANTHROPIC_BASE_URL` point it at them). The real services themselves have not been called.

## 1. Run it locally first (2 minutes)

```bash
npm install && npm run build
npm run dev          # http://localhost:3000, data in .plumbline/data (PGlite)
```

Create a team on the home page, copy the command it shows into Claude Code, and run `plumbline-mcp push`.

## 2. Host it

Any host that runs Node 20+ works. On Vercel:

1. Import the GitHub repo. Set **Root Directory** to `apps/web` and enable "Include source files outside of the Root Directory".
2. Install command: `cd ../.. && npm ci`. Build command: `cd ../.. && npm run build:web`.
3. Add a free Postgres (Neon or Supabase) and set `DATABASE_URL`. Tables are created on first request.
4. Set `PLUMBLINE_PUBLIC_URL` to your deployment URL.

## 3. Turn on the drift check

1. GitHub → Settings → Developer settings → GitHub Apps → New. Use `github-app-manifest.json` as a guide: permissions are **Contents: read** and **Pull requests: write**, event **Pull request**, webhook URL `https://YOUR-DEPLOYMENT/api/github`.
2. Generate a webhook secret and a private key. Set `GITHUB_APP_ID`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_PRIVATE_KEY`, and `ANTHROPIC_API_KEY` on the host.
3. Install the app on your repo. When creating your team, enter the repo as `owner/name` so PRs map to the team.
4. Test the prompt first: `ANTHROPIC_API_KEY=... node scripts/drift-eval.mjs`.

Plumbline asks for contents read and pull request write only, and says so on the install page.

## Cost

Each checked PR is one small-model call on a capped diff (about 24k characters at most), and trivial PRs (docs, lockfiles, tiny changes) make no call.
