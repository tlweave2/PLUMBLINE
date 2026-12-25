Docs only. No code changed.

## Before
The README, `docs/PRIVACY.md`, `SPEC.md` and `PROGRESS.md` still described onplan from before people planned with their own AI. The README and the privacy page also understated what the GitHub App may do: they said it only reads contents.

## After
- **README:** planning with your own AI, building with one sentence and no token, checks read by the GitHub App, the new connector tools, and the App's real permissions. It says what isn't confirmed live yet.
- **PRIVACY:** onplan sends nothing to an AI company while its own AI is off. Lists the App's real permissions and everything onplan stores.
- **SPEC:** models and keys apply only when the operator turns onplan's own AI on.
- **PROGRESS:** all rows are merged and live. The "Needs Tim" list holds only what is left.
- **DEPLOY:** new repos need no `ONPLAN_TOKEN` secret.

## How
Each statement was checked against the code, `github-app-manifest.json` or the live health check. `AGENTS.md` still names the old branch, because agents may not edit it.

## Checks run
- Core tests: 156 passed. Planner tests: 68 passed, 1 skipped (needs a real key).
- The 8 server tests that read these docs and the env list: passed
- `npm run plan -- --check .`: "The plan and the code agree."
- Relative links in the README, PRIVACY and SPEC: all resolve
- Not run: the other server and mcp tests, build:web and e2e, because no code changed

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
