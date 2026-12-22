@AGENTS.md

## Claude Code
- For a long build, use a fresh subagent per step so the main context stays small.
- Hard rules for unattended runs are enforced in `.claude/settings.json` and `.claude/hooks/stop-check.sh`, not here.
