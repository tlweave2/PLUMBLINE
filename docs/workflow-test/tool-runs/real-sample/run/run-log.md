# Plan run log

Source: idea C:\Users\weave\PLUMBLINE\docs\workflow-test\tool-runs\real-sample\idea.md
Build types: cli
Phase: done, round 2
Catalog: version 1 (75daaff440a2)
Prompts: intent.v1.md (cb3f3547004f), draft.v2.md (2c6b98321f05), sort.v1.md (532a7c81aaf3), outline.v3.md (9e421fcb8e8c), revise.v3.md (2304d591aa33), preview.v1.md (77747b9b472b), generalize.v1.md (f26cdb9d0ac0)
Models: claude = anthropic:claude-sonnet-5-5, claude-outline = anthropic:claude-haiku-5-5, deepseek = anthropic:deepseek-chat


Round 0 is the draft (catalog questions it couldn't answer, plus code checks). Rounds 1 and up are outline rounds. The loop stops when an outline round finds no guesses a user or a test would notice, or when maxRounds is reached; either way what's left is listed below.

| Round | Items | By source | Dismissed again | Choices | By kind |
|---|---|---|---|---|---|
| 0 | 2 | lint 2 | 0 | 1 | not_a_choice 1 |
| 1 | 2 | guess 2 | 2 | 1 | person 1 |
| 2 | 0 | none | 2 |  |  |
| 2 | 0 | none | 2 |  |  |

## Exit

The outline round found no guesses a user or a test would notice.

Nothing left open.

## Tokens and cost

| Model | Calls | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
| claude | 6 | 20088 | 5956 | price not set (6 pasted, tokens estimated) |
| claude-outline | 2 | 7731 | 970 | price not set (2 pasted, tokens estimated) |
| deepseek | 2 | 7731 | 976 | price not set (2 pasted, tokens estimated) |

Known total: $0.00 of a $10 budget.
