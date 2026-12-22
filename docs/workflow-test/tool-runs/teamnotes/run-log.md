# Plan run log

Source: idea /home/claude/proof/ideas/teamnotes.md
Build types: web, api, deploy
Phase: sort, round 2
Catalog: version 1 (f7543fadc5e1)
Prompts: draft.v1.md (4cf4cfd0853c), sort.v1.md (9436499e73f5), revise.v1.md (f36fcc56f7cf), outline.v2.md (d2ce7546b31f)
Models: claude = manual:a fresh Claude session, outline-a = manual:a fresh Claude session (outliner A), outline-b = manual:a fresh Claude session (outliner B)
Note: Round 1: prompts upgraded (outline.v1.md -> outline.v2.md).

Round 0 is the draft (catalog questions it couldn't answer, plus code checks). Rounds 1 and up are outline rounds; a round with 0 items means the outlines agreed with no guesses.

| Round | Items | By source | Dismissed again | Choices | By kind |
|---|---|---|---|---|---|
| 0 | 112 | catalog 34, lint 78 | 0 | 36 | find_out 1, default 19, person 13, answered_by_plan 1, not_a_choice 2 |
| 1 | 355 | guess 222, missing 45, files 12, diff 68, lint 8 | 1 | 118 | default 91, answered_by_plan 13, not_a_choice 6, person 6, find_out 2 |
| 2 | 300 | guess 186, missing 22, files 2, diff 77, lint 13 | 22 |  |  |

## Tokens and cost

| Model | Calls | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
| claude | 5 | 112968 | 92335 | price not set (5 pasted, tokens estimated) |
| outline-a | 2 | 67566 | 23642 | price not set (2 pasted, tokens estimated) |
| outline-b | 2 | 67566 | 23060 | price not set (2 pasted, tokens estimated) |

Known total: $0.00 of a $20 budget.
