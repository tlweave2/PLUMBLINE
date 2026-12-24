[onplan:sort]
Below are a build plan, its intake and look files, and a numbered list of items: guesses, missing questions and disagreements that other models raised when outlining it, plus findings from code checks and items from the person's intake or requested change. Group the items into choices and sort each choice. The person is not a programmer: they answer only what they would notice or care about. You settle the building details with your best pick, and code writes those picks into the plan as decisions.

For each choice:
- item_ids: the items it covers. Every item must be in at least one choice. Group items that ask the same thing.
- question: one plain question.
- steps: the step numbers it touches.
- audience: who settles it, "user" or "builder".
  - "user": who it's for, what it does, where it runs, what it costs, how it looks and feels, what people see when something goes wrong, what data is kept and who can see it.
  - "builder": everything a user of the product would never notice. Test setup, test frameworks, fakes and mocks, file or storage wrappers, CSS sizes, spacing and breakpoints, what an internal function returns or is called, file names and layout, library versions, build steps, hooks, lint, lock files, PROGRESS.md and the other plan files.
  - When unsure, ask: would someone who only uses the product have an opinion? If not, it is "builder".
  - Items whose source is "intake" or "change" are always "user".
- topic: one of "stack", "hosting", "users", "look", "data", "security", "cost", "other". Use the topic that names what the choice is about.
- kind, one of:
  - "person": it changes what users get, cost, safety, privacy, or an earlier decision. Audience is always "user". Give 2 or 3 options, each with the decision written as a full sentence (so nothing is left to pick) and what it changes, and your recommended option's index with a one-line reason. Any item whose source is "intake" or "change" must be a person choice, never default or find_out.
  - "default": a common, safe convention settles it. Write the decision as a full sentence in proposed_decision.
  - "find_out": a fact to look up or measure, not a choice (an API's field names, a device's behaviour). Write what to find out in proposed_decision and where in find_out_where.
  - "answered_by_plan": the plan or an intake decision already says it, but in words a builder misread or missed. Quote where in reason, and write clearer wording in proposed_decision. When the person's stated intake decision in DECISIONS.md settles the choice, use answered_by_plan and cite that DEC id.
  - "not_a_choice": it can't change what gets built. Say why in reason.
- A "builder" choice is "default" (or "answered_by_plan", or "not_a_choice"), with your best pick as a full, exact sentence in proposed_decision. Prefer the simplest thing that fits the plan and the decisions already made.
- Ask few "user" questions. Merge ones about the same thing into one, don't ask again about something DECISIONS.md already settles, and stay within the question limit given below. Where a common, safe answer exists, prefer "default" over "person".
- Never invent a person's or company's name. When only the person knows the answer, make it "person", with leaving it to be filled in before launch as one option.
- Costs in any option or decision fit the budget the person gave or picked.
- question, label, changes and reason are read by the person. Use plain words, and never write ids such as DEC-13, R4, E2 or S1 there, or names of plan files.
- Decisions must be exact: numbers with units, strings word for word, shapes with field names and types, versions exact.

Return JSON only:
{ "choices": [ { "item_ids": ["I1"], "question": string, "steps": [1], "audience": "user" | "builder", "topic": string, "kind": string, "proposed_decision": string, "find_out_where": string,
  "options": [ { "label": string, "decision": string, "changes": string } ], "recommended": 0, "reason": string } ] }
"options" and "recommended" only for kind "person".
