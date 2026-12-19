# What Anthropic and OpenAI say about agent files

Read December 19, 2026. Every point has a source tag; the sources are listed at the end.
Only first-party pages were used: Anthropic's Claude Code docs and Claude blog, OpenAI's Codex docs and Cookbook, and the agents.md site (the open format Codex uses).

## 1. Which file each tool reads

| | Claude Code | Codex |
|---|---|---|
| Main project file | `CLAUDE.md` or `.claude/CLAUDE.md` [A1] | `AGENTS.md` [O2] |
| Reads `AGENTS.md`? | Yes, since v2.1.277, but **only when there is no `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md`** in the working directory or above. If both exist, Claude reads `CLAUDE.md` only [A1] | Yes, it's the native file [O2] |
| Recommended way to share one file | A `CLAUDE.md` next to `AGENTS.md` whose first line is `@AGENTS.md`, with any Claude-only notes below it. A symlink also works but breaks on Windows clones and blocks Claude's Edit tool [A1] | n/a |
| Personal, uncommitted file | `CLAUDE.local.md` (add to `.gitignore`). Note: it counts as a CLAUDE.md, so it stops Claude reading `AGENTS.md` directly [A1] | `~/.codex/AGENTS.md` [O2] |
| Temporary override | none | `AGENTS.override.md` replaces `AGENTS.md` in the same folder [O2]. Claude does **not** read it [A1] |
| User-wide file | `~/.claude/CLAUDE.md`, `~/.claude/rules/` [A1] | `~/.codex/AGENTS.md` (or `$CODEX_HOME`) [O2] |
| Subfolders | Nested `CLAUDE.md` load when Claude touches a file in that folder. All files are concatenated, broadest first [A1] | One file per folder from repo root down to the current folder, joined; the closest one wins [O2][O1] |
| Imports | `@path/to/file`, relative to the importing file, max 4 hops. Imports still cost context [A1] | None documented; point to other files in plain words [O3] |
| Size | Target **under 200 lines per file**. Status warns at 40,000 characters per file (200K window); files over 4 MiB are skipped [A1][A2] | Combined files stop loading at **32 KiB** (`project_doc_max_bytes`). Empty files are skipped [O2] |
| Starter | `/init` writes one from the codebase; then mostly delete lines [A1][A2] | `/init` scaffolds `AGENTS.md` [O3] |
| Audit | `/doctor` trims what Claude can work out from the code; `/doctor prompt-audit` finds stale paths, contradictions and old-model wording [A1][A2] | `codex --ask-for-approval never "Summarize the current instructions."` to see what loaded [O2] |
| Scoped rules | `.claude/rules/*.md` with a `paths:` glob load only for matching files [A1][A2] | Nested `AGENTS.md` / `AGENTS.override.md` close to the code [O2] |
| Procedures | Skills in `.claude/skills/<name>/SKILL.md`, loaded only when needed [A2] | Skills in `.agents/skills` (team) or `$HOME/.agents/skills` (personal) [O3] |
| Settings (not instructions) | `.claude/settings.json`: hooks, permissions [A2] | `.codex/config.toml`: model, sandbox, approvals, MCP [O3] |

## 2. What belongs in the file

Both companies agree on the core list.

- **Commands to confirm work:** exact install, build, test, lint and typecheck commands, and how to run one test file [A2][A3][O1][O3]. Anthropic: "If your repo already has one of these, the single most useful line in your CLAUDE.md is the command that runs it" [A2].
- **What "done" means and how to verify it** [O3]. Give the agent a check that comes back pass or fail [A2].
- **Repo layout:** the directories that matter [O3][A3]. Anthropic now adds a caution: `/doctor` cuts directory layouts, dependency lists and architecture overviews that Claude can derive from the code [A1]. Keep only what's misleading or not obvious.
- **Conventions that differ from defaults,** code style, PR and commit expectations [O1][O3][A2].
- **Constraints and things never to do** [O3].
- **Gotchas:** misleading code, a folder that looks unused but isn't, an old pattern not to copy [A2].
- **Decisions not visible in the repo:** deploy process, which helper the team settled on, what needs review [A2][A3].
- **Environment setup and required env vars** (point at `.env.example`) [A2][A3].
- **Security considerations** [O1].
- **Anything corrected twice** [A1][A2][O3].

## 3. What to keep out

- Secrets, API keys, credentials, connection strings. Treat the file as public [A3].
- Detailed security vulnerability notes in committed files [A3].
- Generic or theoretical advice that isn't how the team works [A3]; vague rules [O3].
- Rules added without a real problem behind them [A3][O3].
- Things Claude can work out from the code [A2][A1].
- Multi-step procedures or rules for one part of the codebase: move to skills or path-scoped rules [A1][A2].
- Personal preferences in the shared file: use `CLAUDE.local.md` [A2].
- Contradictions: if two rules conflict, Claude may pick either [A1].
- Piling on emphasis ("IMPORTANT", "YOU MUST"). If a line keeps getting missed, the file is too long or the rule belongs in a hook [A2].

## 4. Rules that must never be broken go in hooks, not prose

- CLAUDE.md is context, not enforced configuration; it arrives as a user message after the system prompt [A1].
- For "always" or "never" rules, use a hook or a deny rule. Example: a `Stop` hook that runs the typecheck and exits 2 to send Claude back to work [A2].
- Ask for evidence: the command run and its output [A2].
- Codex equivalent: tests, lint and type checks listed in AGENTS.md; `/review` against a base branch; a `## Code Review Rules` section for GitHub review [O2][O3].

## 5. Plans and progress files

- Anthropic: write a spec first for bigger work; review the diff against `SPEC.md` with a subagent, checking every requirement is implemented and edge cases have tests, skipping style [A2].
- OpenAI: for complex or multi-hour work, put an "ExecPlans" section in AGENTS.md pointing to a `PLANS.md` spec, because the model doesn't know the format otherwise [O4]. Required living sections: Progress, Surprises & Discoveries, Decision Log, Outcomes & Retrospective; plus Purpose, Context and Orientation, Plan of Work, Concrete Steps, Validation and Acceptance, Idempotence and Recovery, Artifacts and Notes, Interfaces and Dependencies [O4].
- OpenAI's Progress rules: checkboxes, a timestamp on every entry, split partly done items into done and remaining, and it must always match the real state [O4].
- OpenAI: plans must be self-contained, explain the why, define terms, and produce working behavior, not code that only meets a checklist [O4].

## 6. Keeping the files alive

- Living documentation: update as the project changes [O1][A3].
- Add rules when the agent repeats a mistake; ask Codex for a retrospective and fold it in [O3][A1].
- Review periodically to remove outdated or conflicting lines [A1].
- Commit the shared file [A3][A1].

## Sources

- [A1] Anthropic, Claude Code docs, "How Claude remembers your project": https://code.claude.com/docs/en/memory
- [A2] Anthropic, Claude Code docs, "Best practices for Claude Code": https://code.claude.com/docs/en/best-practices
- [A3] Anthropic, Claude blog, "Using CLAUDE.md files: Customizing Claude Code for your codebase" (Nov 25, 2025): https://claude.com/blog/using-claude-md-files
- [O1] agents.md, the open AGENTS.md format: https://agents.md/
- [O2] OpenAI, Codex docs, "Custom instructions with AGENTS.md": https://developers.openai.com/codex/guides/agents-md
- [O3] OpenAI, Codex docs, "Best practices": https://developers.openai.com/codex/learn/best-practices
- [O4] OpenAI Cookbook, "Using PLANS.md for multi-hour problem solving": https://developers.openai.com/cookbook/articles/codex_exec_plans
