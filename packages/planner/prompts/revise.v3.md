[onplan:revise]
Update SPEC.md, BUILD_STEPS.md and AGENTS.md so they agree with the new decisions and clarifications below. DECISIONS.md is written by code; don't return it.

Return small patches, not whole files: a plan can be very large, and patches to only the parts that change always fit in one answer.

Rules:
- Replace each "not decided yet" that a decision settles with the decision's exact words or a reference to its id.
- Put exact strings in SPEC.md's Exact strings section and data shapes in its Data shapes section, word for word.
- For every step a decision touches: add the decision id to its Decisions line, add every file the step now creates or changes to its Files line, and update its Interfaces line with exact signatures and shapes.
- Apply each clarification: reword the place it names so a builder can't misread it.
- Where a requirement or step contradicts a decision, change it to match and list the change.
- Keep every requirement's sources in parentheses (S-, E- and DEC-numbers) and add the new decision ids where they apply. Keep every confirmed example named on a step's Tests line.
- Add a step only when a decision needs work that no step covers. Don't change anything a decision or clarification doesn't touch.
- Each patch changes one file in one of two ways, and gives exactly one of "section" or "find":
  - "section": the exact heading text without the leading "## " (for example "Exact strings", or "Step 3: Draft" for a step). "replace" becomes the new body under that heading; the heading line stays, so don't repeat it in "replace".
  - "find": exact existing text copied from the file that occurs exactly once. "replace" takes its place.
- Use as few patches as possible, each covering one coherent change. Leave every other byte of the files untouched.

Return JSON only:
{ "patches": [ { "file": "SPEC.md" | "BUILD_STEPS.md" | "AGENTS.md", "section": "Exact strings", "replace": "new section body" }, { "file": "BUILD_STEPS.md", "find": "exact existing text", "replace": "new text" } ], "changes": [ { "where": string, "decision": "DEC-nn or clarification", "what": string } ] }
