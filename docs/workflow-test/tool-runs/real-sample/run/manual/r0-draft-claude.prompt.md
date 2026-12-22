# r0-draft-claude

Paste everything between the two lines into a fresh chat with claude-sonnet-5-5. Save its whole answer as:
r0-draft-claude.answer.md (in this folder). Then run the same plan command again.

---

## Instructions

[onplan:draft]
You write a build plan that coding agents will follow with nothing else to go on. Fill the SPEC.md, BUILD_STEPS.md, AGENTS.md and DECISIONS.md templates given below, using only the idea or repo text you are given, the person's confirmed intent (INTENT.md) and confirmed examples (EXAMPLES.md).

Rules:
- Keep every template section. SPEC.md must have these sections, each filled: Purpose, Requirements, Interfaces, Exact strings (every message, error, reason string and output line a user or a test reads, word for word), Data shapes (every file, record, message or table that one step writes and another reads, with field names and types), Edge cases and failure modes. Write "None." in a section only if the project truly has none.
- Number requirements R1, R2... Each gets a check that names its test file, and ends with its sources in parentheses: the idea sentences (S-numbers), confirmed examples (E-numbers) or decisions (DEC-numbers) it comes from, for example "(S2, E4)". A requirement with no source is invented; leave it out. Every idea sentence is cited by a requirement or listed under Out of scope with its S-number and the reason.
- Every confirmed example is an acceptance test: name its E-number on the Tests line of the step that makes it pass, with the test file.
- Copy the confirmed examples' outputs into Exact strings and Data shapes word for word; where INTENT.md lists the person's corrections, they win.
- Every step has all of these lines, none empty: Goal, Covers, Decisions, Files, Interfaces, Do, Check, Tests, Safe to repeat, Needs a person.
- Files lists, in backticks, every file the step creates or changes, including tests, fixtures, config, the entry point and lock files. A later step that changes a file an earlier step made lists it again.
- Interfaces gives the exact name, location and signature or shape of everything the step makes that a later step or a test uses. Write "None: nothing later uses this step's output." only when that is true.
- Check is an exact command in backticks that runs offline.
- Include the step that wires the parts together, the test setup (fixtures, fakes, no network), a .gitignore, and the lock file for any manifest.
- Answer every catalog question below for this project. You may answer only from the idea or repo text you were given; say where. Where the text doesn't settle it, do not decide: write the words "not decided yet" at that spot in the plan and mark the question open. Never pick a library, number, string or behaviour the text doesn't give; the person decides those.
- No "A or B" alternatives, no "e.g.", "such as", "for example", "if needed", "optional" or "TBD" in steps.
- DECISIONS.md: fill the template with no decisions yet; the Open questions section says "None."

Return JSON only:
{ "spec_md": string, "build_steps_md": string, "agents_md": string, "decisions_md": string,
  "catalog": [ { "id": "catalog question id", "status": "answered" | "open", "answer": "string (for answered)", "where": "where the idea or repo says it, or why it is open" } ] }


## Input

## INTENT.md (confirmed by the person)

# Intent

Confirmed by the person on 2026-12-22. Every requirement, decision and step traces to a sentence of the idea (S-numbers), a confirmed example (E-numbers) or a decision (DEC-numbers).

## Summary
- For: Developers and writers who need a URL slug from a title at the command line or in a script.
- Problem: Turning arbitrary title text into a clean lowercase hyphenated URL slug without hand editing or a dependency.
- Flow 1: Turn a title into a slug
- Flow 2: Print the slug as JSON
- Flow 3: Reject missing or empty input
- Not building: Reading from stdin
- Not building: Choosing which words to drop (stop words)
- Not building: Transliterating non-Latin scripts
- Not building: A web page or server
- Assumption: A slug lowercases the text, replaces each run of non-alphanumeric characters with one hyphen, and trims leading and trailing hyphens.
- Assumption: The argument order accepts the flags before or after the text, and --json goes to stdout with no other output.
- Assumption: Non-ASCII letters are treated as separators rather than transliterated, since the idea asks for no runtime dependencies.

## The idea, sentence by sentence

- S1: # Slug A command-line tool that turns a title into a URL slug.
- S2: Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0.
- S3: With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2.
- S4: With `--json` it prints {"slug":"hello-world"} to stdout.
- S5: It must run on Node 22 with no runtime dependencies.


## EXAMPLES.md (confirmed by the person)

# Examples

Confirmed by the person. Each one is an acceptance test: some step's Tests line names its E-number, and the build is not done until it passes.

## E1 (normal) Turn a title into a slug
- Given: slug "Hello, World!"
- Then: stdout: hello-world\n, stderr: empty, exit code 0

## E2 (edge) Turn a title into a slug
- Given: slug "  Many   spaces -- and_symbols__here  "
- Then: stdout: many-spaces-and-symbols-here\n, stderr: empty, exit code 0

## E3 (edge) Turn a title into a slug
- Given: slug "!!"
- Then: stdout: \n (empty line), stderr: empty, exit code 0

## E4 (normal) Print the slug as JSON
- Given: slug --json "Hello, World!"
- Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

## E5 (normal) Print the slug as JSON
- Given: slug "Hello, World!" --json
- Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

## E6 (edge) Print the slug as JSON
- Given: slug --json "!!"
- Then: stdout: {"slug":""}\n, stderr: empty, exit code 0

## E7 (error) Reject missing or empty input
- Given: slug
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

## E8 (error) Reject missing or empty input
- Given: slug ""
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

## E9 (error) Reject missing or empty input
- Given: slug --json
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2


## The idea's sentences, numbered for citing
S1: # Slug A command-line tool that turns a title into a URL slug.
S2: Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0.
S3: With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2.
S4: With `--json` it prints {"slug":"hello-world"} to stdout.
S5: It must run on Node 22 with no runtime dependencies.

## Build types detected
cli

## Catalog questions (answer every one)
- versions: Which exact version of every language, runtime, framework, library and tool is pinned (no ranges), and where is each pin written?
- lockfile: Which lock file records the installed versions, which step creates and commits it, and which install command uses it?
- gitignore: Which step creates .gitignore, and which dependency, build, cache and secret files does it list?
- module_system: Module system and compiler or build settings (for TypeScript: ESM or CommonJS, module, moduleResolution, rootDir, outDir), and how one build emits both the entry point and the tests at the paths the plan names?
- test_command: The exact test command, how it finds test files on every shell the team uses (quote globs or use a directory), and where tests live?
- test_isolation: How do tests run with no network and no real services: fixtures, fake servers or fake clients, and which step creates them?
- test_time: Which time limits, delays and retries are injectable so tests run fast, and what values do tests pass?
- interfaces: For every module, function, type, command or file one step makes and another step or a test uses: its exact name, location and signature or shape?
- data_shapes: For every file, record, message, payload or table that crosses steps: field names, types, required or optional, units and ranges?
- exact_strings: The exact wording of every message, error, reason string, label and output line a test or a user reads, including empty states?
- output_format: The exact layout of each output: line format, ordering, sorting, grouping, empty sections, trailing newline, pretty or compact JSON?
- errors_per_outcome: For each kind of failure (bad input, missing or unreadable file, network or service failure, internal crash), what the program does and what code or status it returns?
- input_formats: The exact format of every input file or request: encoding, one item per line or JSON, comments, blank lines, invalid entries, empty input?
- normalisation: How inputs such as URLs, paths, names or emails are normalised before comparing: case, trailing slash, default ports, query, fragments, whitespace?
- control_files_failing: What happens when a file or service the program reads for control (config, robots.txt, a schema, a remote settings call) is missing, unreadable, invalid or times out?
- limits: Every limit (counts, sizes, timeouts, rate, concurrency, retries): its number, what exactly it counts, and what happens when it's reached?
- scope_per_mode: For each mode or flag combination, which rules and limits apply and which are skipped?
- missing_fields: What happens to an element or record missing a field the program reads (an image with no src, a row with no id)?
- unexpected_content: What happens with unexpected content types, encodings or sizes (a PDF where HTML was expected, a non-UTF-8 page, a huge response)?
- either_or: Is any library, algorithm, service or approach still written as 'A or B'? Which one is built?
- formulas: For every computed value the plan names (a score, a measure, a threshold, a ranking): the exact formula and constants?
- storage_location: Where does each thing the program saves live (folder, file name pattern, table, key), and what happens on first run when it doesn't exist?
- wiring_step: Which step connects the parts end to end (entry point to modules to output), and does that step list every file it changes?
- files_per_step: Does every step's Files line list every file it creates or changes, including fixtures, config and the entry point?
- step_zero: Is anything assumed to exist before step 1 (a progress row, existing code, recorded fixtures)? Which step or person provides it?
- person_tasks: Which facts can only a person get (recorded data from a real device or service, a measurement, a sign-off), and which step waits for them?
- open_questions_honest: Where the plan says there are no open questions, could a builder still have to guess an interface, a string or a shape?
- first_input_fails: What happens when the very first input fails (the start URL is down, the first file is missing, the first request errors): what is reported, and what code or status comes back?
- open_lists: Is any list in the plan left open-ended ('and so on', 'etc.', 'like')? Write every member.
- fixture_methods: Do the test fixtures answer every method and header the code sends (HEAD as well as GET, content types), so a check doesn't fail only in tests?
- outcome_to_result: Which outcomes change the final result by themselves (a limit reached, an item skipped, a warning), and which only show in the report?
- version_string: Where does the program read its own version string from, and what is the starting version?
- concurrency_counts: When work runs in parallel, what counts toward each limit (retries, fallback requests, control-file fetches), and is output order stable?
- cli_grammar: The exact command grammar: subcommand names, every flag, flag values, repeated flags, conflicting flags, and the exact usage text?
- cli_exit_codes: Exit code for each outcome: success with nothing found, problems found, bad usage, unreadable input, the tool itself failing?
- cli_stdout_stderr: What goes to stdout and what to stderr, and whether --out-style flags also print?
- cli_flag_owner: Which step parses each flag?
- cli_bin_path: The built bin path, shebang, and how the package exposes the command?

## Templates

### SPEC.md.tmpl

<!--
TEMPLATE: SPEC.md — what you're building and why, in plain words.
Agents review their work against this file [A2]. Keep it self-contained: a newcomer should
understand it without other docs, and define any term that isn't ordinary English [O4].
Add the sections for your build type from templates/agent-files/build-types.md.
-->

# <Project name> spec

Last reviewed: <YYYY-MM-DD>

## Purpose
<!-- Who it's for, what problem it solves, how a user will see it working [O4]. -->

## Users and main flows
<!-- The 2 to 5 things a user does, each as one line: who does what, and what they get. -->
1. <user> <does> → <result>

## Requirements
<!-- Numbered so steps, tests and reviews can point at them. Each one checkable. -->
- **R1** <requirement> — check: <how we know it works>
- **R2** <requirement> — check: <...>

## Out of scope
<!-- What not to build. Lets reviews flag scope creep. -->
- <item>

## Decisions
<!-- Choices agents must not reopen, with the reason and date [O4]. -->
- **D1** (<YYYY-MM-DD>) <decision> — because <why>.

## Tech stack
- Language / framework: <...>
- Data: <database / storage>
- Hosting / deploy target: <...>
- Key libraries: <only the ones with a reason>

## Interfaces
<!-- APIs, data shapes, screens or commands other code depends on, with file paths [O4]. -->

## Exact strings
<!-- Every message, error, reason string, label and output line a user or a test reads, word for word, including empty states. Write "None." only if the project shows or prints nothing. -->
- <where it appears>: "<exact text>"

## Data shapes
<!-- Every file, record, message, payload or table that one step writes and another reads: field names, types, required or optional, units. Write "None." only if nothing crosses steps. -->
- `<Name>`: `{ field: type, ... }`

## Edge cases and failure modes
- <case> → <expected behavior>

## Security and privacy
<!-- What data is sensitive, who can see what, where secrets live (env vars only). -->

## Open questions
- **Q1** [open] <question> (raised <YYYY-MM-DD>)


### BUILD_STEPS.md.tmpl

<!--
TEMPLATE: BUILD_STEPS.md — the build broken into numbered steps, each with a check that
passes or fails [A2]. OpenAI's plan rules apply: concrete steps with exact commands, a
validation for each, safe to repeat, and each step leaves working behavior [O4].
Keep step numbers and titles stable; PROGRESS.md points at them.
-->

# Build steps

Spec: SPEC.md. Status: PROGRESS.md. Work one step at a time.

## Step 1: <short title>
- **Goal:** <what exists after this step that didn't before>
- **Covers:** R1, R2  <!-- requirement ids from SPEC.md -->
- **Decisions:** DEC-01, DEC-02  <!-- every choice this step needs, pinned in DECISIONS.md; never leave one to the agent -->
- **Files:** `<paths created or changed>`
- **Interfaces:** <functions, types, commands or file formats this step creates that later steps or tests use, with signatures or shapes>
- **Do:** <plain description of the change>
- **Check:** `<exact command>` → <expected result>  <!-- must be pass/fail, not "looks right" -->
- **Tests:** `<test file(s)>` (write them first and see them fail, then make them pass)
- **Safe to repeat:** <yes / how to roll back if not>  [O4]
- **Needs a person:** <none | e.g. run on a real device, add an API key>

## Step 2: <short title>
- **Goal:**
- **Covers:**
- **Decisions:**
- **Files:**
- **Interfaces:**
- **Do:**
- **Check:**
- **Tests:**
- **Safe to repeat:**
- **Needs a person:**


### AGENTS.md.tmpl

<!--
TEMPLATE: AGENTS.md — the one instructions file every coding agent shares.
Codex reads it natively; Claude Code reads it through the `@AGENTS.md` line in CLAUDE.md.
Copy to the repo root as AGENTS.md (this template is named .tmpl so no agent loads it as instructions).
Rules for this file (sources in templates/agent-files/GUIDANCE.md):
- Under 200 lines [A1]. Codex stops loading at 32 KiB for all files combined [O2].
- Only what an agent can't work out from the code [A2]. Every line should answer a real mistake or question [A3][O3].
- No secrets, keys or connection strings [A3].
- Delete these comments when you fill it in (Codex reads them; Claude strips them).
- Add the sections for your build type from templates/agent-files/build-types.md.
-->

# <Project name>

<!-- One or two sentences: what this is and who it's for. Details live in SPEC.md. -->
<What it is, in one sentence.> Full spec: SPEC.md. Build order: BUILD_STEPS.md. Status: PROGRESS.md.

## Commands
<!-- Exact commands, copy-paste ready. The single most useful part of the file [A2]. -->
- Install: `<command>`
- Run locally: `<command>`
- Build: `<command>`
- Test (all): `<command>`
- Test (one file): `<command> path/to/file`
- Lint / format: `<command>`
- Typecheck: `<command>`

## Done means
<!-- What must be true before a step counts as done, and how to show it [O3][A2]. -->
- `<test command>` and `<lint/typecheck command>` pass.
- The step's own check in BUILD_STEPS.md passes.
- PROGRESS.md is updated, with the command you ran and its result.
- Show the command and its output when you say a step is done. Don't claim "tests pass" without it.

## Environment
<!-- What has to exist before anything runs. Never paste real values here. -->
- Runtime: <language + version, e.g. Node 22>
- Copy `.env.example` to `.env` and fill it in. Required: `<VAR_A>`, `<VAR_B>`.
- External services needed locally: <none | database | emulator | ...>

## Layout
<!-- Only what's not obvious from the tree: misleading names, live "legacy" folders, generated code. [A2] -->
- `<path>`: <why it matters>
- `<path>`: generated, never edit by hand.

## Conventions
<!-- Only where you differ from the language's normal defaults. -->
- <convention>
- Commits: <format>. PRs: <expectations>.

## Never
<!-- Hard limits. If one must never be broken, also enforce it with a hook or CI [A2]. -->
- Never commit secrets or `.env`.
- Never skip, disable or delete a test to get green.
- <project-specific limit>

## Gotchas
<!-- Things that have tripped up an agent or a person before. Add one every time something is corrected twice [A1][O3]. -->
- <gotcha>

## Working on a step
1. Read the step in BUILD_STEPS.md and its row in PROGRESS.md.
2. Do one step at a time. If the plan doesn't answer something, stop and ask instead of guessing.
3. Run its check, then update PROGRESS.md.

<!-- Optional, for long or complex work: OpenAI's ExecPlan pattern [O4]
## ExecPlans
For complex features or big refactors, write an ExecPlan as described in PLANS.md before coding. -->


### DECISIONS.md.tmpl

<!--
TEMPLATE: DECISIONS.md — every choice the build needs, made before any agent starts, so two
runs or two models build the same thing. Our addition (checklist F12, B6 to B8).
Pin names, data shapes, file paths, libraries, error handling, what happens when a key is
missing, thresholds and UI structure. Decide from the existing code where you can.
Each step in BUILD_STEPS.md lists the ids it depends on.
-->

# <Project name> build decisions

Last reviewed: <YYYY-MM-DD>

If a step needs a choice that isn't here, the agent doesn't make it: it marks the step blocked in PROGRESS.md with the question.

## Open questions (answer before the run)
<!-- An unattended run doesn't start while any line here says [open]. Give a recommended answer for each. -->
- **Q1** [open] <question> Recommended: <answer>. Used by DEC-<n>.

## Cross-cutting
- **DEC-01** <the choice, stated so there's nothing left to pick> Why: <one line>.

## <Phase or area>
- **DEC-02** <...> Why: <...>.


## The idea

# Slug

A command-line tool that turns a title into a URL slug. Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0. With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2. With `--json` it prints {"slug":"hello-world"} to stdout. It must run on Node 22 with no runtime dependencies.


---
