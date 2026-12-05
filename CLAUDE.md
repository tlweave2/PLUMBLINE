# Plumbline

Run `npm install && npm test` before committing. Packages live in `packages/*`, the web app in `apps/web`.

## Plumbline (shared build plan)
This repo keeps its plan in BUILD.md, served by the `plumbline` MCP server (see `.mcp.json`; run `npm run build` first).
- At the start of every session, call `get_plan` and follow it. Do not build anything listed under "Out of scope", and do not contradict a numbered decision.
- If `claim_milestone` is available, claim the milestone you are about to work on first; if someone else holds it, pick another.
- If the plan does not answer something you need, call `raise_question` instead of guessing.
- At the end of every session, call `log_change` with what changed, which milestone it serves, and which files you touched.
