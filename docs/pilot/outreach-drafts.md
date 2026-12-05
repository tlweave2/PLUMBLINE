# Outreach drafts (NOT SENT)

Edit freely. Replace anything in [brackets]. **Do not send to an instructor until BUILD.md Q1 is answered.**

## 1. Instructor or sponsor (email)

Subject: Free tool to keep student teams' AI coding agents on one plan

Hi [Name],

I'm [your name], a student at ASU, and I built a small open-source tool called Plumbline for teams where several people code with AI agents (Claude Code, Cursor). Each agent reads one shared plan file at the start of a session and logs what it changed at the end, so the team doesn't drift apart. It also leaves an advisory comment on pull requests that contradict a decision the team wrote down.

It also gives you one read-only page showing milestone progress and recent work, without opening the code.

I'm looking for 3 to 5 teams for a three-week pilot this spring. It's free, takes about five minutes to set up, and never blocks a merge. Could I send a one-page description, or take 10 minutes of your time?

[Your name]
[link to the repo]

## 2. Hackathon organizer or team lead (message)

Building with 3 to 4 people and AI agents this weekend? Plumbline is a free five-minute setup that keeps everyone's agents on one plan (BUILD.md) and flags pull requests that wander off it. Happy to set it up for your team. [link]

## 3. Teammates from Field Day / classmates (message)

I built a thing for exactly the problem we had on Field Day: five people, five agents, nobody on the same page. It's free and I'd love one honest hour of your feedback on it for your next project. [link]

## 4. Public post for Claude Code / Cursor builder communities (send **only after** first pilots are happy)

**Plumbline: one shared plan for your team's coding agents (open source)**

If your team uses Claude Code or Cursor, your agents don't know what each other decided. Plumbline puts the plan in the repo as `BUILD.md`. A small MCP server gives every agent three tools: `get_plan` at session start, `log_change` at the end, and `raise_question` when the plan doesn't say. An optional GitHub App comments on PRs that contradict a numbered decision or build something marked out of scope (advisory, never blocking), and a read-only page shows the team where the build stands.

It's early and small on purpose: free, repo-native, agent-neutral. [repo link] · [30-second demo video]. I'd love to hear where it breaks.

### Demo video script (30 to 60 seconds)

1. A repo with a BUILD.md. Decision D1 says "Use SQLite". Out of scope: login.
2. Teammate A's agent: `get_plan`, builds a feature, `log_change`. Cut to the team page showing the entry.
3. Teammate B's agent opens a PR that adds Postgres. Cut to the PR comment citing **D1**.
4. Click 👍. End on the repo link.

## Rules for me (owner)

- Anything posted outside this repo is posted by me, after I've read it.
- Pilot teams are contacted only by me, and only after they have read PRIVACY.md.
