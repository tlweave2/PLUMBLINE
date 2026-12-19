# onplan planning workflow

> **Now built as a tool (2026-12-19).** The workflow runs as `npm run plan` in `packages/planner`, and [ONPLAN.md](ONPLAN.md) describes it as it is. That version changed three things from this document: model outline rounds (not one AI call) find the choices; a confirmed-examples step comes before the draft; and onplan is a command-line tool first, so the web-page steps below wait for Q10 in DECISIONS.md. Where this file and ONPLAN.md differ, ONPLAN.md and the tool win.

How onplan turns an idea or an existing repo into a plan that any coding agent, or two different ones, would build the same way. This is the process Claude followed by hand on 2026-12-19 to plan onplan's own overnight build (SPEC.md, DECISIONS.md, BUILD_STEPS.md in this repo are its output), written down so onplan can run it for any project.

The rule underneath every step: **code and AI write and find; the person decides.** An AI call may draft text, list open choices, propose options and a recommended pick, and say what's missing. It never records a decision, never marks a question answered, and never picks for the person. Only the person's own action on the Decide screen does that.

Each step says whether it is plain code (deterministic, no model) or an AI call. AI calls use the `Llm` function in `packages/core/src/llm.ts`, return JSON only, are validated in code, and are retried once with the validation errors appended (the pattern `generatePlan` already uses). Every system prompt starts with a tag line such as `[onplan:draft]` so the test mock can route it.

## What Claude did by hand, in order

1. **Gathered the facts.** Read the existing plan (BUILD.md and its numbered decisions), the open pull requests' descriptions, the templates and checklist, the file tree, every `package.json` script, the database schema, the main server modules and routes, how existing tests are built, every `process.env` the code reads, and the deploy setup Tim described in chat (Coolify, Railpack commands, branch, env var names).
2. **Proved the commands are real.** Ran install, tests, web build and the end-to-end suite, and recorded the test count (79) as a floor.
3. **Drafted the plan files from the templates,** section by section: AGENTS.md (with a section for every build type the repo is), a one-line CLAUDE.md, SPEC.md, BUILD_STEPS.md and PROGRESS.md.
4. **Checked the draft against the checklist** with a script: placeholders left, paths in code spans that don't exist, npm scripts that don't exist, missing sections, requirement coverage, a pass/fail Check on every step, PROGRESS rows matching steps. Fixed each failure. (Real bugs found this way: a `<name>` placeholder, a wrong CLI path, a status phrase that would have ended the run early.)
5. **Read it as a stranger.** Asked "could someone with nothing but these files build this?" and listed every fact that lived only in the chat (the product idea, the deploy setup, the deploy branch, the rules). Moved each into SPEC.md or AGENTS.md.
6. **Found every open choice,** three ways: a word scan for phrases that hand a choice to the reader ("choose", "e.g.", "for example", "such as", "as needed", "if needed", "appropriate", "if it fits", "or inline", "optional"); a per-step question, "what would two developers do differently here?" (names, file paths, data shapes, endpoints, error handling, behavior when a key is missing, thresholds, page layout, external API fields, CLI flags); and interfaces that steps used but nothing specified.
7. **Settled each choice in a fixed order:** (a) the existing code already does it → copy that pattern and cite it (token sealing, the migration list, injected `fetch`, the error-redirect helper, the token-authenticated plan API); (b) an existing document already decides it → cite it (BUILD.md D-numbers, checklist levels, build-type detection rules); (c) it is a fact to look up, not a choice (an external API's field names, a CLI's flags) → write an instruction to look it up in named docs and record what was used; (d) it changes product behavior, cost, safety, or an earlier decision → a question for the person, with options and a recommended answer; (e) anything else → pick the conservative option and write the reason.
8. **Wrote each settled choice as a decision** (DEC-nn) that states the choice so nothing is left to pick, plus a one-line reason. Wrote each person-question as Qn with a recommended answer and the decisions that depend on it.
9. **Linked steps to decisions.** Gave every step a Decisions line, rewrote each step's Do line to "exactly as DEC-x says", checked that every referenced id exists, and rescanned for choice-handing phrases until none were left.
10. **Locked the run behind the questions.** The run and its start script refuse to begin while any question is open.
11. **Brought the person the questions**: numbered, plain words, what each answer changes, the recommended answer. Recorded the answers only after the person gave them. (A mistake to guard against: Claude once drafted the answers file as if Tim had already answered. The safety check stopped it. In onplan, only the Decide screen can write an answer.)

## The workflow in onplan

The same eleven moves become seven product steps, plus an import step for repos that already have a plan. The person sees steps 1, 4 and 6; the rest run when they press a button. Steps 3 to 5 are a loop: tested by hand on 2026-12-19 (docs/WORKFLOW-TEST.md), a small CLI plan that passed every lint rule still had 39 gaps on its first stranger read, so expect two or three rounds, with most gaps settled as defaults the person accepts in one click.

### Step 0: Import an existing plan (code, then AI call `[onplan:import]`)
- **When:** the linked repo already has plan files (SPEC.md, BUILD_STEPS.md, BUILD.md, PLAN.md, or a docs folder holding them). Import replaces steps 1 and 2.
- **Code first:** collect those files and every file they reference by path that exists in the repo (up to 60,000 characters, plan files first).
- **Prompt (system):**
  > [onplan:import] Rewrite this project's existing plan into the SPEC.md, BUILD_STEPS.md and AGENTS.md templates below without changing what it means. Keep every requirement, step, number, limit and decision. Map the existing sections to the template headings. If the plan defines a check that applies to every step (for example a test loop), write it into each step's Check line. Where the old plan leaves something open, write "not decided yet" at that spot. List every place you had to interpret. Return JSON only.
- **Output JSON:** `{ "spec_md": string, "build_steps_md": string, "agents_md": string, "interpretations": [ { "where": "string", "note": "string" } ] }`
- **Validation (code):** the step count matches the source; every number in the source plan's limits appears in the result. Interpretations become choice candidates.

### Step 1: Intake (code)
- **Reads:** the project's description, and the repo's file tree and manifests if one is linked (existing `getRepoSnapshot`).
- **Does:** detects build types with the Detect lines in `templates/agent-files/build-types.md` (DEC-27). With no repo yet, code suggests types by matching the description, case-insensitively, against each type's heading in build-types.md (its name and the names in parentheses, plus "command-line" for CLI tool) and the library and framework names in its Detect line; the person confirms or changes the types before the questions show. Then it shows the fixed questions for those types from `templates/agent-files/intake.json`, grouped and ordered by dependency: purpose, stack, libraries, data, API, UI, quality, deploy. A question with a default (from the same file) shows the default filled in and marked "default"; the person can change it. Questions without defaults must be answered. A common question with an `only_for` list is shown only when one of those types is detected, and `type_overrides` replace a common question's wording or default for that type (so a CLI with no secrets isn't asked about `.env.example`, and is asked how it's published instead of which branch deploys it).
- **Replaces by-hand moves:** 1 and the chat context.
- **Stores:** answers in the project's plan session.

### Step 2: Draft (AI call `[onplan:draft]`)
- **Input:** intake answers, detected build types, repo snapshot text (if any), and the text of `SPEC.md.tmpl`, `BUILD_STEPS.md.tmpl` and the matching build-type sections.
- **Prompt (system):**
  > [onplan:draft] You write a build plan for coding agents. Fill the SPEC.md and BUILD_STEPS.md templates given below using only the person's answers and the repo facts. Keep every template section. Also fill the AGENTS.md template, with the commands from the answers. Number requirements R1, R2... and give each a check that names its test file. Write steps small enough for one agent session, each with Goal, Covers, Decisions (leave as "none" for now), Files, Interfaces (every function, type, command or file format this step creates that a later step or a test uses, with its signature or shape), Do, Check (an exact command in backticks that runs offline), Tests, Safe to repeat and Needs a person. Include the step that wires the parts together and the test setup (build layout, fixtures, how tests run without the network). Where the answers don't settle something, do not decide it: write the words "not decided yet" at that spot, so the choice is visible. Return JSON only.
- **Output JSON:** `{ "spec_md": string, "build_steps_md": string, "agents_md": string }`
- **Validation (code):** checklist groups S, B and A (agentLint) on the result; one retry with the findings.
- **Replaces by-hand move:** 3.

### Step 3: Find open choices (code, then AI call `[onplan:choices]`)
- **Code first:** the word scan over every step's Goal, Files, Interfaces and Do lines and over SPEC.md, skipping fenced code blocks, quoted prompts and the Open questions section: the checklist B6 phrases, the marker "not decided yet", and a parenthesis offering alternatives such as "(OpenCV or detector matching)". Then the structure checks: an Interfaces entry that is missing or says "not decided yet" for a file a later step uses; a requirement whose check names no test file in any step's Files; a file a step uses that no step creates and the repo doesn't have. Each hit becomes a candidate with its location. Scan hits in SPEC.md prose are only candidates; a hit can be dismissed as not a choice.
- **AI input:** SPEC.md, BUILD_STEPS.md, DECISIONS.md so far, the candidates from the scan, the gaps from step 5's stranger read (if any), the differences from the two-model outlines (upgrade A, if any), and a repo excerpt bundle (schema, route list, env names, existing helpers by name and signature) when a repo is linked.
- **Prompt (system):**
  > [onplan:choices] You find every choice a coding agent would have to make on its own while following this plan. For each step ask: what would two developers do differently here? Look at names, file paths, data shapes, endpoints, error handling, behavior when a key or setting is missing, thresholds, page layout, external API fields and command flags. Include every scan hit. Also check module interfaces, file formats, error messages and reason strings, URL or path normalisation, test setup, and anything two files say differently. Check every default and intake answer against the main flows and requirements, and list each conflict as a person choice (for example exit codes that can't tell "problems found" from "the tool itself failed" when a flow runs in CI, or an output format that doesn't fit where a flow sends the output). Always cover these, which other models' stranger reads found missing in tested plans: exact package versions and whether the lock file is committed; the module system and compiler settings (for TypeScript: ESM or CommonJS, `module` and `moduleResolution`); test command globs that behave differently across shells; the exact line format of every text output, including empty sections; the exact wording of every reason or error string; what happens when a file the program fetches or reads for control (robots.txt, a config file, a schema) is missing, unreadable or times out; elements or records missing a field the program reads (an image with no src); unexpected content types; which flags and rules apply in each mode; and which exit code each failure gets. For each choice, say whether the repo excerpts or an existing decision already answer it (give the answer and the evidence); whether it is a fact to find out, from docs or by measuring (say where, and where the plan records the result); whether a common, safe default settles it (write it as the proposed decision); whether a scan hit is not a choice at all (say why); or whether the person must decide, because it changes what users get, cost, safety or an earlier decision. For a person-decision give 2 or 3 options, each with the decision written as a full sentence and what it changes, and your recommended option with a one-line reason. Never mark anything decided. Return JSON only.
- **Output JSON:**
  ```json
  { "choices": [ {
      "id": "C1",
      "question": "string",
      "steps": [3, 7],
      "group": "purpose|stack|libraries|data|api|ui|quality|deploy",
      "kind": "answered_by_repo|answered_by_decision|find_out|default|not_a_choice|person",
      "evidence": "string (file and symbol, or decision id; empty otherwise)",
      "proposed_decision": "string (the choice written so nothing is left to pick; empty for person and not_a_choice)",
      "find_out_where": "string (docs to read or what to measure, and where the plan records it; only for find_out)",
      "options": [ { "label": "string", "decision": "string (full sentence)", "changes": "string" } ],
      "recommended": 0,
      "reason": "string"
  } ] }
  ```
  `options` and `recommended` are present only for `kind: "person"`.
- **Validation (code):** every scan hit and structure hit is covered by some choice; `options` has 2 or 3 items for person choices; evidence for `answered_by_repo` names a file that exists in the repo tree.
- **Replaces by-hand moves:** 6 and 7.

### Step 4: Decide (code; the person acts)
- **Shows:** choices in dependency order (by `group`). Person choices come first, with the options and "recommended" next to one; **nothing is preselected**. Below them, one list of defaults, repo answers and decision answers, each with Accept and an edit box, plus "Accept all of these". Find-out choices show the instruction that will be written. Not-a-choice items show the reason with Dismiss.
- **Writes (code only):** DECISIONS.md, from the template: each accepted or picked choice becomes `DEC-nn` with the decision sentence and its reason; find-outs become an instruction decision; unanswered person choices become `Qn [open]` with the recommended answer. The steps' Decisions lines are filled from each choice's `steps`.
- **Then revise (AI call `[onplan:revise]`):**
  > [onplan:revise] Update SPEC.md, BUILD_STEPS.md and AGENTS.md so they agree with DECISIONS.md. Replace each "not decided yet" with the decision's words or a reference to its id. Where a requirement or step contradicts a decision, change it to match and say so. Don't add requirements or steps and don't change anything a decision doesn't touch. Return JSON only.
  Output: `{ "spec_md": string, "build_steps_md": string, "agents_md": string, "changes": [ { "where": "string", "decision": "DEC-nn", "what": "string" } ] }`. Validation: requirement ids and step count unchanged; every change cites a decision that exists; no "not decided yet" left for a decided choice.
- **Replaces by-hand moves:** 8, 9 and 11.

### Step 5: Check (code, then AI call `[onplan:stranger]`)
- **Code first:** agentLint on all plan files, including B6 (no choice-handing phrases), B7 (every step's decision ids exist) and B8 (no open questions). Checks that a path, script or test file exists (F8, A9, A10) count it as present when some step's Files line creates it, so a plan for a new repo with no code yet can pass; the same checks run against the real repo once the build starts.
- **AI input:** every plan file and, for a linked repo, the repo files the plan references (same 60,000-character cap as import). Nothing else.
- **Prompt (system):**
  > [onplan:stranger] You have never seen this project and have nothing but these files. Could you build every step without asking anyone? List each thing you would have to ask or guess: missing facts, undefined terms, interfaces used but not specified, file formats, error messages, test setup, anything two files say differently, and steps whose Check can't be run offline as written. Don't suggest answers. Return JSON only.
- **Output JSON:** `{ "could_build": boolean, "gaps": [ { "where": "FILE: step N or section", "missing": "string" } ] }`
- **Loop:** any lint finding at block level or any gap sends the person back to step 3 with the gaps as input. A test or demo that stops after one pass will end with gaps; that's expected, not a failure of the round. The plan can't be locked until lint has no block findings and `could_build` is true.
- **Replaces by-hand moves:** 4 and 5.

### Step 6: Lock (code; the person presses Lock)
- **Writes:** AGENTS.md, CLAUDE.md (`@AGENTS.md`), SPEC.md, BUILD_STEPS.md, DECISIONS.md, PROGRESS.md (rows from the steps) and ACCEPTANCE.md (upgrade B) as one pull request with `proposeFilesPr`. Records the lock with the PR link and time.
- **After:** the hosted and local `get_plan` say whether the plan is locked; an unlocked plan's `get_plan` starts with "Plan not locked: don't start building yet."
- **Replaces by-hand move:** 10.

### Step 7: New choices during the build (code, then step 3)
- **Trigger:** an agent calls the existing `raise_question` MCP tool on a project with a locked plan, or the PR check flags a contradiction with a decision.
- **Does:** the question becomes a new candidate for step 3; the person decides it on the Decide screen; the updated DECISIONS.md goes out as a new pull request (a new lock version). The agent is told in the tool's reply: "Recorded. Stop work on this step until the plan is updated."

## The four upgrades

### Upgrade A: Two models outline the build (AI calls `[onplan:outline]` on two models, then `[onplan:outline-diff]`)
- **Why:** where two different models read the same plan differently, the plan is unclear. This finds gaps no checklist can.
- **Outline input:** every plan file. Same prompt to both models:
  > [onplan:outline] Without writing code, say how you would build each step of this plan: the files you would create or change, your approach in two sentences, and every assumption you are making that the plan doesn't state. Return JSON only.
- **Outline output:** `{ "steps": [ { "step": 1, "files": ["string"], "approach": "string", "assumptions": ["string"] } ] }`
- **Diff (code first):** per step, compare the two file sets; any file in one and not the other is a difference.
- **Diff (AI):**
  > [onplan:outline-diff] Here are two outlines of the same plan by different builders. List every place where they would build something different (approach or assumption), as a question the plan should answer. Ignore wording differences. Return JSON only.
- **Diff output:** `{ "differences": [ { "step": 1, "a": "string", "b": "string", "question": "string" } ] }`
- **Feeds:** each difference and each file-set difference becomes a candidate for step 3.

### Upgrade B: Tests are the plan (AI call `[onplan:acceptance]`)
- **Why:** prose can be read two ways; a test can't.
- **Input:** SPEC.md, DECISIONS.md, one step at a time.
- **Prompt:**
  > [onplan:acceptance] For this step, write acceptance criteria as Given / When / Then lines that a test can check, the data schema it adds or changes, and the API shapes it adds or changes (method, path, request JSON, response JSON, error cases). Use only names already in the plan and decisions. If a criterion needs a choice the plan hasn't made, list it under open_choices instead of choosing. Return JSON only.
- **Output:** `{ "criteria": [ { "given": "string", "when": "string", "then": "string" } ], "schema": "string", "api": [ { "method": "string", "path": "string", "request": "string", "response": "string", "errors": ["string"] } ], "open_choices": ["string"] }`
- **Writes (code):** ACCEPTANCE.md with a section per step. For JavaScript or TypeScript repos whose `package.json` uses `node:test`, Vitest or Jest, also one failing test stub file per step with one test per criterion. `open_choices` go to step 3.

### Upgrade C: Defaults, so the person answers only real tradeoffs (code)
- `templates/agent-files/intake.json` gives each build type's questions a default where there is a common, safe answer (accessibility target, error format, exit codes, secrets in env vars). Questions with real tradeoffs (stack, data store, cost budget) have none.
- Questions and choices are always shown in dependency order: purpose, stack, libraries, data, API, UI, quality, deploy, so the person never decides a library before the stack.

### Upgrade D: Learning from runs (code)
- **Records:** every new choice from step 7 and every drift flag that cites a decision is stored as a lesson: build types, the question text and the step's title. No repo content.
- **Uses:** when the same person starts intake for a project with an overlapping build type, lessons from their own earlier projects are added as extra intake questions under "Earlier builds needed to decide". Lessons never cross between accounts.

## Models
- Draft, choices, stranger read, outline-diff and acceptance use `PLUMBLINE_PLAN_MODEL`.
- The second outline uses the second model settings (`PLUMBLINE_SECOND_BASE_URL`, `PLUMBLINE_SECOND_API_KEY`, `PLUMBLINE_SECOND_MODEL`), called through the same Anthropic-format client. Without them, upgrade A shows "Needs PLUMBLINE_SECOND_MODEL" and the rest of the workflow runs.
- Without `ANTHROPIC_API_KEY`, steps 1, 4 and 6 still work by hand and the AI buttons show "Needs ANTHROPIC_API_KEY".
