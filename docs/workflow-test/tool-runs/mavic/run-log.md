# Plan run log

Source: repo /home/claude/proof/mavic
Build types: mobile, api, hardware, ai, library
Phase: answer, round 1
Catalog: version 1 (f7543fadc5e1)
Prompts: import.v1.md (4df1b7d426df), sort.v1.md (9436499e73f5), revise.v1.md (f36fcc56f7cf)
Models: claude = manual:a fresh Claude session, outline-a = manual:a fresh Claude session (outliner A), outline-b = manual:a fresh Claude session (outliner B)
Note: Round 1: prompts upgraded (outline.v1.md -> outline.v2.md).

Round 0 is the draft (catalog questions it couldn't answer, plus code checks). Rounds 1 and up are outline rounds; a round with 0 items means the outlines agreed with no guesses.

| Round | Items | By source | Dismissed again | Choices | By kind |
|---|---|---|---|---|---|
| 0 | 132 | catalog 64, lint 68 | 0 | 62 | find_out 3, default 35, answered_by_plan 15, person 6, not_a_choice 3 |
| 1 | 606 | guess 253, missing 61, files 37, diff 233, lint 22 | 8 | 169 | answered_by_plan 25, find_out 8, default 116, person 16, not_a_choice 4 |

## Tokens and cost

| Model | Calls | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
| claude | 5 | 240748 | 160515 | price not set (5 pasted, tokens estimated) |
| outline-a | 1 | 65380 | 26036 | price not set (1 pasted, tokens estimated) |
| outline-b | 1 | 65380 | 22177 | price not set (1 pasted, tokens estimated) |

Known total: $0.00 of a $20 budget.
