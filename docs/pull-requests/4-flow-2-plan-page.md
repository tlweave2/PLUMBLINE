Stacked on `overnight/flow-1-skeleton`. Merge the earlier ones first. Prompt 2 of the front end rewrite.

## Before

- The plan page was one long file, and most questions arrived empty: every item had to be ticked or typed before the button worked.
- Stack, users and cost choices each needed their own tick, with no reason shown.
- A working job showed one line of text and reloaded the whole page.

## After

- **One page per step**, each with "Now" and "Next" lines and one button.
- **Check:** the summary and the examples. "Looks right" accepts them; "Change something" on any item takes your words, or leaves an example out.
- **Choices:** every answer is already picked, with the reason. The ones that change cost, users or how it's built come first, under one **Confirm these** box. Questions the plan already answers are folded away. Later rounds say "Round 1: 2 new choices" and show only those.
- **Look:** fine unless you press Change.
- **Waiting:** the page asks for progress every 3 seconds and moves on by itself. It says so when it can't reach onplan. A failed step shows the error and Try again.
- The Idea step stays lit while the first job runs.

## How

- `packages/server/src/planform.ts` turns each form into answers. What you write always wins over the picked answer.
- New route `GET /api/projects/[id]/status` (members only), in docs/API.md.
- DEC-94: the planner's rule that sensitive choices are never silently accepted still holds. The server refuses the form without the Confirm tick.
- The page reads the job before the plan (`planNow`). Reading them the other way made a finished plan show "This plan stopped partway" about once in 20 runs, and stay there. A test forces that timing.
- Project names made from an idea no longer end in a loose word ("Tool that counts words in a").

## Checks

| Command | Result |
|---|---|
| `npm test` | core 158, mcp 35, server 155, planner 51 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 123 checks pass |
| `npm run e2e:browser` | 25 of 25 pass on the last run |
| `npm run plan -- --check` | the plan and the code agree |

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
