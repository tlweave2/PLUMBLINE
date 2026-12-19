# Planning workflow: hand test, 2026-12-19

Claude ran docs/PLANNING-WORKFLOW.md by hand on two projects that aren't onplan, playing each AI call with the doc's own prompts, and used a fresh helper with no context for the stranger reads and a second outline. The person's answers used the recommended picks, including the then-open DECISIONS.md Q6 to Q9, so treat those parts as provisional. Gemini then ran the packet (test C below); ChatGPT and DeepSeek haven't yet. The packet is in the project folder `workflow-test-packet`.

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

## Still to test

- The same prompts on ChatGPT and DeepSeek (packet in `workflow-test-packet`), and the updated prompt 3 on any model, to see the gaps drop across rounds.
- A second full round on linkwatch after the fixes, to see whether the stranger read's gaps drop toward zero.
- The drone import with the repo files included.
