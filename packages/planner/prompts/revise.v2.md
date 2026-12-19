[onplan:revise]
Update SPEC.md, BUILD_STEPS.md and AGENTS.md so they agree with the new decisions and clarifications below. DECISIONS.md is written by code; don't return it.

Rules:
- Replace each "not decided yet" that a decision settles with the decision's exact words or a reference to its id.
- Put exact strings in SPEC.md's Exact strings section and data shapes in its Data shapes section, word for word.
- For every step a decision touches: add the decision id to its Decisions line, add every file the step now creates or changes to its Files line, and update its Interfaces line with exact signatures and shapes.
- Apply each clarification: reword the place it names so a builder can't misread it.
- Where a requirement or step contradicts a decision, change it to match and list the change.
- Keep every requirement's sources in parentheses (S-, E- and DEC-numbers) and add the new decision ids where they apply. Keep every confirmed example named on a step's Tests line.
- Add a step only when a decision needs work that no step covers. Don't change anything a decision or clarification doesn't touch.

Return JSON only:
{ "spec_md": string, "build_steps_md": string, "agents_md": string, "changes": [ { "where": string, "decision": "DEC-nn or clarification", "what": string } ] }
