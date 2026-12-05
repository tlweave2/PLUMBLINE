# Plumbline

A shared build plan for small teams and their coding agents.

One file, `BUILD.md`, holds the goal, milestones, numbered decisions, out-of-scope list and open questions. Every teammate's agent reads it at the start of a session and logs back at the end. (Later milestones add a pull-request drift check and a team page; see [BUILD.md](BUILD.md) for status.)

## Quick start (local)

```bash
git clone https://github.com/tlweave2/PLUMBLINE && cd PLUMBLINE
npm install && npm run build
node packages/mcp/dist/src/cli.js init "My project"   # creates BUILD.md + CLAUDE.md/AGENTS.md snippet
claude mcp add plumbline -- node $(pwd)/packages/mcp/dist/src/cli.js --file $(pwd)/BUILD.md
```

Any MCP client works; the server speaks stdio. Tools: `get_plan`, `log_change`, `raise_question`.

## Format

See the [BUILD.md](BUILD.md) in this repo, which Plumbline uses on itself.
