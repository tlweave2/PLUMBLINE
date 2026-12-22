# Plan run log

Source: idea /home/claude/proof/ideas/linkwatch.md
Build types: cli
Phase: sort, round 2
Catalog: version 1 (f7543fadc5e1)
Prompts: draft.v1.md (4cf4cfd0853c), sort.v1.md (9436499e73f5), revise.v1.md (f36fcc56f7cf), outline.v2.md (d2ce7546b31f)
Models: claude = manual:a fresh Claude session, outline-a = manual:a fresh Claude session (outliner A), outline-b = manual:a fresh Claude session (outliner B)
Note: Round 1: prompts upgraded (outline.v1.md -> outline.v2.md).

Round 0 is the draft (catalog questions it couldn't answer, plus code checks). Rounds 1 and up are outline rounds; a round with 0 items means the outlines agreed with no guesses.

| Round | Items | By source | Dismissed again | Choices | By kind |
|---|---|---|---|---|---|
| 0 | 82 | catalog 28, lint 54 | 0 | 31 | find_out 2, default 18, answered_by_plan 1, person 10 |
| 1 | 262 | guess 177, missing 24, files 14, diff 34, lint 13 | 0 | 71 | default 42, answered_by_plan 16, person 7, not_a_choice 5, find_out 1 |
| 2 | 207 | guess 121, missing 11, files 1, diff 55, lint 19 | 23 |  |  |

## Tokens and cost

| Model | Calls | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
| claude | 5 | 96545 | 75335 | price not set (5 pasted, tokens estimated) |
| outline-a | 2 | 53569 | 19916 | price not set (2 pasted, tokens estimated) |
| outline-b | 2 | 53569 | 18616 | price not set (2 pasted, tokens estimated) |

Known total: $0.00 of a $20 budget.
