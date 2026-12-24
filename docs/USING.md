# Using onplan

From an idea to a repo your coding agent can build, on https://onplan.dev. The same steps are on the site under **How it works** (`/help`).

A project has one page. The bar at the top shows where you are: Idea, Check, Choices, Look, Repo, Build. Each step says what to do now and what comes next.

## Make a plan

1. **Idea.** Open the home page, describe what you're building in a sentence or two, and press **Start**. Your project is made and its plan starts right away; if you need to sign up or log in first, it starts straight after. The page shows what the plan has cost so far. If the code already exists, open **Start from an existing repo instead** and pick it.
2. **Check.** onplan plays your idea back with examples. Press **Looks right**, or change what's wrong first.
3. **Choices.** Every open question already has an answer picked. Tick **Confirm these** for the few that change cost, who it's for or how it's built, change anything you disagree with, and press **Accept and continue**. New questions may come up once or twice more.
4. **Look.** See rough layouts and example output. Say what's off, or accept them.

The AI works for a few minutes between steps. You can close the page and come back.

## Put it in a repo

5. **Repo.** Press **Create private repo** to get a new private repo with the plan in it, or pick one you have. The first time, GitHub asks you to give onplan access.
   - An empty repo, new or one you pick, gets the plan straight away as its first commits. The plan is then locked.
   - A repo with commits gets one pull request, and merging it locks the plan.

## Build it

6. **Build.** Press **Copy the command** and run it in a terminal, in an empty folder. It clones the repo, connects Claude Code to the plan and starts it. The agent token in the command is shown once.
7. Tell the agent: **Get the plan and build the next milestone.**
8. When the milestone's check passes, it ticks by itself on the project page. Then ask for the next one.

The project page also shows failed checks with their output, where the code has drifted from the plan, suggested plan changes to apply or dismiss, and who is working on what.

## Change things later

9. Open **Settings** on the project page to:
   - change a decision (onplan updates the plan and opens a pull request),
   - make a new agent token,
   - set up Cursor, Copilot or Codex,
   - invite someone,
   - turn on the daily digest,
   - link a different repo, or say where the project is deployed,
   - edit BUILD.md by hand, or delete the project.

## If something goes wrong

- **A message says why.** Every button that can't do its job says so at the top of the page.
- **"This plan stopped partway."** Press **Try again**. It picks up where it stopped, and your answers are kept.
- **GitHub won't let onplan make the repo.** Follow the link to create it on GitHub, leave it empty, then pick it on the Repo step.
- **The page still asks for access after you gave it.** Press **I've done it, check again**. You need write access to the repo with the GitHub account you signed in with.
- **You lost the agent token.** Make a new one in Settings. The old one stops working.
