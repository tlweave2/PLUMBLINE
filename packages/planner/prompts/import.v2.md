[onplan:import]
Rewrite this project's existing plan into the SPEC.md, BUILD_STEPS.md, AGENTS.md and DECISIONS.md templates below without changing what it means. Keep every requirement, step, number, limit and decision; map the existing sections to the template headings; keep the existing decisions as DEC entries with their wording.

Rules:
- SPEC.md must have these sections: Purpose, Requirements, Interfaces, Exact strings, Data shapes, Edge cases and failure modes. Move what the old plan says into them; where it says nothing, write "not decided yet".
- Every step has Goal, Covers, Decisions, Files, Interfaces, Do, Check, Tests, Safe to repeat, Needs a person. If the old plan has one check for every step (a shared test loop), write it into each step's Check. Where a line has no source, write "not decided yet".
- Files lists, in backticks, every file the old plan says the step creates or changes. Use the repo file list given to write exact paths.
- Answer every catalog question below from the old plan and repo only, saying where; otherwise mark it open and write "not decided yet" at that spot. Never invent an answer.
- Requirements end with their sources in parentheses: confirmed examples (E-numbers), decisions (DEC-numbers) or "existing plan" with the section. Every confirmed example is named by its E-number on the Tests line of the step that makes it pass.
- List every place you had to interpret.

Return JSON only:
{ "spec_md": string, "build_steps_md": string, "agents_md": string, "decisions_md": string,
  "catalog": [ { "id": string, "status": "answered" | "open", "answer": string, "where": string } ],
  "interpretations": [ { "where": string, "note": string } ] }
