# Agent file templates

Templates and a completeness checklist so a repo is ready before Claude Code, Codex or another coding agent starts. Built Dec 19, 2026 from Anthropic's and OpenAI's own docs (sources in GUIDANCE.md).

The templates end in `.tmpl` on purpose: a file named `AGENTS.md` or `CLAUDE.md` inside this folder would be loaded by Claude Code and Codex as real instructions for this folder.

## What's here

- `GUIDANCE.md`: what Anthropic and OpenAI say about agent files, every point cited.
- `files/`: copy into a repo root, drop `.tmpl`, fill in every `<placeholder>`, delete the template comments.
  - `AGENTS.md.tmpl` → `AGENTS.md`: the one shared instructions file.
  - `CLAUDE.md.tmpl` → `CLAUDE.md`: one line, `@AGENTS.md`, plus Claude-only notes.
  - `SPEC.md.tmpl` → `SPEC.md`: what and why.
  - `BUILD_STEPS.md.tmpl` → `BUILD_STEPS.md`: numbered steps, each with a pass/fail check.
  - `PROGRESS.md.tmpl` → `PROGRESS.md`: where it stands, with commit and check per done step.
  - `DECISIONS.md.tmpl` → `DECISIONS.md`: every choice the build needs, made in advance, plus open questions to answer before a run.
  - `env.example.tmpl` → `.env.example`: every env var, no real values.
  - `claude-settings.json.tmpl` → `.claude/settings.json` (optional): a Stop hook that runs your tests before Claude can finish.
- `build-types.md`: extra sections for web, API, full-stack, mobile, CLI, library, game, data/ML, AI apps, hardware, monorepos and deploy.
- `CHECKLIST.md`: checks Plumbline can run, marked official or ours, block/warn/info, deterministic or model, including git-control checks.
- `PLUMBLINE-INTEGRATION.md`: where each check plugs into Plumbline's code, the proposed git-only rule for changing agent files, and the sync issue to decide on first.

## Proposed, not applied

- Make AGENTS.md the source when CLAUDE.md only imports it (changes D19). See PLUMBLINE-INTEGRATION.md.
- Make the repo copy the source of truth over the hosted plan (changes D14/D18).
