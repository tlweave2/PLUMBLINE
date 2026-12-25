# Using onplan

From an idea to a repo your coding agent can build, on https://onplan.dev. The same steps are on the site under **How it works** (`/help`).

A project has one page. The bar at the top shows where you are: Idea, Check, Choices, Look, Repo, Build. Each step says what to do now and what comes next.

## Make a plan

1. **Idea.** Open the home page, describe what you're building in a sentence or two, and press **Start**. Your project is made and its plan starts right away; if you need to sign up or log in first, it starts straight after. If the code already exists, open **Start from an existing repo instead** and pick it.
2. **Plan with any AI.** onplan runs no AI of its own and needs no key: the AI you already have writes the plan, one step at a time. Pick a way, and switch whenever you like.
   - **Connect it once.** Add `https://onplan.dev/mcp` as a custom connector in Claude, or in any AI that takes MCP servers. Log in, pick the project, and say **Plan with onplan**. It does every step that isn't yours, and the page follows along. See [CONNECTOR.md](CONNECTOR.md).
   - **Copy and paste.** On the project page press **Copy the prompt**, paste it into any AI chat, and paste the whole answer back. Press **Check and continue**.

   Either way onplan checks the answer. If something is missing, the plan stays where it is and you see exactly what to fix.
3. **Check.** Your AI plays your idea back with examples. Press **Looks right**, or change what's wrong first.
4. **Choices.** Every open question already has an answer picked. Tick **Confirm these** for the few that change cost, who it's for or how it's built, change anything you disagree with, and press **Accept and continue**. New questions may come up once or twice more.
5. **Look.** See rough layouts and example output. Say what's off, or accept them.

Between these steps your AI has more to do. Tell it you've answered, or copy the next prompt. You can close the page and come back.

## Put it in a repo

6. **Repo.** Press **Create private repo** to get a new private repo with the plan in it, or pick one you have. The first time, GitHub asks you to give onplan access.
   - An empty repo, new or one you pick, gets the plan straight away as its first commits. The plan is then locked.
   - A repo with commits gets one pull request, and merging it locks the plan.

## Build it

7. **Build.** Open the repo in any coding agent and say: **Read AGENTS.md and build the next milestone.** The plan is in the repo, so there is no token to copy and nothing to connect.
8. Merge its pull request. GitHub runs the milestone's check, and the milestone ticks by itself on the project page when it passes and `PROGRESS.md` shows its step as done. Then ask for the next one.

The project page also shows failed checks with their output, where the code has drifted from the plan, suggested plan changes to apply or dismiss, and who is working on what.

## Change things later

9. Open **Settings** on the project page to:
   - change a decision (onplan updates the plan and opens a pull request),
   - invite someone,
   - turn on the daily digest,
   - link a different repo, or say where the project is deployed,
   - edit BUILD.md by hand, or delete the project,
   - under **Advanced**, make an agent token for scripts, or get setup files for Cursor, Copilot and Codex.

## If something goes wrong

- **A message says why.** Every button that can't do its job says so at the top of the page.
- **"The last answer wasn't accepted."** The problems are listed. Copy the prompt again; it now asks your AI to fix them. A long answer may have been cut off: ask your AI for the whole answer again.
- **"This plan stopped partway."** Press **Try again**. It picks up where it stopped, and your answers are kept.
- **GitHub won't let onplan make the repo.** Follow the link to create it on GitHub, leave it empty, then pick it on the Repo step.
- **The page still asks for access after you gave it.** Press **I've done it, check again**. You need write access to the repo with the GitHub account you signed in with.
- **Milestones don't tick.** The onplan GitHub App must be on the repo, with its newest permissions accepted: GitHub, Settings, Applications, onplan.
- **You lost an agent token.** Make a new one in Settings, **Advanced**. The old one stops working.
