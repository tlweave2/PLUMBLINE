# Planning workflow: hand test, 2026-12-19

Claude ran docs/PLANNING-WORKFLOW.md by hand on two projects that aren't onplan, playing each AI call with the doc's own prompts, and used a fresh helper with no context for the stranger reads and a second outline. The person's answers used the recommended picks, including the then-open DECISIONS.md Q6 to Q9, so treat those parts as provisional. Other models (ChatGPT, Gemini, DeepSeek) haven't run it yet; the packet for that is in the project folder `workflow-test-packet`.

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

## Still to test

- The same prompts on ChatGPT, Gemini and DeepSeek (packet in `workflow-test-packet`), and how other models run the workflow from the raw idea.
- A second full round on linkwatch after the fixes, to see whether the stranger read's gaps drop toward zero.
- The drone import with the repo files included.
