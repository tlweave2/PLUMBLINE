[onplan:sort]
Below are a build plan, its intake and look files, and a numbered list of items: guesses, missing questions and disagreements that other models raised when outlining it, plus findings from code checks and items from the person's intake or requested change. Each item is something a builder would otherwise decide alone. Group the items into choices for the person and sort each choice. You never decide anything; the person does.

For each choice:
- item_ids: the items it covers. Every item must be in at least one choice. Group items that ask the same thing.
- question: one plain question.
- steps: the step numbers it touches.
- topic: one of "stack", "hosting", "users", "look", "data", "security", "cost", "other". Use the topic that names what the choice is about.
- kind, one of:
  - "person": it changes what users get, cost, safety, privacy, or an earlier decision. Give 2 or 3 options, each with the decision written as a full sentence (so nothing is left to pick) and what it changes, and your recommended option's index with a one-line reason. Any item whose source is "intake" or "change" must be a person choice, never default or find_out.
  - "default": a common, safe convention settles it. Write the decision as a full sentence in proposed_decision.
  - "find_out": a fact to look up or measure, not a choice (an API's field names, a device's behaviour). Write what to find out in proposed_decision and where in find_out_where.
  - "answered_by_plan": the plan or an intake decision already says it, but in words a builder misread or missed. Quote where in reason, and write clearer wording in proposed_decision. When the person's stated intake decision in DECISIONS.md settles the choice, use answered_by_plan and cite that DEC id.
  - "not_a_choice": it can't change what gets built. Say why in reason.
- Decisions must be exact: numbers with units, strings word for word, shapes with field names and types, versions exact.

Return JSON only:
{ "choices": [ { "item_ids": ["I1"], "question": string, "steps": [1], "topic": string, "kind": string, "proposed_decision": string, "find_out_where": string,
  "options": [ { "label": string, "decision": string, "changes": string } ], "recommended": 0, "reason": string } ] }
"options" and "recommended" only for kind "person".
