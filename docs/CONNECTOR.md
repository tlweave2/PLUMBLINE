# Using onplan as a custom connector in Claude

onplan's hosted MCP server (`https://YOUR-DEPLOYMENT/mcp`) speaks the authentication Claude's custom connectors expect, so you add it by URL and log in. There is no token to paste. Your AI can plan a build with it from the idea on, using the AI plan you already have; onplan makes no AI calls.

## What the server implements

| Requirement | Where |
| --- | --- |
| Remote MCP over Streamable HTTP | `POST /mcp` |
| `401` with `WWW-Authenticate: Bearer resource_metadata="…"` when unauthenticated | `/mcp` |
| OAuth protected-resource metadata (RFC 9728) | `/.well-known/oauth-protected-resource` (and `/mcp` suffix form) |
| OAuth authorization-server metadata (RFC 8414) | `/.well-known/oauth-authorization-server` |
| Dynamic client registration (RFC 7591) | `POST /oauth/register` |
| Authorization code flow with **PKCE (S256)**, refresh tokens (rotating), revocation | `/oauth/authorize`, `/oauth/token`, `/oauth/revoke` |

Each connection is bound to **one project**: on the consent screen the user picks which of their projects to give the connector, or **A new project** to plan something new. If the user later asks to plan another build, `start_plan` with `new_project` makes a project and moves this connection to it. Access tokens last 1 hour; refresh tokens 30 days and rotate on use.

## Before you start

1. A deployed onplan over **public HTTPS** (see [DEPLOY.md](DEPLOY.md)). Claude's servers make the connection, so `localhost` will not work. To try it from your machine, expose your local server through any HTTPS tunnel and set `ONPLAN_PUBLIC_URL` to the tunnel's URL.
2. Run `node scripts/check-live.mjs https://YOUR-DEPLOYMENT`. Every connector-related row should say PASS.
3. Sign up on your deployment. You don't need a project yet.

## Add it in Claude

> Menu names change; if yours differ, look for "Connectors" and "custom connector" in Claude's settings, and see Anthropic's current help pages for custom connectors.

1. In Claude (web, or the desktop app), open **Settings → Connectors → Add custom connector**.
2. Name: `onplan`. Remote MCP server URL: `https://YOUR-DEPLOYMENT/mcp`. Leave the advanced OAuth client fields empty; onplan supports dynamic registration, so Claude registers itself.
3. Click **Add**, then **Connect**. A onplan page opens: log in, pick the project or **A new project**, click **Allow**.
4. In a chat, enable the onplan connector and say *"Plan with onplan: a to-do app for students who forget homework."* The connector also offers this as a prompt named **Plan with onplan**. Later, *"Get the plan and tell me what to work on next"* calls `get_plan`.

On Team and Enterprise plans an organization owner adds the connector once under the organization's connector settings; members then connect individually and each picks their own project.

### Claude Code

```bash
claude mcp add --transport http onplan https://YOUR-DEPLOYMENT/mcp
# then inside Claude Code run /mcp and choose "Authenticate" for onplan
```

Scripts that can't log in can use a project agent token from the project's Settings, **Advanced**. A token can't plan: planning needs a person who logged in.

## Planning tools

| Tool | What it does |
| --- | --- |
| `start_plan(idea, new_project?)` | Starts the plan from the idea and names the project. Refuses when the project already has a plan, unless `new_project` is true. |
| `next_task()` | One step: its id, full prompt, the catalog slots to fill, and the problems with the last answer. Or it says that the person must answer something (with the link), or that the plan is ready for the Repo step. |
| `submit_result(task_id, result)` | Checks the answer and moves on only when it passes. Otherwise it is an error that lists each problem, and the plan stays where it is. |

The steps are intent, draft, sort, revise, outline and preview, with the same prompts and checks as onplan's own planner: every catalog slot has an answer, no blanks are left, and a guess becomes a question. Questions about how it's built are decided in the plan. Questions only the person can answer go to the project page: Check, Choices and Look. An AI can't answer those through the connector.

Without a connector, the project page has the same prompts under **Plan with any AI**, to copy and paste.

## What else the connector can do

`get_plan`, `log_change`, `raise_question` and `report_check` for that one project. `get_plan` starts with a work order for the next milestone (its Design items, check, cited decisions, out of scope and rules). `report_check` records an agent-reported result for the project page; it never ticks a milestone (only CI does). Nothing else: it cannot see your other projects or your account.

## Stop hook

The plan lock pull request adds `.claude/hooks/onplan-stop.mjs` and a Stop hook in `.claude/settings.json` (and `.cursor/hooks.json` for Cursor). When the agent tries to finish, it runs the current milestone's check (picked from `.onplan/current-milestone`, then the branch name, then the first open milestone with a runnable check, skipping milestones already done on the default branch) and blocks the stop while the check fails, showing the last output. It also re-runs the checks of milestones already merged, so new work can't quietly break them. It stops blocking after 3 tries so a person can look. Turn it off with `ONPLAN_STOP_HOOK=off` in the environment, or delete the hook entry from `.claude/settings.json` (or `.cursor/hooks.json`), or create `.onplan/stop-hook-off` in the repo.

## Revoking

Disconnect the connector in Claude, or rotate the project's agent token in the project's Settings. Revoked or expired access tokens stop working immediately.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Claude can't connect at all | The URL isn't public HTTPS, or `ONPLAN_PUBLIC_URL` is wrong so the metadata points somewhere else. Run `check-live.mjs`. |
| Login page loops | `ONPLAN_SESSION_SECRET` is unset or changes between restarts. |
| `submit_result` keeps refusing | Read the listed problems. A cut-off answer shows up as JSON that doesn't end: ask for the whole answer again, or use a model with a longer output. |
| No `start_plan` tool | You connected with an agent token. Remove it and log in instead. |
| Connected but `get_plan` says no BUILD.md | The project has no plan: say "Plan with onplan", or paste a plan in its Settings. |
