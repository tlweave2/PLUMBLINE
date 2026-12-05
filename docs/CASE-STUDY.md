# Plumbline case study (template)

> Fill in at the end of January from real numbers and quotes. Do not publish a number you cannot reproduce from `GET /api/metrics`. Delete this note when done.

## One-paragraph summary

Plumbline is a free, open-source shared build plan for small teams and their coding agents: a `BUILD.md` in the repo, a three-tool MCP server, a pull-request drift check and a read-only team page. In [N] weeks, [N] teams used it across [N] repos.

## Numbers (as of [date])

<!-- paste the output of: GET /api/metrics?format=md -->

## What teams said

> "[quote]" — [first name, team, with permission]

## What worked, what didn't

- [e.g. drift comments rated useful X% of the time; the top false-positive pattern was ...]
- [what we changed in the prompt or format because of pilot feedback]

## What I built and decided

- Product: [problem, pick, scope cuts, why advisory-only].
- Engineering: TypeScript monorepo, MCP server (stdio + Streamable HTTP), GitHub App webhook, Postgres, model-checked diffs with validated structured output.
- Customer loop: weekly interviews with [N] teams; [N] changes shipped because of them.

## Resume lines (use only numbers that are true)

- Built and shipped Plumbline, an open-source MCP server and GitHub App that keeps teams' coding agents aligned to one shared plan; piloted with [N] student teams ([N] PRs checked, [X]% of flags rated useful).
- Ran weekly customer interviews with [N] teams and shipped [N] changes from their feedback.
