# onplan

**Keeps your AI on track while it builds, and carries the plan through to done.**

You plan with the AI you already have. onplan keeps the plan, checks every planning step your AI does, and saves the finished plan in your repo. Then, while your coding agent builds, onplan won't let a milestone count as done until its check passes:

- **The plan.** `BUILD.md` lists the milestones in order, each with a runnable `check:`, plus the decisions and what's out of scope. `SPEC.md`, `BUILD_STEPS.md`, `DECISIONS.md` and `PROGRESS.md` hold the detail the agent builds from.
- **The stop check.** A Claude Code Stop hook (`.claude/hooks/onplan-stop.mjs`) runs the current milestone's check whenever the agent tries to finish, and sends it back to work while the check fails.
- **Milestone checks.** On every push to the default branch, GitHub runs the checks of the milestones `PROGRESS.md` shows as done. onplan's GitHub App reads the results and ticks a milestone only when its check passed.

onplan runs no AI of its own. The thinking is done by your AI, through the connector or by copy and paste.

## How it works

1. **Idea.** Describe what you're building on the home page and press **Start**, or tell your AI "Plan with onplan" once the connector is added. To plan changes to a repo you already have, start from that repo; onplan has your AI read it first.
2. **Plan.** onplan gives your AI one step at a time and checks each answer. The questions only you can answer come to the project page: Check, Choices and Look.
3. **Repo.** onplan makes a private repo, or uses one you have, and saves the plan in it with the stop hook and the check workflow.
4. **Build.** Open the repo in any coding agent and say: **Read AGENTS.md and build the next milestone.** Merge its pull request. The milestone ticks on the project page when its check passes.

Step by step: [docs/USING.md](docs/USING.md). The connector: [docs/CONNECTOR.md](docs/CONNECTOR.md).

## What runs where

| Program | Works with no accounts or keys | Needs |
| --- | --- | --- |
| `onplan-mcp` CLI and local MCP server (`init`, `status`, `health`, `doctor`, `fix`, `push`, `pull`) | yes | nothing (`push`/`pull` need a hosted project) |
| Web app: sign-up, projects, planning, agent tokens, hosted MCP (`npm run dev`) | yes, on your machine | a host plus Postgres (`DATABASE_URL`) to use it for real |
| Claude custom connector | no | the web app on **public HTTPS**, and a Claude account |
| Milestone ticks, the PR plan check and merge logging | no | a **GitHub App** (id, private key, webhook secret) installed on your repo |
| `npm run plan` (the planner on your own machine) | yes, by pasting prompts into any chat | optional model keys |

After you deploy, `node scripts/check-live.mjs https://YOUR-DEPLOYMENT` reports what works and what is still missing. Steps: [docs/DEPLOY.md](docs/DEPLOY.md); data handling: [docs/PRIVACY.md](docs/PRIVACY.md).

## What's in the box

| Piece | Where |
| --- | --- |
| `BUILD.md` format, parser, agent-file templates (stop hook, check workflow) | `packages/core`, `templates/agent-files` |
| The planner: steps, prompts and the checks on each answer | `packages/planner` |
| MCP server: `get_plan`, `log_change`, `raise_question`, `report_check`, and `start_plan`, `next_task`, `submit_result` when signed in | `packages/mcp` |
| Accounts, OAuth connector, planning runs, repo step, milestone checks, webhook | `packages/server` |
| Web app | `apps/web` |
| This project's own plan (it uses itself) | [BUILD.md](BUILD.md) |

## The BUILD.md format

Plain markdown with these headings: `Goal`, `Design` (numbered `S1`, `S2`... items), `Milestones` (each lists `delivers: S#` and a runnable `check:`), `Decisions`, `Out of scope`, `Open questions`, `Agent log`. Unknown sections are left alone, and tools only touch their own.

## Pull requests

onplan never blocks a merge. A pull request whose title doesn't start with a milestone id (`M2: ...`) gets one comment saying so, and the plan check workflow compares the code with the plan. A merged pull request is logged under the milestone its title names. A merge never ticks a milestone; only its check does.

## Local setup (no accounts)

Needs Node 20+.

```bash
git clone https://github.com/tlweave2/PLUMBLINE.git ~/onplan
cd ~/onplan && npm install && npm run build

cd /path/to/your/project
node ~/onplan/packages/mcp/dist/src/cli.js init "My project"
claude mcp add onplan -- node ~/onplan/packages/mcp/dist/src/cli.js
node ~/onplan/packages/mcp/dist/src/cli.js doctor
```

`init` creates `BUILD.md` and adds a short snippet to `CLAUDE.md` and `AGENTS.md` telling agents to use the plan. `npm run plan -- --help` lists the planner's commands, including `--check path/to/repo` (does the code still match the plan?).

## Development

```bash
npm test            # core, mcp, planner and server tests (no network or database needed)
npm run dev         # web app on :3000
npm run build:web && npm run e2e          # whole flow against mock GitHub
npm run build:web && npm run e2e:browser  # Playwright on real Postgres, set up like production (needs Docker, or E2E_DATABASE_URL)
```

MIT licensed. Name and domain are still being settled (`onplan` is taken on npm), so nothing is published to a registry yet.
