# onplan

**A shared build plan for small teams and their coding agents.**

Every teammate's agent (Claude Code, Cursor, anything that speaks MCP) reads one plan at the start of a session and logs what it did at the end. A check on each pull request says, in plain words, when work contradicts a decision or builds something marked out of scope. A read-only page shows anyone, without opening the code, where the build stands.

Memory tools store facts. Spec tools scaffold a plan for one developer. onplan checks everyone's agent work against **one** plan. It is free and small on purpose.

## Five-minute setup (local, no accounts)

Needs Node 20+.

```bash
git clone https://github.com/tlweave2/PLUMBLINE.git ~/onplan
cd ~/onplan && npm install && npm run build

cd /path/to/your/project
node ~/onplan/packages/mcp/dist/src/cli.js init "My project"
claude mcp add onplan -- node ~/onplan/packages/mcp/dist/src/cli.js
node ~/onplan/packages/mcp/dist/src/cli.js doctor
```

`init` creates `BUILD.md` and adds a short snippet to `CLAUDE.md` and `AGENTS.md` telling agents to use the plan. Edit `BUILD.md`: set the goal, your milestones, and an **Out of scope** list. Start your agent; it will call `get_plan` first and `log_change` last.

Using Cursor or another client? Point it at the same stdio command: `node ~/onplan/packages/mcp/dist/src/cli.js`.

## How to run the planning tool

`npm run plan` turns an idea file or a repo into a build plan that different coding agents would build the same way. It confirms what you're building with examples, drafts the plan, has several models outline the build, turns every guess into a choice for you, and repeats until the outlines agree. Full description: [docs/ONPLAN.md](docs/ONPLAN.md).

```bash
npm ci
npm run plan -- path/to/idea.md --dir plans/myproject   # start; it stops with a file for you to answer
npm run plan -- --apply --dir plans/myproject           # after you fill in that file; repeat until it says done
npm run plan -- --check path/to/repo                    # later: does the code still match the plan?
```

Models and keys: Claude Sonnet 5.6 writes plans, Claude Haiku 5.5 and DeepSeek outline, with keys from `ANTHROPIC_API_KEY` and `DEEPSEEK_API_KEY`. With no key set, the tool writes each prompt to a file for you to paste into any chat and reads the answer back from a file beside it. `npm run plan -- --help` lists every command.

## Planning workflow (web)

Describe your idea on the home page and press **Start**. One page per project (`/p/[id]`) takes you through Idea, Check, Choices, Look, Repo and Build: onplan plays the idea back, picks an answer for every open question for you to confirm, shows rough layouts, then saves the plan in a new private repo or one you have. The Build step gives you one command for your agent. Step by step: [docs/USING.md](docs/USING.md).

## Mission control and scoreboard

`/mission` lists every project you are a member of: default branch head, open PRs with stale/unmergeable/CI/drift counts, live deployments from Coolify or GitHub Deployments, agent-file status and cache age, with one Refresh button. `onplan-mcp race --step N` runs a build step with several agents in worktrees and prints a scoreboard; `--upload` sends it to the project page's Scoreboard block (`POST /api/races`). The `--check` GitHub Action (`templates/agent-files/files/plan-check.yml.tmpl`) runs maintain mode on every pull request and reports drift to `POST /api/plan-check`.

## Sharing it with your team

Run the web app (see [docs/DEPLOY.md](docs/DEPLOY.md)), create a project, then each teammate adds the Claude connector or runs the one `claude mcp add --transport http ...` line the project page or its Settings show. `onplan-mcp push` uploads `BUILD.md`; everyone's log entries and questions land on one page.

## The hosted product

Sign up, create a project, and your own AI writes `BUILD.md` from your idea or your existing repo, step by step, with onplan checking each step. onplan then keeps checking that the plan is complete (plan health) and that work follows it:

- **Plan from a repo:** `onplan-mcp generate` locally, or "read the repo" when creating a project.
- **Plan health:** gaps like missing owners, no out-of-scope list, stale questions, a quiet log. Agents see it in `get_plan`.
- **Claims:** `claim_milestone` stops two agents building the same thing; the team page shows who has what.
- **After a merge:** the PR is logged automatically, and proposals (mark a milestone done, record a decision, raise a question) wait for one click from a human.
- **PR drift check:** advisory comments citing the decision a PR breaks.
- **Claude connector:** add `https://YOUR-DEPLOYMENT/mcp` as a custom connector in Claude and log in. See [docs/CONNECTOR.md](docs/CONNECTOR.md).

## What runs where, and what needs your accounts or keys

| Program | Works with no accounts or keys | Needs |
| --- | --- | --- |
| `onplan-mcp` CLI and local MCP server (`init`, `status`, `health`, `doctor`, `snippet`) | yes | nothing |
| `onplan-mcp generate` (AI plan from your repo) | no | an Anthropic API key |
| Web app: sign-up, projects, team page, agent tokens, claims, hosted MCP (`npm run dev`) | yes, on your machine | a host plus Postgres (`DATABASE_URL`) to use it for real |
| Claude custom connector | no | the web app on **public HTTPS**, and a Claude account |
| Plans in the web app with your own AI (connector or copy and paste) | yes, on your machine by copy and paste | public HTTPS for the connector; no key |
| Plans and merge proposals by onplan's own AI | no | `PLAN_WITH_SERVER_AI=true` and an Anthropic API key on the server (off by default) |
| PR checks, milestone ticks and merge logging | no | a **GitHub App** (id, private key, webhook secret) installed on your repo |

All of the above was run end to end through the real web server using **mock** GitHub and Anthropic servers. The real services have not been called. After you deploy, `node scripts/check-live.mjs https://YOUR-DEPLOYMENT` reports what works and what is still missing. Steps: [docs/DEPLOY.md](docs/DEPLOY.md); data handling: [docs/PRIVACY.md](docs/PRIVACY.md).

## What's in the box

| Piece | Where |
| --- | --- |
| `BUILD.md` format + parser | `packages/core` |
| MCP server: `get_plan`, `log_change`, `raise_question` (+ `claim_milestone` when hosted) | `packages/mcp` |
| Accounts, OAuth connector, claims, plan health, merge proposals, drift check, metrics | `packages/server` |
| Web app (sign-up, dashboard, team page, `/mcp`, OAuth endpoints) | `apps/web` |
| This project's own plan (it uses itself) | [BUILD.md](BUILD.md) |

## The BUILD.md format

Plain markdown with these headings: `Goal`, `Design` (numbered `S1`, `S2`... items), `Milestones` (each lists `delivers: S#` and a runnable `check:`), `Decisions`, `Out of scope`, `Open questions`, `Agent log`. Old plans without `Design` keep working. See [BUILD.md](BUILD.md) here for a real one. Unknown sections are left alone, and tools only touch their own.

## The drift check is advisory

It never blocks a merge. It comments only when it is confident and can cite a numbered decision, skips trivial diffs, and every comment has 👍/👎 so the team can tune it. It asks GitHub for **contents: read** and **pull requests: write**, nothing else.

## Development

```bash
npm test            # core, mcp and server tests (no network or database needed)
npm run dev         # web app on :3000
npm run build:web && npm run e2e          # whole flow against mock GitHub and Anthropic
npm run build:web && npm run e2e:browser  # Playwright on real Postgres, set up like production (needs Docker, or E2E_DATABASE_URL)
```

MIT licensed. Name and domain are still being settled (`onplan` is taken on npm), so nothing is published to a registry yet.

## Also in the hosted product

Teammate invites, member removal, project deletion, an Atom activity feed per project, an "ask AI what the plan is missing" review (suggestions you accept or dismiss), and the hosted plan as the source of truth for PR checks. Run `npm run e2e` (after `npm run build:web`) to exercise all of it against mocks.

## Works with any agent

onplan is plain MCP, so Claude, Cursor, Copilot and Codex can all use it. `onplan-mcp init` writes the instructions once and generates each agent's own file from it (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `.cursor/rules/onplan.mdc`). Whichever of `CLAUDE.md` or `AGENTS.md` you already have is the source, so repos set up for OpenAI work the other way round. `onplan-mcp connect` writes the MCP config for Claude Code, Cursor and Copilot, and prints the Codex line. The config shapes follow each tool's documented format but have not been run inside those tools.

Try the hosted product without signing up: `/demo`.

## Races

`onplan-mcp race --step 3` hands one step of `BUILD_STEPS.md` to two or more agents (Claude Code and Codex by default) in separate git worktrees from the same commit, commits what each changed, runs the step's Check command in each worktree, and prints a scoreboard with pass/fail, time, cost or tokens, files and lines. `--agents`, `--timeout` (minutes), `--check "CMD"` and `--upload` (sends results to `POST /api/races` with `ONPLAN_URL` and `ONPLAN_TOKEN`) are optional. Agent commands come from `onplan.race.json` at the repo root when present. Worktrees are kept and the command to remove each one is printed. With a `BUILD.md` plan, pass `--step M3` and `--check`.
