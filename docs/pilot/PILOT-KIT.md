# Plumbline pilot kit

Thanks for trying Plumbline. It is free, open source, and early: you will hit rough edges, and telling us about them is the point.

## What you get

- One `BUILD.md` your whole team and everyone's coding agents follow.
- Agents read the plan when a session starts and log what they did when it ends.
- A comment on pull requests that look like they contradict a decision or build something out of scope. It is advisory and never blocks a merge.
- A read-only page you can share with your instructor, sponsor or client.

## Setup (about 5 minutes)

1. Your pilot lead sends you a team link and one agent token.
2. In your repo: `plumbline-mcp init "Project name"`, then edit `BUILD.md` together. The part that matters most is the **Decisions** and **Out of scope** lists.
3. Each teammate adds the server to their agent with the `claude mcp add --transport http ...` line from the team screen (Cursor and others: same URL and `Authorization: Bearer` header).
4. Run `plumbline-mcp push`, then open the team page.
5. Install the GitHub App on your repo (contents read, pull requests write) to turn on the PR check.
6. Run `plumbline-mcp doctor` if anything seems off.

## What we ask of you

- Use it for your real work for three weeks.
- Give a thumbs up or down on every drift comment (it takes one click and is the most useful thing you can do).
- A 15-minute chat once a week. Quotes may appear in a case study **only with your OK**, and we will show you before it is public.
- Tell us whenever it gets in your way.

## What we promise

- It never blocks your merge.
- It reads only what [PRIVACY.md](PRIVACY.md) says. You can stop any time by uninstalling the app and deleting your team.
