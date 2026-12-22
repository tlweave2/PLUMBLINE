# r2-generalize-claude

Paste everything between the two lines into a fresh chat with claude. Save its whole answer as:
r2-generalize-claude.answer.md (in this folder). Then run the same plan command again.

---

## Instructions

[onplan:generalize]
Below are guesses and questions that AI models raised while outlining one project's plan, and the gap catalog: general questions every plan must answer. Turn the raised items into general questions that would have prevented them in any project of the same kind, and return only questions the catalog doesn't already ask in other words.

Rules:
- Write each question so it applies to any project: no project names, file names or product words.
- type: "common", or the build type it applies to (one of the catalog's type keys).
- id: short snake_case, unique.
- why: one line naming the kind of gap it prevents.
- Return an empty list if the catalog already covers everything.

Return JSON only: { "additions": [ { "type": string, "id": string, "question": string, "why": string } ] }


## Input

## Build types
cli

## Catalog
- common/versions: Which exact version of every language, runtime, framework, library and tool is pinned (no ranges), and where is each pin written?
- common/lockfile: Which lock file records the installed versions, which step creates and commits it, and which install command uses it?
- common/gitignore: Which step creates .gitignore, and which dependency, build, cache and secret files does it list?
- common/module_system: Module system and compiler or build settings (for TypeScript: ESM or CommonJS, module, moduleResolution, rootDir, outDir), and how one build emits both the entry point and the tests at the paths the plan names?
- common/test_command: The exact test command, how it finds test files on every shell the team uses (quote globs or use a directory), and where tests live?
- common/test_isolation: How do tests run with no network and no real services: fixtures, fake servers or fake clients, and which step creates them?
- common/test_time: Which time limits, delays and retries are injectable so tests run fast, and what values do tests pass?
- common/interfaces: For every module, function, type, command or file one step makes and another step or a test uses: its exact name, location and signature or shape?
- common/data_shapes: For every file, record, message, payload or table that crosses steps: field names, types, required or optional, units and ranges?
- common/exact_strings: The exact wording of every message, error, reason string, label and output line a test or a user reads, including empty states?
- common/output_format: The exact layout of each output: line format, ordering, sorting, grouping, empty sections, trailing newline, pretty or compact JSON?
- common/errors_per_outcome: For each kind of failure (bad input, missing or unreadable file, network or service failure, internal crash), what the program does and what code or status it returns?
- common/input_formats: The exact format of every input file or request: encoding, one item per line or JSON, comments, blank lines, invalid entries, empty input?
- common/normalisation: How inputs such as URLs, paths, names or emails are normalised before comparing: case, trailing slash, default ports, query, fragments, whitespace?
- common/control_files_failing: What happens when a file or service the program reads for control (config, robots.txt, a schema, a remote settings call) is missing, unreadable, invalid or times out?
- common/limits: Every limit (counts, sizes, timeouts, rate, concurrency, retries): its number, what exactly it counts, and what happens when it's reached?
- common/scope_per_mode: For each mode or flag combination, which rules and limits apply and which are skipped?
- common/missing_fields: What happens to an element or record missing a field the program reads (an image with no src, a row with no id)?
- common/unexpected_content: What happens with unexpected content types, encodings or sizes (a PDF where HTML was expected, a non-UTF-8 page, a huge response)?
- common/either_or: Is any library, algorithm, service or approach still written as 'A or B'? Which one is built?
- common/formulas: For every computed value the plan names (a score, a measure, a threshold, a ranking): the exact formula and constants?
- common/storage_location: Where does each thing the program saves live (folder, file name pattern, table, key), and what happens on first run when it doesn't exist?
- common/wiring_step: Which step connects the parts end to end (entry point to modules to output), and does that step list every file it changes?
- common/files_per_step: Does every step's Files line list every file it creates or changes, including fixtures, config and the entry point?
- common/step_zero: Is anything assumed to exist before step 1 (a progress row, existing code, recorded fixtures)? Which step or person provides it?
- common/person_tasks: Which facts can only a person get (recorded data from a real device or service, a measurement, a sign-off), and which step waits for them?
- common/open_questions_honest: Where the plan says there are no open questions, could a builder still have to guess an interface, a string or a shape?
- common/first_input_fails: What happens when the very first input fails (the start URL is down, the first file is missing, the first request errors): what is reported, and what code or status comes back?
- common/open_lists: Is any list in the plan left open-ended ('and so on', 'etc.', 'like')? Write every member.
- common/fixture_methods: Do the test fixtures answer every method and header the code sends (HEAD as well as GET, content types), so a check doesn't fail only in tests?
- common/outcome_to_result: Which outcomes change the final result by themselves (a limit reached, an item skipped, a warning), and which only show in the report?
- common/version_string: Where does the program read its own version string from, and what is the starting version?
- common/concurrency_counts: When work runs in parallel, what counts toward each limit (retries, fallback requests, control-file fetches), and is output order stable?
- cli/cli_grammar: The exact command grammar: subcommand names, every flag, flag values, repeated flags, conflicting flags, and the exact usage text?
- cli/cli_exit_codes: Exit code for each outcome: success with nothing found, problems found, bad usage, unreadable input, the tool itself failing?
- cli/cli_stdout_stderr: What goes to stdout and what to stderr, and whether --out-style flags also print?
- cli/cli_flag_owner: Which step parses each flag?
- cli/cli_bin_path: The built bin path, shebang, and how the package exposes the command?
- web/web_pages_states: For each page: loading, empty, error and signed-out states, with exact text?
- web/web_routes: Every route with its URL, who can see it, and where it redirects when they can't?
- web/web_forms: For each form: fields, validation rules, exact error messages, and what happens on submit success and failure?
- web/web_session: How sessions work: cookie name, lifetime, sign-out, and what happens when the session expires mid-action?
- api/api_contract: Every endpoint: method, path, request body shape, response shape per status, and exact error bodies?
- api/api_auth: How each endpoint authenticates and authorises, and what a missing or wrong credential returns?
- api/api_migrations: How the database schema is created and changed, which step adds each table, and how tests get a fresh database?
- api/api_ids_time: ID format, timestamp format and time zone stored and returned?
- api/api_pagination: How lists page, sort and filter, and the maximum page size?
- mobile/mobile_ids: Application id, package names, minimum and target OS versions?
- mobile/mobile_build_versions: Exact build tool, plugin, language and UI toolkit versions?
- mobile/mobile_permissions: Every permission and manifest entry, and what the app shows when one is denied?
- mobile/mobile_storage: Where settings, history and files are stored on the device, in what format, and how they migrate?
- mobile/mobile_ui_component: Which UI component or library draws each special view (maps, video, charts)?
- hardware/hw_units_frames: Units and coordinate frames for every value sent to or read from the device?
- hardware/hw_thresholds: Every safety threshold and default (battery, signal, wind, distance, speed) as a number?
- hardware/hw_controllers: Controller equations, gains and rates for any control loop?
- hardware/hw_fixtures: Who records the device or provider fixtures tests replay, how, and where they're stored?
- hardware/hw_unconfirmed: Which device behaviours are unconfirmed, how they get measured, and what the plan does if the measurement fails?
- ai/ai_prompts: The exact prompt text or prompt file for each model call, and its output schema?
- ai/ai_model_ids: The exact model id per call, with what happens when the key is missing or the call fails?
- ai/ai_fakes: How tests fake each model call, and the fixture answers they use?
- library/lib_exports: The exact public exports and their signatures, and what's private?
- library/lib_compat: Which runtimes and versions the package supports, and how that's tested?
- data_ml/ml_artifacts: Exact model or dataset files, versions, sources, licences and checksums?
- data_ml/ml_metrics: The evaluation metric, threshold and data split that decide whether a step passes?
- deploy/deploy_env: Every environment variable per environment, and what happens when one is missing?
- deploy/deploy_target: Build and start commands, port, health check, and which branch deploys?
- game/game_loop: Frame rate, update order and input mapping, with exact numbers?
- monorepo/mono_packages: Which package each step touches, and the build order between packages?

## Raised items
- What `slug --help` does, since --help is not in the grammar (assumed: Treats --help as TEXT and prints the slug `help`, exit 0)
- How an argument that starts with -- but is not --json (such as --help) is handled (assumed: Rejected as bad usage: prints usage: slug TEXT to stderr, exit 2)

---
