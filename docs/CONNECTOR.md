# Using Plumbline as a custom connector in Claude

Plumbline's hosted MCP server (`https://YOUR-DEPLOYMENT/mcp`) speaks the authentication Claude's custom connectors expect, so you add it by URL and log in. There is no token to paste.

## What the server implements

| Requirement | Where |
| --- | --- |
| Remote MCP over Streamable HTTP | `POST /mcp` |
| `401` with `WWW-Authenticate: Bearer resource_metadata="…"` when unauthenticated | `/mcp` |
| OAuth protected-resource metadata (RFC 9728) | `/.well-known/oauth-protected-resource` (and `/mcp` suffix form) |
| OAuth authorization-server metadata (RFC 8414) | `/.well-known/oauth-authorization-server` |
| Dynamic client registration (RFC 7591) | `POST /oauth/register` |
| Authorization code flow with **PKCE (S256)**, refresh tokens (rotating), revocation | `/oauth/authorize`, `/oauth/token`, `/oauth/revoke` |

Each connection is bound to **one project**: on the consent screen the user picks which of their projects to give the connector. Access tokens last 1 hour; refresh tokens 30 days and rotate on use.

## Before you start

1. A deployed Plumbline over **public HTTPS** (see [DEPLOY.md](DEPLOY.md)). Claude's servers make the connection, so `localhost` will not work. To try it from your machine, expose your local server through any HTTPS tunnel and set `PLUMBLINE_PUBLIC_URL` to the tunnel's URL.
2. Run `node scripts/check-live.mjs https://YOUR-DEPLOYMENT`. Every connector-related row should say PASS.
3. Sign up on your deployment and create a project (or open an existing one).

## Add it in Claude

> Menu names change; if yours differ, look for "Connectors" and "custom connector" in Claude's settings, and see Anthropic's current help pages for custom connectors.

1. In Claude (web, or the desktop app), open **Settings → Connectors → Add custom connector**.
2. Name: `Plumbline`. Remote MCP server URL: `https://YOUR-DEPLOYMENT/mcp`. Leave the advanced OAuth client fields empty; Plumbline supports dynamic registration, so Claude registers itself.
3. Click **Add**, then **Connect**. A Plumbline page opens: log in, pick the project, click **Allow**.
4. In a chat, enable the Plumbline connector and ask: *"Get the plan and tell me what to work on next."* Claude calls `get_plan`.

On Team and Enterprise plans an organization owner adds the connector once under the organization's connector settings; members then connect individually and each picks their own project.

### Claude Code

```bash
claude mcp add --transport http plumbline https://YOUR-DEPLOYMENT/mcp
# then inside Claude Code run /mcp and choose "Authenticate" for plumbline
```

Or skip OAuth with a project agent token (shown once when you create the project): add `--header "Authorization: Bearer plm_..."`.

## What the connector can do

`get_plan`, `log_change`, `raise_question` and `claim_milestone` for that one project. Nothing else: it cannot see your other projects, your account, or your repo.

## Revoking

Disconnect the connector in Claude, or rotate the project's agent token from the project page. Revoked or expired access tokens stop working immediately.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Claude can't connect at all | The URL isn't public HTTPS, or `PLUMBLINE_PUBLIC_URL` is wrong so the metadata points somewhere else. Run `check-live.mjs`. |
| Login page loops | `PLUMBLINE_SESSION_SECRET` is unset or changes between restarts. |
| "Create a project first" on the consent screen | You have no project yet; create one, then reconnect. |
| Connected but `get_plan` says no BUILD.md | The project has no plan: generate one or save one on the project page. |
