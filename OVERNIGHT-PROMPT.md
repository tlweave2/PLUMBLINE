# Overnight build: onplan's next layers

One unattended Claude Code run on your Windows PC that builds, in order: deploy-readiness for the Coolify app at onplan.dev, the agent-file monitor, git-only fixes, the planning workflow (onplan's core: idea to locked plan, with every choice yours), its upgrades, mission control, and multi-model races. Each phase lands on its own branch with its own pull request, so whatever finishes is usable even if the run stops early. In the morning, `PROGRESS.md` says what got built, what got stuck, and what is left for you.

It never deploys, never merges, never touches real keys, never pushes to `main` or the deploy branch `claude/lucid-mayer-p3san4`, and never calls real GitHub, Anthropic, Coolify or OpenAI from tests.

The plan files are onplan's own and follow the agent-file templates exactly, so this repo is also the example other repos copy. Everything the run needs is in SPEC.md, AGENTS.md, BUILD_STEPS.md and PROGRESS.md; it needs no chat history.

## 1. Setup (about 15 minutes, once)

Run every command in **Git Bash** (comes with Git for Windows, which Claude Code uses anyway).

1. **Node 22.** `node -v` should print v22 or newer.
2. **No API key in this window.** Run `echo ${ANTHROPIC_API_KEY:+set}`. If it prints `set`, run `unset ANTHROPIC_API_KEY`, or Claude Code bills that key instead of your plan.
3. **Get the branch** in your local clone of the repo (or `git clone https://github.com/tlweave2/PLUMBLINE.git` first):
   ```
   cd PLUMBLINE
   git fetch origin
   git switch claude/overnight-build
   npm ci
   npm test
   ```
   `npm test` should end with `# fail 0` three times (79 tests in all).
4. **Optional, for automatic PRs:** `winget install GitHub.cli`, then `gh auth login`. Without it, the run writes compare links in PROGRESS.md and you open the PRs yourself.
5. **Trust the project once.** Run `claude` in the repo folder, accept the trust prompt, type `/hooks` and check the Stop hook is listed, then `/exit`.
6. **Keep the PC awake.** Plug it in. Settings > System > Power: sleep "Never" while plugged in.

You don't need to merge PR #1 or PR #2 first. This branch already contains both.

## 2. Start the run

```
bash scripts/overnight.sh
```

It runs Claude Code with `scripts/overnight-prompt.txt` in `dontAsk` mode: anything not allowed in `.claude/settings.json` is refused instead of asked, so it never waits on you at 2 AM. When a session ends, the script starts a new one (up to 12) that picks up from PROGRESS.md. If a session ends within 5 minutes (a usage limit, usually), it waits 30 minutes before the next. Logs go to `.overnight/`.

**Rather watch it start?** Run `claude --permission-mode dontAsk` in the repo folder and paste:

```
Read scripts/overnight-prompt.txt and follow it exactly.
```

It works the same, but stops for good when that one session ends.

**What guards the run:**
- The Stop hook won't let Claude finish while AGENTS.md, CLAUDE.md, SPEC.md, BUILD_STEPS.md, `.claude/` or the overnight scripts have changed (fingerprints), or while any test is skipped. It sends Claude back once if `npm test` fails, if fewer than 79 tests run, or if steps are left.
- Deny rules block reading `.env`, printing keys, running `claude` or `codex` inside the run, force pushes, pushes to anything but `overnight/*`, `git merge`, merging PRs, `gh api`, `rm -rf`, `git reset --hard`, `curl` and `ssh`.
- Work goes on `overnight/*` branches, one commit per step. `git switch claude/overnight-build` puts you back.

## 3. In the morning

1. Read `PROGRESS.md`: Run status, then Blocked, then Needs a person.
2. Check it yourself on the last phase branch: `npm ci && npm test && npm run build:web && npm run e2e`.
3. Review the phase PRs in order. Merge order: PR #1, PR #2, this plan PR, then phase 1 to 7. Merging into `claude/lucid-mayer-p3san4` is what deploys, once the Coolify env vars are filled.
4. Decide Q7 in BUILD.md (AGENTS.md as the source, repo copy wins). The run built as if both are yes.
5. Fill the empty Coolify env vars using `docs/COOLIFY.md` (written in phase 1), deploy, then run `node scripts/check-live.mjs https://onplan.dev` and `node scripts/live-smoke.mjs https://onplan.dev`.

## 4. What it builds and what it leaves for you

| Phase | Builds | Leaves for you |
|---|---|---|
| 1 Deploy-ready | Start check for the Railpack commands, health check with commit, env coverage test, docs/COOLIFY.md, live smoke script | Filling env vars and deploying in Coolify, `drift-eval.mjs` with your Anthropic key |
| 2 Agent-file monitor | AGENTS.md-as-source fix, `agentLint` (about 60 checks), build-type checks, git checks, `doctor`, hosted checks, dashboard block | Adding the `push` event to the GitHub App |
| 3 Git-only changes | One branch-commit-PR path for every repo write, "Propose fix" PRs, `plumbline-mcp fix`, repo-or-hosted source of truth | The D14/D18 decision |
| 4 Planning workflow | Intake by build type, AI draft, open-choice finder, the Decide screen, completeness check, lock as a PR, mid-build choices | Answering Q6 to Q10 in DECISIONS.md first (Q10 may drop this phase) |
| 5 Plan upgrades | Two-model outline comparison, ACCEPTANCE.md and test stubs, lessons from earlier builds | A key for the second model |
| 6 Mission control | Branches, PRs, CI and drift per repo; Coolify and GitHub Deployments adapters; `/mission` page | A Coolify API token and notification URL |
| 7 Multi-model runs | `plumbline-mcp race` with worktrees, scoreboard on the dashboard | The first real race with Claude Code and Codex signed in |

## 5. The files

- `scripts/overnight-prompt.txt`: the prompt itself.
- `SPEC.md`: what onplan is, what already exists, the deploy setup, requirements R1 to R25.
- `DECISIONS.md`: every choice the build needs, and the questions you answer before the run.
- `docs/PLANNING-WORKFLOW.md`: the planning workflow, written from how this plan was made by hand.
- `BUILD_STEPS.md`: 27 steps and a final check, each with a pass/fail command and the decisions it uses.
- `PROGRESS.md`: the run's record.
- `AGENTS.md` (main instructions, with the web, server, full-stack, CLI, library, AI, workspace and deploy sections) and `CLAUDE.md` (`@AGENTS.md`), following templates/agent-files.
- `docs/API.md`: the HTTP contract.
- `.claude/settings.json`, `.claude/hooks/stop-check.sh`, `.claude/hooks/pins.sha256`, `.claude/hooks/test-baseline`: the guards.
