# Completeness checklist for agent files

What onplan can check before any coding model starts work in a repo.

**Source tags:** `[A#]` / `[O#]` = straight from Anthropic or OpenAI guidance (see GUIDANCE.md). `[ours]` = our own addition, not in either company's docs.
**Levels:** `block` = an agent shouldn't start until fixed. `warn` = flag it. `info` = nice to have.
**How:** `D` = deterministic (file reads, regex, git), no model needed. `M` = needs a model call.

Build-type checks (T-WEB, T-API, T-MOB and so on) are in build-types.md and are all `[ours]`.

**New repos:** when a plan is checked before its code exists, F8, A9 and A10 count a file, path, test or script as present if some step's Files line in BUILD_STEPS.md creates it (an npm script counts when the step that creates `package.json` lists it in its Do line or Interfaces). F7 applies only when the plan or code uses environment variables. Once the build starts, these checks run against the real repo. `[ours]`

## 1. Files present

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| F1 | `AGENTS.md` exists at repo root and isn't empty | block | D | Codex reads AGENTS.md and skips empty files [O2][O1] |
| F2 | `CLAUDE.md` (or `.claude/CLAUDE.md`) exists and imports `@AGENTS.md`, or is a symlink to it | block | D | Recommended way to share one file [A1] |
| F3 | No `CLAUDE.md` that only tells Claude in words to read AGENTS.md (no `@` import) | warn | D | Claude sees AGENTS.md only if it decides to open it [A1] |
| F4 | `SPEC.md` exists | block | D | Review against SPEC.md [A2]; [ours] as a required file |
| F5 | `BUILD_STEPS.md` exists (or onplan's `BUILD.md` with milestones) | block | D | [ours]; OpenAI's plan pattern [O4] |
| F6 | `PROGRESS.md` exists (or `BUILD.md` Agent log) | block | D | Progress section pattern [O4]; [ours] as a separate file |
| F7 | `.env.example` exists when the code reads env vars | warn | D | Point at `.env.example` for env setup [A2]; [ours] as a check |
| F8 | At least one test file or test command exists | block | D | Give the agent a check to run [A2]; test commands [O1][O3] |
| F9 | `CLAUDE.local.md` is in `.gitignore` if present | warn | D | [A1][A2] |
| F10 | A committed `CLAUDE.local.md` doesn't exist in a repo that relies on AGENTS.md | warn | D | It stops Claude reading AGENTS.md directly [A1] |
| F11 | If `AGENTS.override.md` exists, warn that Claude ignores it | warn | D | Codex reads it [O2]; Claude doesn't [A1] |
| F12 | `DECISIONS.md` exists (or SPEC.md has a Decisions section) when BUILD_STEPS.md exists | warn | D | [ours] |

## 2. AGENTS.md content

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| A1 | Has a test command (in a code span or code block) | block | D | [A2][O1][O3] |
| A2 | Has a way to run a single test | warn | D | [A2] |
| A3 | Has build/run and lint or typecheck commands where the stack has them | warn | D | [O1][O3][A2] |
| A4 | States what "done" means / how to verify | block | D (heading or "done" section) | [O3][A2] |
| A5 | Has a "never" / constraints section | warn | D | [O3] |
| A6 | Under 200 lines | warn | D | [A1][A2] |
| A7 | All instruction files on any folder path total under 32 KiB | block | D | Codex stops loading past 32 KiB [O2] |
| A8 | No secrets: matches for key patterns (`sk-`, `ghp_`, `AKIA`, `-----BEGIN`, `postgres://user:pass@`) | block | D | [A3] |
| A9 | Every path it names (`src/...`, files in code spans) exists in the repo | warn | D | `/doctor prompt-audit` flags references to missing files [A1] |
| A10 | Every command it names exists (npm script in `package.json`, Makefile target, file in `scripts/`) | warn | D | Same audit idea [A1]; [ours] as a check |
| A11 | No contradictions between AGENTS.md, nested files and `.claude/rules/` | warn | M | Claude may pick either of two conflicting rules [A1] |
| A12 | Emphasis count: more than 3 lines with IMPORTANT / MUST / NEVER in caps | info | D | Emphasis isn't the fix; long file or needs a hook [A2] |
| A13 | Unfilled template placeholders (`<...>`, `TODO`, `TBD`) | block | D | [ours] |
| A14 | Points to SPEC.md, BUILD_STEPS.md and PROGRESS.md by name | warn | D | [ours]; plans need to be named in AGENTS.md [O4] |
| A15 | Big generic sections the agent can derive (full directory tree, dependency list) | info | M | `/doctor` cuts these [A1] |

## 3. CLAUDE.md / AGENTS.md drift

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| C1 | If CLAUDE.md is not an import or symlink, its rules match AGENTS.md (same commands, no conflicting rules) | warn | D for commands, M for rules | Two files: Claude reads CLAUDE.md only [A1]; Codex reads AGENTS.md only [O2] |
| C2 | Claude-only lines in CLAUDE.md (below the import) don't contradict AGENTS.md | warn | M | [A1] |
| C3 | Nested folders: every `AGENTS.md` below root has a sibling `CLAUDE.md` with `@AGENTS.md` once any CLAUDE.md exists | warn | D | [A1] |
| C4 | Generated copies (Copilot, Cursor), where the repo has them, match their source | warn | D | onplan's existing `inSync` [ours] |
| C5 | Hard rules worded as "never/always" that a hook or CI could enforce, but no hook exists | info | M | Rules that can't have exceptions belong in hooks [A2] |

## 4. SPEC.md content

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| S1 | Has Purpose of at least 20 words | block | D | Purpose / Big Picture [O4] |
| S2 | Has numbered requirements (R1, R2...) | warn | D | [ours]; reviews check every requirement [A2] |
| S3 | Each requirement has a check | warn | D | Validation and acceptance [O4] |
| S4 | Has Out of scope | warn | D | [ours] (matches onplan's lint) |
| S5 | Has Decisions with dates and reasons, here or in DECISIONS.md | warn | D | Decision log with rationale [O4] |
| S6 | Has Tech stack and deploy target | warn | D | [ours] |
| S7 | Open questions older than 7 days | warn | D | [ours] (matches onplan's lint) |
| S8 | `Last reviewed` date older than the newest commit touching `src/` by more than 30 days | warn | D | Living document [O1][A3]; threshold [ours] |

## 5. BUILD_STEPS.md content

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| B1 | At least one numbered step | block | D | [O4] |
| B2 | Every step has a Check line with a command in a code span | block | D | Pass/fail check [A2]; Concrete steps + validation [O4] |
| B3 | Every step names the files it touches | warn | D | Plan of work names files [O4] |
| B4 | Every step says which requirements it covers, and every requirement is covered by some step | warn | D | [ours] |
| B5 | Steps that need a person are marked | info | D | [ours] |
| B6 | No step leaves a decision to the agent: none of "choose", "decide", "pick", "e.g.", "for example", "such as", "as needed", "if needed", "appropriate", "TBD", "TODO", "if it fits", "or similar", "something like", "optional" (whole phrases, any case) in SPEC.md or a step's Goal or Do lines. A plan isn't complete while any step contains an unmade decision | block | D | [ours] |
| B7 | Every step has a Decisions line, and every id on it exists in DECISIONS.md or SPEC.md Decisions | warn | D | [ours] |
| B8 | DECISIONS.md has no open question marked `[open]` before an unattended run starts | block | D | [ours] |
| B9 | Every step that creates something a later step or a test uses has an Interfaces line with signatures or shapes, and none says "not decided yet" | warn | D | [ours] |
| B10 | Every requirement's check names a test file that appears in some step's Files | warn | D | [ours] |

## 6. PROGRESS.md truth checks

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| P1 | One row per step in BUILD_STEPS.md, same numbers | warn | D | Progress matches the plan [O4] |
| P2 | Every row that isn't "not started" has a timestamp | warn | D | Timestamp every entry [O4] |
| P3 | Every "done" row names a commit that exists in the repo history | block | D (git) | [ours] |
| P4 | That commit (or later) touched the files the step lists | warn | D (git) | [ours] |
| P5 | Every "done" row names the check command, and CI passed on that commit (GitHub check runs) | warn | D (GitHub API) | Evidence over claims [A2]; CI link [ours] |
| P6 | Partly done work is split into done / remaining | info | D | [O4] |
| P7 | `Last updated` older than the newest commit by more than 3 days while steps are open | warn | D | Must match the real state [O4]; threshold [ours] |
| P8 | Blocked items say what unblocks them | warn | D | [ours] |
| P9 | Optional deep check: a model reads the diff since the last done step and says whether it plausibly does what the step says | info | M | Review against the spec [A2]; [ours] as automation |

## 7. Git control

Agent files are only trustworthy if they're in git: committed, reviewable and easy to roll back. All checks in this group are `[ours]`.

| Id | Check | Level | How | Source |
|---|---|---|---|---|
| G1 | Every agent file (AGENTS.md, CLAUDE.md, SPEC.md, BUILD_STEPS.md, PROGRESS.md, .env.example, nested AGENTS.md/CLAUDE.md, `.claude/settings.json`) is tracked in git: present on the default branch, or in `git ls-files` locally | block | D | [ours] |
| G2 | None of them is matched by `.gitignore` (`git check-ignore`). Only `CLAUDE.local.md` and `.env` should be ignored | block | D | [ours]; `CLAUDE.local.md` gitignored [A1] |
| G3 | No uncommitted changes to agent files in the working tree (`git status --porcelain`, CLI only) | warn | D | [ours] |
| G4 | The local copy matches the default branch (`git diff origin/<default> -- <file>`), so an agent isn't working from a diverged copy | warn | D | [ours] |
| G5 | onplan's hosted copy of the plan matches the repo's copy on the default branch; if not, say which is newer | warn | D | [ours] |
| G6 | Generated copies (Copilot, Cursor) were committed in the same commit or PR as the source change | info | D (git) | [ours] |
| G7 | Agent-file changes reached the default branch through a pull request, not a direct push | info | D (GitHub API) | [ours] |
| G8 | onplan itself never writes agent files to the default branch: every change it makes is a commit on a branch with a PR, so it can be reviewed and reverted | rule | n/a | [ours] |

## 8. Readiness score

onplan can call a repo **ready for agents** when there are no `block` findings. Show `warn` items as a to-do list. This rule is ours.

Suggested order of checks so the cheapest run first: F → G → A (D only) → B → S → P (git) → C → anything marked M.
