# onplan: everything we know, in one place

Last updated: 2026-12-22. This is the single summary. Details live in the files it links to:
[PLANNING-WORKFLOW.md](PLANNING-WORKFLOW.md) (how the workflow was first done by hand, and the web-app version of it),
[WORKFLOW-TEST.md](WORKFLOW-TEST.md) (every test and its numbers) and [../DECISIONS.md](../DECISIONS.md) (every pinned build choice).

## What onplan is, and why

onplan turns an idea, or a repo that already has a plan, into a build plan that coding agents follow with no other context, and that different agents would build the same way.

The problem it solves: a plan that reads fine to a person still leaves dozens of choices to the agent (file names, exit codes, output wording, library versions, what happens when something fails). Each agent fills them differently, so the result depends on which agent ran. We measured this: four companies' models read the same plans, and every one of them had to guess, and they guessed differently (results below).

The rule underneath everything: **code and models find and draft; the person decides.** A model may propose options and recommend one. It never records a decision. Only the person's answer in an answers file does.

onplan is a **web product** at https://onplan.dev, hosted on Coolify on Tim's Contabo VPS with the Anthropic and DeepSeek keys set as environment variables there. "CLI" meant a coding CLI (Claude Code, Codex, Cursor) does the programming, while onplan plans the project and keeps the coding CLI on track. The product flow, on one page per project: Idea, Check, Choices, Look, Repo, Build, then Settings ([USING.md](USING.md)). The plan goes to the repo; Claude Code builds from it and pulls the next step through the Claude connector; `--check` runs on every pull request and reports drift back to the site. The planning engine (`packages/planner`, `npm run plan`, `--check`) is the backend the website runs, plus the check that watches the coding CLI's pull requests (DEC-81, 2026-12-21).

## The workflow, step by step

Each step is plain code unless it says a model call. Every model call uses a versioned prompt file in `packages/planner/prompts/` and returns JSON that code checks. The website runs these steps through the same `packages/planner` engine; `npm run plan` is the command-line entry to that backend.

1. **Intake (code).** Reads the idea file, or the repo (its file list, manifests and any existing plan files). Guesses the build types (CLI, web, API, mobile, hardware, AI and so on) from file names, packages and words. Build types only pick which catalog questions and template sections the draft sees; they never decide what counts as a choice.
2. **Intent (model call `intent`, then the person).** Before any planning, the tool writes a plain summary (who it's for, the problem, the main flows, what's out of scope, the 3 biggest assumptions) and 3 to 6 concrete examples per flow: given this input, the person sees this output, including errors. The person writes ok or a correction under each, in `intent/answers.md`. Confirmed examples become `EXAMPLES.md`, the ground truth and the acceptance tests. The summary and corrections become `INTENT.md`.
3. **Draft (model call `draft`, or `import` for an existing plan).** Fills the templates (SPEC, BUILD_STEPS, AGENTS, DECISIONS) and must answer every question in the gap catalog for the detected build types, citing where the idea or repo says it. Anything the idea doesn't settle is written as "not decided yet" and becomes a choice; the draft may not invent it. Every requirement cites its source (an idea sentence S-n, an example E-n or a decision DEC-n).
4. **Required slots and cheap checks (code).** Code refuses a draft with an empty slot: every step needs Goal, Covers, Decisions, Files, Interfaces, Do, Check, Tests, Safe to repeat and Needs a person, and SPEC needs Interfaces, Exact strings and Data shapes. Then the cheap checks: every file a step's lines touch is on a Files line; no "A or B", "e.g.", "optional" or "TBD" in a step; any type used by two steps has its fields written; a manifest needs its lock file and the repo needs a `.gitignore`; every requirement is covered by a step; every example is named on a step's Tests line; every idea sentence is cited or listed as out of scope (otherwise it was dropped).
5. **Choices (code collects, model call `sort` groups).** Everything from steps 3 and 4 becomes an item. The sort call groups items into choices and labels each: person (2 or 3 options and a recommendation), default (a safe convention, pre-filled with accept), find out (a fact to look up), already answered by the plan (reworded), or not a choice (dismissed). It must place every item; leftovers become person choices.
6. **The person decides (`rounds/NN/answers.md`).** One block per choice. Person choices need an option number or the person's own sentence; defaults are pre-filled with accept. `npm run plan -- --apply` writes each answer into DECISIONS.md as a dated DEC (by code), and the `revise` call rewrites the plan to agree.
7. **Outline rounds (model call `outline`, two or more models).** Fresh model calls, ideally from different companies, each outline the whole build in a fixed JSON shape: files per step, libraries and versions, interfaces, data shapes, commands, tests, their guesses, their questions, and whether their build satisfies each confirmed example. **Code** collects every guess, every question, every file an outline would touch that a Files line misses, every field where the outlines differ, and every unsatisfied example. Those are the next round's items: no single model call decides what counts as a choice. Back to step 5.
8. **Exit.** The loop stops when an outline round finds no guesses the person would care about (and no `launch` finding: a plan whose Tech stack names a host such as Coolify must end with a step whose Check is the https address the app is served at), or when the round limit is hit (DEC-99: guesses about building details are settled by onplan and don't start another round). Either way it lists what's left for the user: every remaining item (missing questions, differences, Files misses, lint findings, unsatisfied examples, and any guesses left at the round limit) goes into `final/LEFTOVERS.md`, the run log's Exit section and the final message. At the round limit the leftovers also go to the person once more and the plan is finished without another outline check.
9. **Preview (model call `preview`, then the person).** Each confirmed example is rendered with the exact output shapes the plan pins (text, JSON, screens as text mockups). The person writes ok or what's wrong; anything wrong goes back into the loop.
10. **Lock.** The finished files (SPEC, BUILD_STEPS, AGENTS, DECISIONS, INTENT, EXAMPLES, PREVIEW, CLAUDE.md, PROGRESS.md and `onplan-record.json`) are written to the run's `final/` folder. `--write` copies them into the repo; the person commits them through a pull request.

## The website plan page

The website runs `packages/planner` itself: `PlanRun` reads and writes its files through a `RunStore` (`FsStore` for the CLI folder, `DbStore` for `plan_run_files` / `plan_runs` in Postgres), so the website and `npm run plan` use the same engine, prompts, templates, gap catalog and parsers and give the same result.

The page is `/p/[id]`. It shows the one step the project is on, with a bar for all six:

- **Idea:** the box on the home page or New project (`/new`), or an existing repo. Starting makes the project and starts the planner. A new run archives the previous one.
- **Check** (`intent_answer`): the summary and every example from `intent/intent-draft.json`, already marked right. The person changes what's wrong.
- **Choices** (`answer`): the questions for the person, in sets numbered from 1, at most about 15 per plan. Building details (tests, fakes, wrappers, CSS sizes, build steps) are in `rounds/NN/builder.json`: onplan takes its best pick, writes it as a decision marked "Decided by onplan." and never shows it here (DEC-99). Every choice from `rounds/NN/choices.json` arrives with an answer picked. Stack, hosting, users, look and cost choices need one tick, "Confirm these". The rest can be changed or left. "What onplan assumed" lists the requirements catalog's answers the draft took.
- **Look** (`preview_answer`): rough layouts and example output from `preview/preview.json`.
- **Plan with any AI** (`intent`, `draft`, `sort`, `outline`, `preview`, when onplan's own AI is off, which is the default): each model call becomes a task in `plan_tasks`. The person's AI answers it through `next_task` and `submit_result`, or by copy and paste. The engine checks the answer before it is saved (DEC-100).
- **Repo** (`done`, `stopped`): the final files, then where the code lives. onplan makes a private repo with the person's GitHub sign-in, or uses one they have, and gives the GitHub App access. A repo with no commits gets the plan as its first commits and is locked at once; any other repo gets one pull request and is locked when it's merged (DEC-96). What is saved: the `final/` files, a `BUILD.md` made by code (`buildMdFromPlanFiles` in `packages/core`) and `.github/workflows/onplan.yml`. A step whose Check line has no runnable command is a blocking gap when locking.
- **Build** (locked): what to say to any agent ("Read AGENTS.md and build the next milestone."), the next milestone, every milestone's last result, drift, proposed plan changes and claims. No token (DEC-100).

Everything else is on `/p/[id]/settings`: agent tokens, other agents, people, digest, GitHub, deploy source, BUILD.md by hand, changing a decision, the AI review and deleting the project (DEC-97).

Every screen shows the round, items per round, spend so far against the run budget and which models are set. The website builds the same `answers.md` text the CLI renders and parses it with `parseAnswers`, `parseIntentAnswers` and `parsePreviewAnswers`, so parser errors appear on the page. Runs are background jobs (`plan-run`, `plan-apply`); a job stops at a phase that needs the person or at `budgetUsd`, and every model call is saved by callId in the store so a restart never pays twice. Every call also goes through `recordUsage` and `assertBudget` for the monthly project cap.

Models come from the website's environment, never from `keyEnv`: `ONPLAN_PLAN_MODEL` (default `claude-sonnet-5-6`) drafts, sorts, revises, previews and generalizes; `ONPLAN_MODEL` (default `claude-haiku-5-5`) is the first outliner; `ONPLAN_SECOND_MODEL`, `ONPLAN_SECOND_BASE_URL` and `ONPLAN_SECOND_API_KEY` add the second outliner when all three are set (otherwise the page says "Only one outline model is set, so the cross-company check is off."). `ONPLAN_PLAN_MAX_ROUNDS` (default 4) and `ONPLAN_PLAN_RUN_BUDGET_USD` (default 20) set the loop limits. `@onplan/planner` is listed in `serverExternalPackages` so Next.js finds the prompts, templates and catalog at runtime.

Proposed catalog questions from a finished run are stored as `catalog-additions.json` per run and shown on the admin-only page `/admin/catalog?token=...` (checked against `ONPLAN_ADMIN_TOKEN`) with a "copy as catalog PR text" view; nothing is merged automatically. Drift-raised new choices from a PR webhook start a replan run through `PlanRun.adopt` instead of writing into the old session, and the plan page shows them as "New choices from PR #N".

### Intake, look and feel, screen sketches and changing decisions

- **Intake before the idea.** The website shows a short optional form above the idea box (Users, Must have, Must not have, Stack, Hosting, Budget, Look and feel with references and images), and the CLI takes `--intake intake.md`. Both use `renderIntake` / `parseIntake` for `input/intake.md`. Every field can be left empty and Stack and Hosting accept "you choose". Each stated answer becomes a dated DEC in `DECISIONS.md` marked "stated by the person at intake" before the intent call; `intent.v2.md` and `draft.v3.md` read them and the draft must keep them. Empty or "you choose" fields become catalog items that code always sorts as person choices, and an intake answer that settles a choice makes it `answered_by_plan`. Intake fields map to the `intake.json` question ids (purpose, flows, out_of_scope, language, data_store, hosting, design_source) so the catalog marks them answered.
- **Look and feel from images.** Uploads are PNG, JPEG or WebP checked by their first bytes, at most 5 images, 2 MB each and 8 MB in total per project. They live in the `plan_uploads` table (never on disk), are served only to project members with the sniffed type, `X-Content-Type-Options: nosniff` and `Content-Disposition: inline`, and are never put on the public team page; uploads are rate-limited. A call request can carry images; the Anthropic client sends image blocks, the manual client lists the paths and says to attach them, and saved call records store only each image's sha256. `look.v1.md` runs once with the drafter model after intake and writes `plan/LOOK.md` (layout, colours as hex, type, spacing, component style, what to copy or not from each reference, `[NOT PINNED: ...]` where the references don't say). From then on only text is used, so the second outliner reads LOOK.md like everyone else. `INTAKE.md` and `LOOK.md` are in `fullPlanText` and `final/`. UI catalog questions for web, mobile and game must cite LOOK.md or become choices.
- **No silent defaults.** `Choice` has an optional `topic` (stack, hosting, users, look, data, security, cost, other; default other for old runs) and `sort.v3.md` labels every choice. `renderAnswers` leaves `Answer:` empty for default and find-out choices on stack, hosting, users, look or cost, so the parser reports them unanswered until the person accepts or edits them. The website shows those with an unticked Accept box and an edit box; "Accept all other defaults" covers only the rest.
- **Rough screen sketches.** `preview.v2.md` also returns `screens` for web, mobile and game builds: a validated JSON tree of regions (header, nav, list, table, form, field, button, text, image, card, footer; at most 60 regions, labels at most 80 characters). Code renders the tree, never model HTML: grey boxes labelled "Rough layout, not the final style" on the website and an ASCII box drawing in the CLI preview answers file. `renderPreviewAnswers` adds a `## SCR1 name` block and `parsePreviewAnswers` reads ok or what's wrong for SCR ids; a wrong screen goes back into the loop as an item.
- **Change a decision after lock.** Settings lists the locked `DECISIONS.md` (repo default branch through the GitHub App, or the run's `final/` files) and only the project owner gets "Change this decision" with a new decision and reason. It starts a replan run with `PlanRun.adopt` and one item, `onlySteps` limits the outline to the steps the decision touches, and code adds a new dated DEC that replaces the old one while marking the old one "replaced by DEC-m" (never deleting it). Locking opens a "Plan: update N" PR; the plan stays as it was until that PR is merged. The CLI does the same with `npm run plan -- --change DEC-12 "new decision" --why "reason" --dir ...`.

## Keeping the plan right during the build (maintain mode)

`npm run plan -- --check` compares a locked plan with the code and exits 1 when they disagree, saying which side to change:

- every file a done step lists exists, and every interface its Interfaces line names is exported by one of its files;
- every done row in PROGRESS.md names a commit that exists;
- every dependency in every package.json is named in the plan, at the version the plan pins;
- the plan's own rules still pass;
- an agent's blocked note in PROGRESS.md is a new choice for the person;
- the plan was made with an older catalog or prompt version than the current one.

The plan never changes silently. `npm run plan -- --replan` takes blocked notes, plan-side disagreements and (with `--recheck`) newer catalog questions through the same choices flow; the outlines then re-read only the steps that changed, and the result goes in by pull request with dated DECs.

To run it on every pull request, copy `templates/agent-files/files/plan-check.yml.tmpl` to `.github/workflows/plan-check.yml` in the repo being built. The action runs `npm run plan -- --check --json` and writes the result as annotations, which the onplan GitHub App reads.

## Work orders and the Stop hook

`get_plan` starts with a **Work order** block for the next milestone: its title, the Design items it delivers with their text, its check command, the decisions it or its Design items cite, the out-of-scope list, and the rules (write the milestone id to `.onplan/current-milestone` when you start it; one milestone per PR; the PR title starts with `MN:`; run the check before you stop; if the plan doesn't settle a choice, call `raise_question` and stop that milestone instead of guessing). The full plan follows after a separator and is cut at 30 KB with a note that says so. The MCP `report_check` tool records an agent-reported result (`{ milestone, command, passed, outputTail }`) shown on the project page as "agent says pass" or "agent says fail"; it never ticks a milestone. The PR drift check takes the milestone from a title that starts with `MN:` and returns `no_milestone` when the title has none and the diff isn't trivial.

The plan lock PR adds `.claude/hooks/onplan-stop.mjs` and a Stop hook in `.claude/settings.json` (timeout 600), `.cursor/hooks.json` calling the same script with `--cursor`, and `.onplan/` to `.gitignore`; the lock form has a ticked "Block the agent from finishing while the check fails" box. The hook reads the hook JSON on stdin, exits 0 when turned off (`ONPLAN_STOP_HOOK=off` or `.onplan/stop-hook-off`), when nothing changed this session, or when there is no BUILD.md / open milestone with a runnable check (with a one-line note on stderr). It picks the milestone from `.onplan/current-milestone`, then an M number in the branch name, then the first open milestone with a runnable check, skipping any milestone whose step PROGRESS.md on the default branch shows as done (on the default branch itself, only what is pushed counts), so a left-over `current-milestone` doesn't keep checking finished work; runs the check with a 9 minute timeout keeping the last 2000 characters; passes on exit 0; and on failure prints `{"decision":"block","reason":...}` naming the milestone, command and output tail. When that check passes it also runs the checks of the milestones already merged (each command once; `ONPLAN_STOP_EARLIER=off` skips them) and blocks if one now fails, naming the milestone that broke. It caps at 3 blocks per session in `.onplan/stop-hook-state.json` (resetting on a pass or a new session), uses Cursor's own `loop_count` with the same cap of 3, and reports every result to `POST /api/check-report` when `ONPLAN_URL` and `ONPLAN_TOKEN` are set (5 second timeout, failures ignored); without them the block reason adds "then call report_check with the result".

## Plan, build, check: the framework for one-shot games and apps (DEC-110)

onplan splits the work the way Anthropic's harness for long-running apps does: one session plans, one builds, and separate checkers judge the plan and the running product. A passing test is never enough on its own.

**The plan covers everything without being steered.** A new game or app is held to a checklist in `packages/planner/src/coverage.ts`: a core list for any product a person uses (look and style, screens and UI, words and tone, devices and layout, first use, scope, launch, how the checker grades) plus a pack for its type. The game pack adds the core loop and why it's fun, controls, content, difficulty and tuning, progression and saving, options and sound, and replaces the core look and UI topics with fuller ones (style samples, mockups the person approves, keeping AI art in one style, a UI kit). The app pack adds the main job, data and records, accounts and access, empty, loading and error states, accessibility, and speed and limits. The pack is picked from the build types (game first, then web or mobile); CLIs, libraries and repo plans get none. The draft prompt (`draft.v5.md`) gets the list and writes a SPEC.md section for each topic, proposing concrete values (names, numbers, colours, lines of text) as decisions "proposed by onplan" instead of leaving them open; lint rule `cover` blocks a SPEC.md that leaves one out or empty. A new type is a new pack; a lesson from a run is a new topic or a sharper line in its pack.

**Taste calls come once, up front.** The intent step (`intent.v5.md`) grows a short idea into the whole product a person would expect and asks the pack's taste calls in the same page as the playback: art style and mood, tone and languages, how big the first version is, devices, sound, pace, difficulty, plus up to 3 the idea raises. Each comes with a suggested answer and why, and is already set to it (`## T1 Your call: ...` in answers.md, "Your calls" on the Check page); the person changes only the ones they'd do differently. INTENT.md keeps the answers under "The person's calls"; the draft records each as a decision citing its T-number, and requirements may cite T-numbers as their source.

**A separate plan checker.** Each outline round of a game or app plan also runs `plancheck.v1.md` (model `planChecker`, the drafter when unset), which never wrote the plan: it grades every checklist topic complete, thin or missing against the pack's reference plan (`packages/planner/packs/game.reference.md`, cut down from the castle attack plan) and the milestones together, and says whether onplan or the person should fill each gap, with a question and a suggested answer for the person's. Code decides the verdict: it passes only when every topic and the milestones are complete and lint finds no section missing. Gaps join the round as blocking items, so onplan fills what it can and the person gets the taste calls in that round's one set of questions. A game or app plan gets 2 more rounds than `maxRounds` for this. The final version is checked again when the run finishes; `final/PLAN_CHECK.md` and `onplan-record.json` record the result, and **the plan doesn't lock until that check passed** (`planCheckGate`).

**Every step says what must work in the app.** Web, mobile and game steps have a `Done in the app:` line of numbered criteria a person can do in a browser (lint rule `app`), and AGENTS.md gives a "Run locally" command.

**A separate checker plays the build.** The lock of such a plan adds `.claude/agents/onplan-checker.md`, a Claude Code subagent with Playwright MCP tools and no edit tools, and `.mcp.json` with `@playwright/mcp@0.0.88` (merged into the repo's own `.mcp.json`). AGENTS.md gets "Check it in the app" and "Build the whole plan". The checker starts the app, does each criterion, plays freely at 1280 by 800 and 390 by 844, screenshots to `.onplan/checks/Mn/`, and writes `.onplan/checks/Mn.json` with the commit, each criterion's result, scores and bugs. It grades with SPEC.md's "How the checker grades" lines (`- **Challenge (pass 7):** ...`), or function 8, craft, design and depth 6.

**The Stop hook waits for the checker.** After a milestone's check passes, a step with criteria needs a passing report for the current commit (only PROGRESS.md and `.onplan/` may change since). The hook judges the report from its parts, never from a `passed` field; with no report, a stale one or a failing one it blocks with the criteria that failed, the grades under their marks and the bugs. After 3 failed reports (`ONPLAN_CHECKER_ROUNDS`) it lets the agent stop for a person. `ONPLAN_CHECKER=off` turns it off.

**One shot.** `.onplan/run-all` (or `ONPLAN_RUN_ALL=1`) makes the hook send the agent on to the next milestone each time one passes, until the plan is done, stopping only where a step's Needs a person line names something a person does (picking a style, approving mockups, playing a build). The last step is the launch (DEC-109).

**It learns from your own runs, automatically (DEC-111).** When a game or app run finishes, onplan keeps three things in the project owner's account, with no step for them: the taste calls they answered differently from the suggestion, their corrections to the playback, and what the plan checker found missing the first time (`final/LESSONS.json`, the `lessons` table). Their next plan of the same kind reads the newest 40: the intent step suggests what they chose before ("What this person chose on their earlier plans"), and the draft and the plan checker cover what earlier plans missed from the start ("What this person's earlier plans missed at first"). A run reads its lessons once (`input/lessons.json`). The Check page says how many were used, lists them, and has "Forget what onplan learned" (`POST /api/lessons`), which deletes them from the next plan on. What the build checker catches in the repo isn't learned yet: those reports stay in the repo.

**Later: share a run to improve onplan.** After the game one-shot works: an opt-in "share this run" button that shows exactly what is sent and sends only what the plan missed (what the person had to add after the checklist said complete), what the checker caught late, and which suggested taste picks people kept or changed, with code, keys and personal details stripped. Shared runs feed the packs, so the next plan covers what the last person had to ask for. Not built yet.

## Milestone checks

Milestones are done only when their check passed and their Design items exist. The server never runs a user's code: command checks run in the user's GitHub Actions and URL checks run on the server.

- `GET /api/milestones` (agent token) lists open milestones with `id`, `title` and `check`.
- `POST /api/milestone-check` (agent token) accepts `{ repo, commit, results: [{ milestone, passed, outputTail }] }` for the project's linked repo, refuses a commit that is not on the default branch when the GitHub App is installed, calls `setMilestoneCheck` on the hosted plan, stores a failing output tail (last 2000 characters), and when `milestoneMissing` is empty ticks the milestone, releases its claims, logs `Check passed for MN at <short sha>` and records an event.
- URL checks (`http(s)` checks) run after each merge webhook and from the project page's "Run URL checks" button, with a 20 second timeout and the same localhost/private-address refusal as Coolify URLs; 2xx passes. In the repo's `milestone-checks` workflow job, a URL check of a milestone PROGRESS.md shows as done is also run after each push to the default branch, asking every 15 seconds until it answers 2xx or `ONPLAN_LAUNCH_WAIT_MINUTES` (repository variable, default 10) runs out, so a launch step passes once the host has deployed the push.
- The workflow template needs no token (DEC-100). Its `onplan milestone checks` job runs on pushes to the default branch: it runs the command check of each open milestone in BUILD.md whose step PROGRESS.md shows as done, with a 10 minute timeout, on the Python version the plan names (DEC-101). Its `onplan plan check` job runs `--check` on pull requests. Both write their results as annotations; GitHub sends `check_run` and the GitHub App reads them. The two routes above stay for repos locked earlier and for other CI.
- The project page shows each milestone's last result and date (and the failing output tail), and `get_plan`'s Next line and `log_change`'s Still left line include the last failing output tail for the next milestone.

## The gap catalog and how it learns

`templates/agent-files/gap-catalog.json` holds general questions every plan must answer: 33 common ones and 35 for particular build types. It was built from every guess and missing question the four models raised (each question lists its sources). Examples: what happens to non-http links, what a file input's format is, the exit code for each outcome, exact output strings, a lock file and `.gitignore` for a new repo, injectable timeouts for tests, schemas for any data that crosses steps, a library still written as "A or B". On the website, with Postgres, the drafter also gets the questions of the requirements catalog (`catalog/`) that fit the build type, each with a recommended answer it takes when the idea does not settle it. The run records which catalog it used. Without that catalog only the file is asked.

The draft must answer every catalog question for the project or mark it open, so the gaps are settled before the first outline round instead of after. When a run ends, the `generalize` call turns the guesses the outliners still had into new general questions in the run's `catalog-additions.json`. `npm run plan -- --merge-catalog` adds them to the catalog (bumping its version); a person reviews and merges that change through a pull request.

Measured on linkwatch: with the catalog, the first outline round had 20% fewer items (262 against 326), 18% fewer guesses and 41% fewer missing questions than the same run without it.

## The agent files and templates

`templates/agent-files/` holds the templates the draft fills (`files/*.tmpl`), the completeness checklist (CHECKLIST.md), the build-type sections (build-types.md), the intake questions for the future web app (intake.json) and the gap catalog. A finished plan is AGENTS.md (the main file every agent reads) with CLAUDE.md importing it, SPEC.md, BUILD_STEPS.md, DECISIONS.md, PROGRESS.md, plus INTENT.md and EXAMPLES.md from the intent step. The checklist's rules are what `--check` and the slot checks enforce.

## What four models found (December 19 tests)

Tim pasted the same packet into four models: prompt 1 asked each to outline the small linkwatch CLI plan, prompt 2 the drone app plan, and prompt 3 to run the whole workflow on the raw linkwatch idea. Full detail is in WORKFLOW-TEST.md.

| Model | linkwatch outline | Drone outline | Ran the workflow itself | Picked choices for the person? |
|---|---|---|---|---|
| Gemini (2 runs of prompt 3) | not run | could not build; 6 questions | could not build; 5 and 6 gaps left | Yes, as the prompt allowed |
| DeepSeek (fresh runs) | could build; 6 questions | could build; 29 questions | said it could build after 2 rounds of reading its own files | Yes, as the prompt allowed |
| ChatGPT | could not build; 14 questions | could not build; 30 questions | could not build; 3 choices left open | **No**: it left the 3 person choices open |
| Grok | could not build; 18 questions | could not build; 21 questions | could not build; 4 gaps left | Yes, and said so |
| Claude (hand test, first workflow version) | 39 gaps on a stranger read | 25 gaps | not applicable | not applicable |

Gaps that every model that read the plan raised:

- **linkwatch:** what happens when robots.txt itself fails; how mailto:, tel: and #fragment links are handled; which step parses `--json`, `--out` and `--max-pages` (later steps change `src/cli.ts` without listing it); the exact text report lines; pinned versions and the lock file for `npm ci`; reason strings for each failure.
- **Drone app:** the tracker left as "OpenCV or detector matching"; no map component named; no pinned versions for the Android toolchain and libraries; the LogEvent and world-model JSON shapes described only in prose. Grok and Claude both found the velocity-frame contradiction (north/east/up in the spec against DJI's body frame).

Lessons: plans that say "no open questions" still leave interfaces, strings and shapes to guess; the same model fills a gap differently from run to run (Gemini's two runs differed in 9 places); and most models will pick for the person if asked, so the tool never lets a model pick.

## Proof that the tool works (fresh Claude sessions as every model)

`npm run plan` was run in manual mode on three different kinds of project, with a fresh Claude session answering each prompt file and the person's choices answered with the recommended option (test stand-in, logged as test picks):

| Project | Kind | Round 0 (draft) | Outline round 1 | Outline round 2 |
|---|---|---|---|---|
| linkwatch | new CLI, from an idea | 82 items, 31 choices (10 for the person) | 262 items, 71 choices; one outliner could build | 207 items; both outliners could build; missing questions 24 to 11 |
| teamnotes | made-up web app with Postgres and emailed sign-in links | 112 items, 36 choices (13 for the person) | 355 items, 118 choices; neither could build | 300 items; both could build; missing questions 45 to 22 |
| Drone app | existing repo with its own plan format | 62 choices (6 for the person) | 606 items, 169 choices | not reached: the revise call couldn't return the whole 150 KB plan in one answer |

What this shows, honestly:

- The loop works end to end on all three kinds of project, with no build-type-specific logic deciding what is a choice.
- It converges, but slowly: items fell 21% and 15% per round, missing questions halved each round, and every outliner could build by round 2. Neither project reached zero guesses in two rounds; at this rate it takes several more.
- Round 1 used outline prompt v1, which counted every assumption; round 2 used v2, which counts only guesses a user or a test would notice. Part of the round-2 drop is that change.
- The intent stage (examples, playback, traceability, preview) was added after these runs started, so it has been tested with fake models only, not yet with real ones.

## Commands

From the ONPLAN repo root (Node 22, after `npm ci`):

```bash
# Start a plan from an idea file or a repo folder (models from the config; keys from the environment)
npm run plan -- path/to/idea.md --dir plans/myproject
npm run plan -- path/to/repo --dir plans/myrepo

# After filling in the answers file the tool names
npm run plan -- --apply --dir plans/myproject

# Continue after pasting manual answers, see the run log, use newer prompts
npm run plan -- --dir plans/myproject
npm run plan -- --status --dir plans/myproject
npm run plan -- --upgrade-prompts --dir plans/myproject

# Finish: copy the plan into the repo, add learned catalog questions (then open PRs)
npm run plan -- --write --dir plans/myrepo
npm run plan -- --merge-catalog --dir plans/myproject

# Maintain mode
npm run plan -- --check path/to/repo
npm run plan -- --replan path/to/repo --dir plans/myrepo-replan
```

Models are set in a config file passed with `--config` (defaults in `packages/planner/src/config.ts`): per Q6 and Q7, Claude Sonnet 5.6 drafts, sorts, revises and previews; Claude Haiku 5.5 runs the outline checks and DeepSeek is the second outline model. The revise call returns patches to sections, not whole files, so a large plan fits in one answer. Keys come only from `ANTHROPIC_API_KEY` and `DEEPSEEK_API_KEY`. A model whose key isn't set switches to manual mode: the tool writes the prompt to `manual/<call>.prompt.md` for pasting into any chat (ChatGPT, Gemini, Grok, anything) and reads the answer back from `manual/<call>.answer.md`. Cost controls: a per-model output cap and effort, a round limit (4), a budget in dollars that stops the run before the next API call ($20 default), and a token and cost table in `run-log.md`. Every call's input and output is saved under `calls/`, so a run can be repeated and audited.

## Built, and still to build

Built (pull request #3, `packages/planner`, fake-model tests):

- the whole loop above, manual mode, cost controls, the gap catalog and its learning step, required slots and cheap checks, the intent stage, `--check` and `--replan`, versioned prompts and a record of which versions made each plan;
- **Revise for big plans (2026-12-21):** the revise call returns patches to sections (`revise.v3.md`) instead of whole files, so a plan the size of the drone app's fits in one answer; whole-file answers from older prompts still apply;
- **The exit rule (2026-12-21):** the loop stops when an outline round finds no guesses a user or a test would notice, or when the round limit is hit; either way the items still open are listed for the user in `final/LEFTOVERS.md`, the run log and the final message.

Still to build or decide:

- **A real cross-company run:** the proof used fresh Claude sessions for every model; the next run uses Claude (Sonnet 5.6 writes plans, Haiku 5.5 outlines) and DeepSeek through their APIs, as the default config does.
- **The intent stage with real models.**
- **onplan's own plan:** updated files are prepared in `docs/plan-updates/` (Q6 to Q9 and the exit rule recorded, Q10 reversed by DEC-81 with the web-product framing, DEC-75 to DEC-82, all build steps 1 to 27 active again plus step 28 for the `--check` GitHub Action and drift report, Interfaces on every step, Exact strings and Data shapes, Dependencies). A scratch copy of the repo with those files passes `--check` ("The plan and the code agree."). They still need to be copied over `SPEC.md`, `BUILD_STEPS.md` and `DECISIONS.md` (those files were permission-denied for this run).

## Open decisions for Tim

DECISIONS.md holds the build decisions. Tim answered these on 2026-12-21:

1. **Q6 [answered]:** Sonnet writes plans, Haiku runs the outline checks. Defaults in `packages/planner/src/config.ts` now use Claude Sonnet 5.6 for plan calls and Claude Haiku 5.5 for outline checks.
2. **Q7 [answered]:** DeepSeek is the second outline model.
3. **Q8 [answered]:** keep the intake defaults as they are.
4. **Q9 [answered]:** test stubs for JavaScript and TypeScript only.
5. **Q10 [answered then reversed 2026-12-21 by DEC-81]:** Tim first answered "drop steps 14 to 22, replace 9 and 10 with the `--check` GitHub Action, move 2 to 4, 23 to 25 and 27 to Later", then corrected the product framing: **onplan is a web product**; "CLI" meant a coding CLI does the programming. All build steps 1 to 27 are active again, and the `--check` GitHub Action is an addition (step 28), not a replacement for steps 9 and 10. The engine is the backend the website runs plus the PR check that watches the coding CLI's pull requests. Hosting is Coolify on Tim's Contabo VPS with the Anthropic and DeepSeek keys as environment variables there.
6. **The exit rule [answered 2026-12-21]:** the loop stops when an outline round finds no guesses a user or a test would notice, or when the round limit is hit; either way it lists what's left for the user (see step 8 above).
