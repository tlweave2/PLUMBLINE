# Planning workflow: hand test, 2026-12-19

Note (2026-12-21): onplan is a web product; "CLI" meant a coding CLI does the programming. The runs below test the planning engine (`packages/planner`, `npm run plan`) that the website runs, plus `--check`, the check that watches the coding CLI's pull requests and reports drift back to the site. Q10 was reversed by DEC-81; the engine is the backend, not the product.

Claude ran docs/PLANNING-WORKFLOW.md by hand on two projects that aren't onplan, playing each AI call with the doc's own prompts, and used a fresh helper with no context for the stranger reads and a second outline. The person's answers used the recommended picks, including the then-open DECISIONS.md Q6 to Q9, so treat those parts as provisional. Gemini, DeepSeek, ChatGPT and Grok then ran the packet (tests C and D below), and the workflow became a tool that was run on three projects (test E). The packet is in the project folder `workflow-test-packet`.

## Result in one line

The workflow as first written produces plans that pass every lint rule and still leave dozens of choices to the agent. The stranger read and the two-outline comparison are what find them, so they are now the core of the loop, not a final check. The doc and decisions were changed as listed at the end.

## Test A: linkwatch, a small new CLI

A made-up tool: check a website for broken links and images without alt text; whole site, a list of URLs, or in CI. Files are in `docs/workflow-test/linkwatch/`.

| Step | What happened |
|---|---|
| 1 Intake | 15 questions (11 common, 4 CLI), 6 with defaults. Worked. The CLI's "hosting" and "data store" questions read oddly for a CLI but were answerable. |
| 2 Draft | SPEC.md and BUILD_STEPS.md drafted with 6 requirements and 4 steps. The prompt's own example phrase "not decided yet" marked 7 open spots, but **the word scan didn't include that phrase**, so lint passed a plan full of open choices. The draft also had no AGENTS.md, which the spec said code would fill from templates, leaving placeholders that would block the lock. |
| 3 Choices | 19 choices: 7 for the person, 12 that only needed a safe default. **The spec had no "default" kind**, so all 19 would have gone to the person, which is the slowness Tim warned about. One real catch: the draft's own R3 ("missing or empty alt") was wrong, since WCAG treats `alt=""` as correct for decorative images. The intake default "exit 1 = error" also clashed with "fail CI when something is broken". |
| 4 Decide | Rendered DECISIONS.md from the picks. A person choice rendered as "question? option label." reads badly: options need a full decision sentence. **Nothing updated SPEC.md and BUILD_STEPS.md afterwards**, so every "not decided yet" stayed and the word scan blocked forever. Claude had done that rewrite by hand when planning onplan; the product spec had dropped it. |
| 5 Check | After a hand revise, lint passed with 0 findings. **The stranger read then found 39 gaps** and said it couldn't build the plan. Main kinds: module interfaces (signatures of `page.ts`, `crawl.ts`, `report.ts`), a missing wiring step (nothing connected the CLI to the crawler), test setup (tsc output layout clashing with the bin path, fixture files not copied, snapshot method, a 10-second timeout test), file formats (`urls.txt`), URL normalisation, reason strings, the `--file` mode's behavior, and a contradiction ("writes a report file" against stdout output). |
| Two outlines | Claude's outline and the helper's differed in 10 places: whether image URLs are checked as links, `area` tags, how `--file` mode treats robots.txt and the page limit, whether scheme and port matter for "same site", where `--out` writes, the argument parser, the module system, and the exit code when the start URL itself is broken. Two copies of the same model already disagree this much, so the cross-company comparison should find more. |

## Test B: the drone app's existing plan

Tim's real plan for the Mavic AI pilot (SPEC.md, BUILD_STEPS.md, CLAUDE.md, PROGRESS.md), written before the templates existed.

| Step | What happened |
|---|---|
| Format | **The workflow had no way in for an existing plan.** Steps are headed "## Step 1." not "## Step 1:", SPEC sections are "## 1. Goal" not "Purpose", and no step has its own Check command; the plan uses one test loop for every step. Lint reported "no steps" and 19 steps without a runnable check. |
| Word scan | 8 hits in SPEC.md, and only one was a real open choice. "The pick is highlighted", "optional Send to Vidly" and a quoted prompt's "for example" are false hits. The one real deferred choice it missed: "App tracker (OpenCV or detector matching)", an alternative in parentheses. |
| Stranger read | Plan files alone: 25 gaps, could not build. Most were because the stranger couldn't see the repo: core interfaces, JSON schemas, the pending tests and the fakes all exist in the repo but weren't given. Real plan gaps it found: a velocity-frame contradiction (SPEC says north/east/up, CLAUDE.md says body frame), unpinned speeds, PID gains and replanner rules, an open-ended noun-to-label table ("and so on"), checks that need recorded flight data, and an always-on "come back" word owned by a module that can be switched off. |

## What changed in the workflow

1. **Import step (step 0)** for repos that already have a plan: maps it into the templates without changing meaning, writes a shared test loop into each step's Check, and turns every interpretation into a choice (DEC-72).
2. **Draft writes AGENTS.md too, and marks open spots with exactly "not decided yet".** Each step gets an Interfaces line, a wiring step and the test setup must be in the plan, and every requirement's check names its test file.
3. **Word scan** adds "not decided yet" and "(A or B)", skips code blocks, quoted prompts and Open questions, and blocks only on step lines; SPEC.md hits are candidates the person can dismiss (DEC-61).
4. **Structure checks** in code: missing interfaces, requirement checks with no test file in any step, and files no step creates (checklist B9, B10).
5. **New choice kinds:** `default` (a safe value the person accepts, with "Accept all of these"), `not_a_choice` (a false scan hit, dismissed), and `find_out` (look up or measure, and say where the plan records it), replacing `look_up`. Person options carry a full decision sentence (DEC-63, DEC-64).
6. **Revise call after Decide** rewrites the plan to agree with the decisions and may correct a requirement a decision contradicts, citing the decision (DEC-64).
7. **Stranger read gets the repo files the plan references** and is told to look for file formats, error messages, test setup and contradictions between files (DEC-65).
8. The doc now says plainly that steps 3 to 5 are a loop and the first round on a small project finds dozens of gaps.

## Test C: Gemini runs the packet (2026-12-19)

Tim pasted the packet into Gemini (Pro) and sent back three answers: prompt 2 (outline the drone plan) once, and prompt 3 (run the whole workflow on the linkwatch idea) twice, in separate chats. Both prompt-3 answers are Gemini, so where they differ that's one model disagreeing with itself from run to run, not two models.

### Prompt 2: the drone outline

Gemini said it couldn't build the plan (`could_build: false`), agreeing with Claude's stranger read in test B. Its six questions:

1. The core interfaces, the hard-limit code, the fakes and the pending tests exist in the repo but weren't in the packet. Same finding as test B; the stranger read now gets repo files (DEC-65).
2. The two JSON schemas weren't in the packet either. Same cause.
3. No pinned versions for Gradle, the Android plugin, Kotlin, Compose and the other libraries. Now in the choice finder's always-cover list.
4. Step 7 leaves the tracker open ("OpenCV or detector matching"). The "(A or B)" scan rule added after test B catches this.
5. No map library named, though five steps draw maps. New to us: a library choice used across several steps that no step owns.
6. No folder for the "Vidly export". New to us: a file location named only by its purpose.

### Prompt 3: two Gemini runs of the whole workflow

Both runs went intake → choices → files → stranger read in one pass. Run 1 found 13 choices, run 2 found 14; each ended with `could_build: false`, run 1 with 5 gaps and run 2 with 6. Claude's own first round in test A ended with 39 gaps, but that was on the workflow before its fixes, so the drop is mostly the fixes, not the model.

**Where the two runs and Claude agreed** (every one recommended the same option): `alt=""` is correct for decorative images; `www.` and the bare domain are the same site; outside links are checked once and never crawled; robots.txt is obeyed and skipped pages are listed; exit codes 0 / 1 / 2 / 3 so a crash doesn't look like a broken link; `node-html-parser` as the only added library; Node's built-in `fetch`; a 1,000-page limit; a 10-second timeout, 5 redirects, HEAD then GET, one retry on 429; a local test server with no network.

**Where the two Gemini runs differed** (each is a place the plan must state the answer, because the same model filled it two ways):

| Point | Run 1 | Run 2 |
|---|---|---|
| Unreadable `--file` | exit 3 (runtime failure) | exit 2 (bad usage) |
| Built CLI path | `dist/cli.js` | `dist/src/cli.js` |
| Module system | not stated (its own stranger read flagged it) | ESM with `NodeNext` |
| Argument parser | not stated | Node's built-in `parseArgs` |
| Image `src` URLs | not checked | checked as links |
| Reason strings | `timeout`, `too many redirects` only | adds `HTTP <status>` and `network error` |
| robots.txt skip reason | `robots.txt` | `disallowed by robots.txt` |
| Text report | sections only | exact summary line, `None` for empty sections |
| `data:` URLs | not mentioned | ignored |

**Gaps both runs' stranger reads found:** what happens when robots.txt is missing, returns an error or times out; the exact line format of the text report; and the module system or package versions. Run 1 also found reason strings and non-HTML pages; run 2 found an image with no `src`, the test glob behaving differently across shells, and `npm ci` needing a lock file no step creates.

**What both runs said about the workflow itself** (their NOTES, which agree):

1. build-types.md, which intake and the draft use, wasn't in the packet. Both detected the CLI type from the idea's words, which the workflow didn't describe.
2. The default exit codes (0 ok, 1 error, 2 bad usage) clash with the CI flow; both turned it into a person choice and picked 0 / 1 / 2 / 3.
3. The common questions on secrets, missing API keys and the deploy branch don't fit a CLI with no secrets; both answered with the defaults and then wrote "no secrets" into the plan by hand.
4. Checklist A9 and A10 (and F8) can't pass on a new repo, since the paths and scripts don't exist until step 1.
5. The test prompt asked for one pass, while the workflow loops steps 3 to 5.

### What changed from test C

1. **Intake by build type:** `intake.json` gains `only_for` (missing keys and secrets are asked for every type except CLI tool, library and monorepo, so a plain CLI or library isn't asked) and `type_overrides` (CLIs and libraries are asked how they're published, and their "never" default says never publish). With no repo, intake suggests types from the description's words and the person confirms (DEC-57, workflow step 1).
2. **New defaults for Tim to check in Q8:** CLI exit codes 0 no problems / 1 problems found / 2 bad usage / 3 the tool failed; text output with its exact line format in the spec; a new `versions` question defaulting to exact versions and a committed lock file.
3. **Choice finder:** told to check every default against the flows and turn conflicts into person choices, and to always cover the points both Gemini runs found missing: versions and lock file, module system, test globs across shells, text line formats, reason strings, missing or failing control files such as robots.txt, records missing a field, unexpected content types, which rules apply in each mode, and the exit code for each failure.
4. **New repos:** F8, A9 and A10 count a path, test or script as present when some step creates it (checklist "New repos" rule, DEC-65, step 17).
5. **Packet:** prompt 3 now includes build-types.md and asks for up to three rounds of steps 3 to 5, reporting the gap count of each, so the next runs test the loop.

Still open from test C: a check for a library used by several steps that no step owns (the drone map library), and for file locations named only by purpose. They're in the finder's prompt through "anything two developers would do differently", but no code check finds them yet.

## Test D: DeepSeek, ChatGPT and Grok (2026-12-19)

Tim ran the same three packet prompts on three more models. DeepSeek ran through Claude Code; its files call it "Claude Sonnet-class", which is the model's guess about itself. It ran twice: once with all three prompts in one session, so its prompt-3 answer had seen the reference plan from prompt 1, and once in fresh sessions. The comparison below uses the fresh runs. ChatGPT ran all three prompts in one chat. Grok answered all three in one reply.

| Model | Prompt 1: linkwatch outline | Prompt 2: drone outline | Prompt 3: ran the workflow | Picked person choices itself? |
|---|---|---|---|---|
| Gemini (from test C) | not run | could not build; 6 questions | 2 runs: could not build; 5 and 6 gaps | Yes, as the prompt allowed |
| DeepSeek (fresh) | could build; 6 questions | could build; 29 questions | said it could build after 2 rounds (reading its own files) | Yes, as the prompt allowed |
| ChatGPT | could not build; 14 questions | could not build; 30 questions | could not build; left 3 person choices open (check or scan, whether file mode crawls, exit codes) | **No** |
| Grok | could not build; 18 questions | could not build; 21 questions | could not build; 4 gaps | Yes, and said so |

Gaps every model raised on the linkwatch plan: robots.txt failure handling; non-http and fragment links; which step parses the extra flags (steps 3 and 4 change `src/cli.ts` without listing it); exact text report lines; pinned versions and the lock file `npm ci` needs; reason strings. Also raised by two or more: the fixture server in no step's Files, no `.gitignore`, an injectable timeout for tests, which elements count as links, empty or invalid `--file` input, what `startUrl` holds in file mode (ChatGPT), URL normalisation in full (ChatGPT), and a TypeScript layout that can't emit both `dist/cli.js` and `dist/test/` from one build (Grok).

Gaps every model raised on the drone plan: the tracker left as "OpenCV or detector matching"; no map component; unpinned Android toolchain and library versions; LogEvent and world-model JSON described only in prose. Grok found the velocity-frame contradiction that Claude's hand test found. Others: no formula for the ground measurement or clip scores, nowhere named for flight history, and nobody named to record the provider fixtures.

ChatGPT also noted the packet referred to an agentLint program it didn't include. The planning tool now has those checks in code (`packages/planner/src/lint.ts`).

What changed from test D: these findings became the gap catalog (every question lists its sources), the Files-list, either-or, schema, lock file and `.gitignore` checks, and the rule that a model never picks for the person. Instead of patching the linkwatch plan by hand, the workflow itself changed and regenerates plans (test E).

## Test E: the workflow as a tool, on three kinds of project (2026-12-19)

`npm run plan` ran in manual mode with a fresh Claude session answering each prompt file (no session saw another's work), and every person choice answered with its recommended option as a test stand-in (logged per run as test picks). Two outliners per round, both fresh Claude sessions, so this tests the loop, not cross-company agreement.

| Project | Round 0 (draft) | Outline round 1 | Outline round 2 |
|---|---|---|---|
| linkwatch (new CLI, from the idea) | 82 items, 31 choices (10 person, 18 default) | 262 items (177 guesses, 24 questions, 14 Files misses, 34 differences, 13 lint); 71 choices; one outliner could build | 207 items (121 guesses, 11 questions, 1 Files miss, 55 differences, 19 lint); both could build |
| teamnotes (made-up web app: Postgres, emailed sign-in links, teams) | 112 items, 36 choices (13 person) | 355 items (222 guesses, 45 questions); 118 choices; neither could build | 300 items (186 guesses, 22 questions); both could build |
| Drone app (existing repo, its own plan format) | 62 choices (6 person) | 606 items (253 guesses, 61 questions, 233 differences); 169 choices | not reached: the revise answer for a 150 KB plan was cut off |

**The catalog's effect**, the same linkwatch run with an empty catalog: round 1 had 326 items (217 guesses, 41 questions). With the catalog: 262 items, 177 guesses, 24 questions. The catalog removed 20% of first-round items, 18% of guesses and 41% of missing questions.

Findings:

1. The loop runs end to end on a new CLI, a web app and an existing repo, with nothing build-type-specific deciding what counts as a choice.
2. It converges but slowly: items fell 21% (linkwatch) and 15% (teamnotes) per round; missing questions halved each round; every outliner could build by round 2. Zero guesses wasn't reached in two rounds and would take several more. Round 1 used outline prompt v1 (every assumption); round 2 used v2 (only guesses a user or test would notice), so part of the drop is the narrower prompt.
3. Round 1 sorting turned 262 to 606 items into 71 to 169 choices, almost all defaults; the person picks were 6 to 16 per round.
4. A big plan breaks the revise call: it must return edits, not whole files.
5. The exit rule: Tim set it on 2026-12-21. The loop stops when an outline round finds no guesses a user or a test would notice, or when the round limit is hit; either way it lists what's left for the user in `final/LEFTOVERS.md` (docs/ONPLAN.md step 8).
6. The intent stage (confirmed examples, playback, traceability, preview) was added after these runs began; it is tested with fake models only.

## Test F: sample run for the 2026-12-21 finish (manual mode)

This tests the planning engine (`npm run plan`), the backend the onplan website runs, and the intent stage it shares with the site. A small new CLI idea (Slug) was run through `npm run plan` with a $10 budget cap on 2026-12-21. The environment had no `ANTHROPIC_API_KEY` and the `DEEPSEEK_API_KEY` was rejected with 401, so every call ran in manual mode with manual stand-ins (details in `docs/workflow-test/tool-runs/real-sample/README.md`). Result: intent (3 flows, 9 confirmed examples, trace check clean), draft (all 38 catalog questions answered), round 0 (2 lint items, dismissed), outline round 1 (2 guesses about unknown `--flags` -> 1 person choice DEC-11), revise with 4 section/find patches (`revise.v3.md`), outline round 2 (0 items; exit rule stopped with nothing left open), preview (all 9 examples ok), generalize (1 proposed catalog question). $0.00 spent. The run also surfaced two manual-resume bugs (preview and generalize), fixed with tests.

## Still to test

- `npm run plan` with Claude (Sonnet 5.5 writes, Haiku 5.5 outlines) and DeepSeek through their APIs (real cross-company outlines), including the intent stage.
- More outline rounds on linkwatch and teamnotes, to see where the guesses level off.
- The drone import once revise returns edits instead of whole files.
- The web product flow end to end with real keys: sign up on onplan.dev, describe an idea, answer the questions, approve the plan, the plan goes to the repo, Claude Code builds from it and pulls the next step through the Claude connector, and `--check` runs on every pull request and reports drift back to the site.
