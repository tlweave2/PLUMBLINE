# Plumbline

**A shared build plan for small teams and their coding agents.**

Every teammate's agent (Claude Code, Cursor, anything that speaks MCP) reads one plan at the start of a session and logs what it did at the end. A check on each pull request says, in plain words, when work contradicts a decision or builds something marked out of scope. A read-only page shows anyone, without opening the code, where the build stands.

Memory tools store facts. Spec tools scaffold a plan for one developer. Plumbline checks everyone's agent work against **one** plan. It is free and small on purpose.

## Five-minute setup (local, no accounts)

Needs Node 20+.

```bash
git clone https://github.com/tlweave2/PLUMBLINE.git ~/plumbline
cd ~/plumbline && npm install && npm run build

cd /path/to/your/project
node ~/plumbline/packages/mcp/dist/src/cli.js init "My project"
claude mcp add plumbline -- node ~/plumbline/packages/mcp/dist/src/cli.js
node ~/plumbline/packages/mcp/dist/src/cli.js doctor
```

`init` creates `BUILD.md` and adds a short snippet to `CLAUDE.md` and `AGENTS.md` telling agents to use the plan. Edit `BUILD.md`: set the goal, your milestones, and an **Out of scope** list. Start your agent; it will call `get_plan` first and `log_change` last.

Using Cursor or another client? Point it at the same stdio command: `node ~/plumbline/packages/mcp/dist/src/cli.js`.

## Sharing it with your team

Run the web app (see [docs/DEPLOY.md](docs/DEPLOY.md)), create a team, then each teammate runs the one `claude mcp add --transport http ...` line it shows. `plumbline-mcp push` uploads `BUILD.md`; everyone's log entries and questions land on one page.

## What runs where, and what needs your accounts or keys

| Program | Works with no accounts or keys | Needs |
| --- | --- | --- |
| `plumbline-mcp` CLI (`init`, `status`, `doctor`, `snippet`) | yes | nothing |
| Local MCP server (`get_plan`, `log_change`, `raise_question`) | yes | nothing |
| Web app, team page, hosted MCP, `push`/`pull` (`npm run dev`) | yes, on your machine, with an on-disk database | a host plus a Postgres `DATABASE_URL` to share it with teammates |
| PR drift check | the whole pipeline (signature check, plan lookup, comment, ratings) is tested and was run through the real web server against mock GitHub and Anthropic servers | a **GitHub App** (id, private key, webhook secret) installed on your repo, a public URL for its webhook, and an **Anthropic API key**; none of these have been exercised against the real services |

Everything else (deploying, registering the GitHub App, choosing hosting) is in [docs/DEPLOY.md](docs/DEPLOY.md); data handling is in [docs/PRIVACY.md](docs/PRIVACY.md).

## What's in the box

| Piece | Where |
| --- | --- |
| `BUILD.md` format + parser | `packages/core` |
| MCP server: `get_plan`, `log_change`, `raise_question` | `packages/mcp` |
| Hosted MCP, team page, drift check, metrics | `packages/server`, `apps/web` |
| This project's own plan (it uses itself) | [BUILD.md](BUILD.md) |

## The BUILD.md format

Plain markdown with six headings: `Goal`, `Milestones`, `Decisions`, `Out of scope`, `Open questions`, `Agent log`. See [BUILD.md](BUILD.md) here for a real one. Unknown sections are left alone, and tools only touch their own.

## The drift check is advisory

It never blocks a merge. It comments only when it is confident and can cite a numbered decision, skips trivial diffs, and every comment has 👍/👎 so the team can tune it. It asks GitHub for **contents: read** and **pull requests: write**, nothing else.

## Development

```bash
npm test            # core, mcp and server tests (no network or database needed)
npm run dev         # web app on :3000
```

MIT licensed. Name and domain are still being settled (`plumbline` is taken on npm), so nothing is published to a registry yet.
