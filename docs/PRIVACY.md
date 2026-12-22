# What Plumbline sees (plain words)

**GitHub App permissions:** Contents (read) and Pull requests (write). Nothing else.

**What leaves your repo when a pull request is checked:** your `BUILD.md` and the pull request's title, description and changed lines (capped at about 24,000 characters, with lockfiles, images and docs left out) are sent to the Anthropic API to ask "does this fit the plan?". Plumbline does not store the diff. It stores the verdict, the decision number, a one-line reason, the PR number and title, and your thumbs rating.

**What the agent tools store:** each `log_change` entry (summary, milestone, file names, author label) and each question, plus your pushed `BUILD.md`. Don't put secrets in `BUILD.md`.

**Usage counts we keep** (to see whether the tool is being used): when a team was created, plan pushes, tool calls, checks run and ratings, each with a timestamp and your team id. No source code.

**Tokens:** your agent token is stored only as a hash. The team page link is unguessable but not secret from anyone you give it to; share it only with people who should see your plan.

**Leaving:** uninstall the GitHub App and ask the owner to delete your team; its rows are removed.

If your course or employer restricts sending code to outside AI services, don't enable the PR check; the plan, MCP tools and team page work without it.
