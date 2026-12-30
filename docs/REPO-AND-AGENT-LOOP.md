# onplan: plan from an existing repo, and the agent loop

Status: proposed, 2026-12-30. Builds on main at `f997e76` (PR #29). New milestone **M18**, build steps **45 to 49**, decisions **DEC-102 to DEC-106**.

Two things make onplan part of everyday coding:

1. **Existing repos.** Point onplan at code you already have. It reads the code, writes down what's already there, and plans only what comes next.
2. **Agent loop.** Any coding agent, with or without MCP, gets three plain commands: `next`, `done` and `ask`. Progress and questions travel through git and pull requests, so there is still no token to paste.

---

## 1. What exists today (checked on main)

### Starting from a repo
- `/new` has **Start from an existing repo instead**. It starts a plan run with `useRepo` (`packages/server/src/planrun.ts`, `runPlanStartJob`).
- The run reads `github.getRepoSnapshot`: the file tree, manifest files (4 KB each) and 40 commit subjects. `formatSnapshot` cuts that to 250 paths and 18 KB (`packages/core/src/generate.ts`).
- Plan files already in the repo (BUILD_STEPS.md, SPEC.md and so on, up to 90 KB) go to the import step.
- Later steps get `repoContext`: the repo files that the plan names, up to 40 KB (`packages/planner/src/engine.ts`).
- The connector's `start_plan` takes an idea only. There is no way to plan a repo from Claude Code.

**What's missing:** the planner never reads source code before it drafts, and nothing records what's already built. The draft plans the app as if from scratch, and Step 1 can rebuild something that exists. The lint (`packages/planner/src/lint.ts`) accepts repo paths as known, but it doesn't flag a step that marks an existing file as `(new)`.

### The agent loop
- MCP tools (`packages/mcp/src/server.ts`): `get_plan` (work order, then the whole plan up to 30 KB), `log_change`, `raise_question`, `report_check`, and `claim_milestone` on hosted projects.
- The lock PR adds the Stop hook (`.claude/hooks/onplan-stop.mjs`, `.cursor/hooks.json`), a "Build the next milestone" section in AGENTS.md (`withNextMilestone`), and `.onplan/` in `.gitignore`.
- A milestone ticks only when CI's check passes and PROGRESS.md shows its step as done (`notBuiltYet`, `applyMilestoneResults`).

**What's missing:**
- The `onplan-mcp` CLI isn't published (D1), so nothing from onplan runs inside a user's repo apart from the Stop hook.
- "Done" isn't one action. The agent has to edit PROGRESS.md's table by hand, in the exact shape that `notBuiltYet` reads.
- A question an agent writes into the repo never reaches the person. The hosted plan is the source of truth, and the webhook reads the repo's BUILD.md only when a project has no hosted plan.

---

## 2. Part 1: Plan from an existing repo

### 2.1 What the person sees
1. On `/new`, open **Start from an existing repo instead**, pick the repo, and write what you want next in the idea box ("add Stripe billing", "make it work offline"). The box can stay empty.
2. The first planning step is **Read the repo**. With your own AI, the connector or the copied prompt does it. In Claude Code inside the repo, the agent reads the files itself.
3. **Check** shows two lists: **What's there now** (features, each with the files that show it) and **What you want next**. Untick anything that's wrong, then press **Looks right**.
4. Choices, Look and Repo work as they do today. The plan's first step is a baseline (see 2.5), then only new work.
5. The lock PR adds `REPO_MAP.md` beside the plan files.

### 2.2 New planner phase: survey
- It runs before `intent`, only when `source.kind === "repo"`. The phases become `survey`, `intent`, `intent_answer`, `draft` and the rest, unchanged.
- It's one model call, with the prompt `survey.v1.md` in `packages/planner/prompts`. Add `survey` to the prompt list and to `TASK_TITLE` as "Read the repo".
- **Input:** the full tree (paths only, no cap), the manifests, 40 commit subjects, and the files chosen by `pickSurveyFiles`.
- **`pickSurveyFiles(tree, manifests, buildTypes)`** is new, in `packages/planner/src/survey.ts`. It needs no model and works in this order, up to 120 KB in all and 8 KB a file:
  1. README files, then `AGENTS.md`, `CLAUDE.md` and `.env.example`.
  2. Manifests (package.json, pyproject.toml, go.mod, Cargo.toml, Gemfile, pom.xml, Makefile).
  3. CI workflows under `.github/workflows/`.
  4. Entry points for each type that `detectBuildTypes` finds. For example: `src/index.*`, `src/main.*` and `main.*`; `app/**/page.*` and `app/**/route.*` (first 15); `pages/**` (first 15); `cmd/*/main.go`; `manage.py` and `*/urls.py`.
  5. Schema files: `prisma/schema.prisma`, `**/schema.*`, `**/models.*`, the three newest files under a `migrations/` folder.
  6. The first five files under `docs/` with a `.md` ending.
  7. The names of test files only, with no contents.
- **The prompt tells an agent that can open the repo** (Claude Code or Cursor in the folder) to run `git ls-files` and read more files itself, and to cite only paths that exist.

**Answer (JSON):**
```json
{
  "summary": "one or two sentences: what this repo is and who uses it",
  "stack": [{ "name": "Next.js 15", "evidence": "package.json" }],
  "commands": {
    "install": { "command": "npm ci", "evidence": "package-lock.json" },
    "run": { "command": "npm run dev", "evidence": "package.json" },
    "build": null, "test": { "command": "npm test", "evidence": "package.json" },
    "lint": null, "typecheck": null
  },
  "areas": [{ "name": "Web app", "paths": ["apps/web"], "what": "Next.js pages and API routes" }],
  "features": [{ "id": "F1", "text": "Users sign in with GitHub", "evidence": ["apps/web/app/api/auth/github/route.ts"], "tests": ["packages/server/test/ghauth.test.ts"], "status": "works" }],
  "conventions": ["Raw SQL behind a Db interface, no ORM"],
  "gaps": [{ "text": "No tests for billing", "evidence": ["src/billing.ts"] }],
  "unknowns": ["Where production runs"],
  "tree": ["only when onplan can't read the repo: the output of git ls-files"]
}
```
`status` is one of `works`, `partial` or `unknown`. `works` needs at least one test path, or a route or page the feature is wired to.

**`validateRepoMap(map, tree, manifests)`** goes in `packages/planner/src/survey.ts`. It returns problem lines, which are shown as task errors like every other step:
- Every path in `evidence`, `tests`, `areas.paths` and `gaps.evidence` must be in the tree. A folder matches any path under it.
- A command counts only if it appears in a manifest script, a Makefile target, or a code block in a README. Otherwise the answer must move it to `unknowns`, and the error says which.
- There must be at least one feature. Ids run `F1`, `F2` and so on, with no repeats. Every feature has at least one evidence path.
- The whole answer is at most 40 KB.

**Which tree it checks against:** the GitHub tree when onplan can read the repo (the App is installed, or the repo is public). Otherwise it uses the `tree` field that the agent sent, and the Check page says "Not checked against GitHub".

**Saved in the run**, not in a new table (the files go in `plan_run_files`):
- `input/survey-files.json`: the paths that were picked.
- `plan/REPO_MAP.json`: the answer.
- `plan/REPO_MAP.md`: rendered by `renderRepoMap` in code, never written by the model.
- `final/REPO_MAP.md`.

Runs started before this change have no `survey` phase and go on as before.

### 2.3 How the rest of the plan uses it
- **Intent (repo):** `intent.v4.md` gets REPO_MAP.md in place of the raw snapshot. It plays back "What's there now" (each F id) and "What you want next" (the idea box). With an empty idea box, it adds one question for the person: "What should change first?"
- **Check page:** each F line has a **Not right** box. Ticked lines go back to the model as corrections in `intent_answer`, and the feature's `status` becomes `unknown`.
- **Draft:** `draft.v4.md` gets REPO_MAP.md and these rules:
  - Plan only new work.
  - Cite the F ids that a step builds on.
  - Never schedule a step that rebuilds an F item marked `works`.
  - Take the AGENTS.md Commands from `commands`, and write `unknown` where the map has none.
  - Catalog slots that the map answers get `status: "answered_by_repo"`, with the evidence path in `where`.
- **SPEC.md:** for repo sources, `## What exists` is a required section that lists the F ids. Add it to the lint's required sections when the source is a repo.
- **New lint rule `rebuild`** (block): a step's Files line marks a path `(new)` that is already in the repo tree.
- **Outline prompt (`outline.v5.md`):** flag any step that redoes an F item.
- **PROGRESS.md:** seeded with a `## Already built` list of F ids and their text. `notBuiltYet` reads only the Steps table, so this doesn't tick anything.

### 2.4 Connector and CLI
- **`start_plan(idea, new_project?, repo?)`:** `repo` is `owner/name` or a GitHub URL. It links the repo to the project when the person has access (the same check the Repo step uses) and starts a repo run. When the repo can't be linked, it says why and what to do, and starts nothing.
- **The `plan_with_onplan` prompt** adds: "If you're working inside a git repo and I want to plan changes to it, pass its GitHub `owner/name` as `repo`."
- **onplan's own CLI planner:** `npm run plan -- <folder>` runs the same survey, reading files from disk (`readRepoFileFromDir`). No GitHub is needed.

### 2.5 Baseline step (DEC-104)
- When the map has a test command, Step 1 (M1) is **"Baseline: the existing tests pass"**. Files: `PROGRESS.md` only. Check: the map's test command. It proves that the check pipeline works before anyone changes code.
- When the map has no test command, Step 1 is **"Add a test command"**: one smoke test, and its command becomes the check.

### 2.6 Tests
- `packages/planner/test/survey.test.ts` (new): the picker's order and caps on fixture trees (Node, Next.js, Python, Go); every validator rule; `renderRepoMap` output; the not-on-GitHub tree path.
- `packages/planner/test/engine.test.ts`: a repo source runs survey, then intent; an idea source skips survey; an old run with no survey phase resumes.
- `packages/planner/test/lint.test.ts`: the `rebuild` rule, and `## What exists` required only for repo sources.
- `packages/server/test/ownai.test.ts`: the survey task title, prompt, refused answer and accepted answer over `next_task` and `submit_result`; `start_plan` with `repo` (linked, no access, bad name).
- e2e: start from a repo with the mock GitHub, answer the survey with a scripted map, see **What's there now** on Check.

---

## 3. Part 2: The agent loop

### 3.1 What the agent sees
The lock PR's "Build the next milestone" section in AGENTS.md (`withNextMilestone`) becomes:

```
## Build the next milestone
When someone asks you to build the next milestone:
1. Run `node .onplan/onplan.mjs next`. It prints the work order for one milestone. Build only that.
2. When you think it's built, commit your work and run `node .onplan/onplan.mjs done`. It runs the milestone's check. If the check fails, fix the code and run it again. Never skip or weaken a test.
3. When `done` passes, commit the PROGRESS.md and BUILD.md changes it made, and open one pull request with the title it printed.
4. If the plan doesn't answer something, run `node .onplan/onplan.mjs ask "your question"`, commit, open a draft pull request with the title it printed, and stop work on this milestone.
Without Node, do the same by hand: take the first milestone in BUILD.md whose step PROGRESS.md doesn't show as done, build that step from BUILD_STEPS.md, run its check, and set its Status to done in PROGRESS.md.
```

### 3.2 The script: `.onplan/onplan.mjs` (DEC-102)
- **What it is:** one file, Node 18 or newer, no dependencies. The template is `templates/agent-files/files/onplan.mjs`, put into `packages/core/src/templates.ts` by `scripts/gen-templates.mjs`.
- **How it gets into a repo:** the lock PR writes it. For projects that are already locked, Settings has a button (3.5).
- **`.gitignore`:** `.onplan/` becomes `.onplan/*` plus `!.onplan/onplan.mjs`, so the script is committed and the state files (`current-milestone`, `stop-hook-off`) stay ignored. `lockPlanRun` rewrites an old `.onplan/` line to the new pair.
- **Shared logic:** it carries its own copies of `parseMilestones`, `isRunnableCheck`, `checkCommand` and `pickMilestone`. A test checks that they agree with core and with the Stop hook, the way `stop-hook.test.ts` does today.

**Steps and milestones:**
- In plans that onplan writes, milestone `Mn` is BUILD_STEPS.md step n. `buildMdFromPlanFiles` writes them that way, `withNextMilestone` says so, and `notBuiltYet` matches a PROGRESS.md row numbered n to `Mn` when the row holds the milestone's title. The script uses that mapping: the work order prints both the step number and the milestone id, and `done` writes the row for that step.
- Some plans don't line up that way, such as a hand-written BUILD.md, or onplan's own repo, where M18 covers steps 45 to 49. The test is the one `notBuiltYet` already uses: no PROGRESS.md row holds a milestone's title. Then the script works step by step instead ("step mode"). `next` picks the first step whose row isn't done, and its work order names the step. `done` runs the step's own Check line, writes that step's row, and prints the PR title `Step 45: <title>`. It adds an `Mn: ` prefix in front (`M18: Step 45: <title>`) only when `.onplan/current-milestone` names a milestone in BUILD.md, so drift can tie the PR to it. With no prefix, drift gives `no_milestone`, as it does today. Milestones still tick only through CI, as before.
- Both cases need tests: the 1:1 mapping, and a plan like this repo's where several steps make up one milestone.

**Questions and milestones:**
- A question tied to a milestone starts with a `[Mn]` tag after its status: `- **Q4** [open] [M3] Which payment provider? (raised by ana/agent, 2026-12-30)`. Today's `parseQuestion` reads this unchanged, with `[M3]` kept as the start of the text, so older readers lose nothing.
- In step mode the tag names the step instead: `[S45]`, in the same place. `ask` writes `[Mn]` when the milestone maps to a step and `[Sn]` in step mode. `next`, `done` and the webhook read both: `next` skips a step that has an open question tagged with it or with its milestone, and `done` refuses for the same questions.
- Step 48 adds optional `milestone` and `step` fields to the core `Question` type. `parseQuestion` reads them from the leading tag and takes the tag off the text, and `formatQuestion` writes it back. The script, MCP `raise_question`, the webhook and the hosted plan all use that one field.

**Commands:**

| Command | What it does | Exit |
|---|---|---|
| `next [--json]` | Picks the milestone: `.onplan/current-milestone` if that one isn't done; else the first milestone whose step PROGRESS.md doesn't show as done and that has no open question for its step. Writes its id to `.onplan/current-milestone`. Prints the work order: milestone id and title, the step's Goal, Files, Interfaces, Do, Check and Tests from BUILD_STEPS.md, the full text of each decision on its Decisions line from DECISIONS.md, Out of scope from BUILD.md, answered questions for that step, and the rules (one milestone per PR, the PR title starts with the id, run `done` before you stop). | 0 ok; 2 all done; 3 every open milestone waits on a question |
| `done [--json]` | Refuses when the working tree has changes other than PROGRESS.md and BUILD.md ("Commit your work first, then run done"), and when the milestone has an open question. Runs the check with a 10-minute timeout, the same as CI. **Pass:** sets the step's PROGRESS.md row to `done`, the HEAD short sha, `` `cmd` → pass `` and the time. Adds an Agent log line to BUILD.md. Prints the PR title `M3: <title>` and the next milestone. **Fail:** sets the row to `in progress: check failing`, prints the last 40 lines of output. | 0 pass; 1 fail or refused |
| `ask "text" [--json]` | Adds `- **Qn** [open] [M3] text (raised by <git user.name>/agent, YYYY-MM-DD)` to BUILD.md's Open questions. The leading `[M3]` tag ties the question to the milestone, and the `(raised by …)` part keeps the shape `parseQuestion` reads today (see Questions and milestones below). Sets the step's row to `blocked: Qn`. Prints "Stop work on M3. Commit, then open a draft pull request titled `M3: question Qn`." | 0 |
| `status [--json]` | One line for each milestone: done, in progress, blocked (Qn) or not started, plus open questions. | 0 |

**Rules for the script:**
- It never makes commits, never pushes and never calls the network. Git and the pull request carry everything.
- The `--json` output shapes are fixed. They're written down in `docs/AGENT-LOOP.md`, and changes must be called out in the PR (the CLI rule in AGENTS.md).
- The PROGRESS.md rows it writes must parse with `notBuiltYet`. When the file has no Steps table, it adds one from BUILD_STEPS.md.

### 3.3 The same loop over MCP
- **New tool `next_step`** (local stdio server and hosted): it returns exactly the work order that `next` prints, and nothing else. Its description says to run `node .onplan/onplan.mjs done` when the work is built, because only the agent's own machine can run the check.
- **`raise_question`** takes an optional `milestone`. With it, the question is tied to that step, so `next` and `next_step` skip that milestone until the question is answered.
- **`get_plan`** stays as it is. Its description now points to `next_step` for the work order.
- **`report_check`** stays. The hosted `get_plan` and `next_step` show the newest agent-reported result for the milestone.

### 3.4 Questions reach the person through pull requests (DEC-105)
- **Reading them:** on `pull_request` opened, synchronize and closed (`packages/server/src/webhook.ts`), the webhook compares the Open questions in the head BUILD.md with the base BUILD.md. Each new `[open]` question goes into the hosted plan with `from PR #n`, through `hub.raiseQuestion`. Duplicates are matched by text and step. This runs only for projects that have a hosted plan.
- **The project page** shows **Waiting on you**: the question, its milestone and a link to the PR. The person answers in a box.
- **Answering** uses the existing decision-change flow (`adoptReplanRun` with `change`). The answer lands as a dated DEC and a **Plan: update N** PR that marks the question answered in BUILD.md. When that merges, onplan comments once on the agent's PR: "Q4 is answered in PR #m. Merge it, then run `node .onplan/onplan.mjs next`."
- **With the connector**, `raise_question` reaches the hosted plan right away, as today. Both paths end the same way.

### 3.5 Old repos
- On a locked project, Settings, **Advanced**, **Update agent files** opens one PR (`proposeFilesPr`) that does three things: adds `.onplan/onplan.mjs`, replaces the "Build the next milestone" section in AGENTS.md, and makes the `.gitignore` change. Nothing else in the repo changes.

### 3.6 Tests
- `packages/server/test/onplan-script.test.ts` (new) runs the template in temp git repos:
  - `next`: the pick order, the skip for questions, exits 2 and 3, the `--json` shape.
  - `done`: the dirty-tree refusal, the question refusal, a passing check writes a row that `notBuiltYet` reads as done, a failing check writes `in progress` and the tail, the timeout.
  - `ask`: question numbering and the blocked row.
  - The parsers agree with core and with `onplan-stop.mjs`.
- `packages/mcp/test/server.test.ts`: `next_step` matches the script's work order for the same files; `raise_question` with `milestone`.
- `packages/server/test/webhook.test.ts` (new): new questions from a PR's BUILD.md land on the hosted plan once; no hosted plan means nothing happens; the "answered" comment is posted once.
- `packages/server/test/oneplan.test.ts`: the lock PR has the script, the new AGENTS section and the two-line `.gitignore`; an old `.onplan/` line is rewritten.
- e2e: lock a plan, run `next` and then `done` against a fixture repo, open a PR with an `ask` question, see it under **Waiting on you**, answer it, and see the Plan: update PR.

---

## 4. Build order

One PR per step. Each step's Check is `npm test && npm run build:web && npm run e2e && npm run plan -- --check .`, which must exit 0 and print `The plan and the code agree.`

| Step | What | Mainly touches |
|---|---|---|
| 45 | Survey in the planner: picker, validator, renderer, `survey.v1.md`, survey phase, CLI planner on a folder | `packages/planner/src/survey.ts` (new), `engine.ts`, `prompts/`, `source.ts`, tests |
| 46 | Repo plans on the website and the connector: survey task for your own AI, `start_plan` with `repo`, the Check page lists, `intent.v4`, `draft.v4`, `outline.v5`, the `rebuild` lint, `## What exists`, the baseline step, `REPO_MAP.md` in the lock PR | `packages/server/src/ownai.ts`, `planmcp.ts`, `planrun.ts`, `packages/planner/src/lint.ts`, `apps/web/app/p/[id]/check.tsx`, e2e |
| 47 | The `.onplan/onplan.mjs` script, its template, the lock PR files, the `.gitignore` pair, the new AGENTS section | `templates/agent-files/files/onplan.mjs` (new), `scripts/gen-templates.mjs`, `packages/core/src/templates.ts`, `planrun.ts`, tests |
| 48 | MCP `next_step`, `raise_question` with `milestone`, questions from PRs, **Waiting on you**, answers through decision changes | `packages/mcp/src/server.ts`, `packages/core/src/plan.ts`, `packages/server/src/webhook.ts`, `hub.ts`, `apps/web/app/p/[id]/build.tsx`, e2e |
| 49 | **Update agent files** for locked projects, and the docs | `apps/web/app/p/[id]/settings`, `docs/USING.md`, `docs/CONNECTOR.md`, `docs/ONPLAN.md`, `docs/API.md`, `docs/AGENT-LOOP.md` (new) |

## 5. Decisions (proposed; Tim confirms)

- **DEC-102** The agent loop ships as one committed file, `.onplan/onplan.mjs`. It has no dependencies and makes no network calls. onplan isn't published to npm (D1 stays).
- **DEC-103** A repo plan starts with a survey that writes `REPO_MAP.md`. Every path in it is checked against the repo tree. The plan covers only new work.
- **DEC-104** Step 1 of a repo plan is a baseline: the existing tests pass. When the repo has no test command, Step 1 adds one.
- **DEC-105** Questions an agent raises in the repo reach the person through the pull request. Answers come back as a Plan: update PR. No token is needed.
- **DEC-106** "Done" is a command that runs the check and writes PROGRESS.md. Only CI ticks a milestone, as before.

## 6. Out of scope for M18
- Re-reading the repo later ("Refresh from repo") after the plan is locked.
- Tickets (GitHub or Linear issues), gating on open questions with a hook, and release notes: ideas 4 to 6 from Dec 30.
- An npm package for the CLI.
