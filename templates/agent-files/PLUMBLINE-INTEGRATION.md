# Where these checks plug into Plumbline

Written against commit 44037e6 on the default branch (Dec 19, 2026). This PR adds docs and templates only; no code changes.

## Fix this first: the sync would erase AGENTS.md

`packages/core/src/agentfiles.ts` treats whichever of CLAUDE.md / AGENTS.md is hand-written as the source and copies its full text into the other files (decision D19).

With the recommended setup, CLAUDE.md is just `@AGENTS.md`. Then:
1. `chooseSource` sees two hand-written files that differ, picks CLAUDE.md (the default preference) and reports a conflict.
2. `sync-agents` (`syncAgents` in `packages/mcp/src/cli.ts`) adds the Plumbline snippet to CLAUDE.md, then `renderAgentFiles` writes AGENTS.md as the generated mark plus `@AGENTS.md` and the snippet, replacing the real instructions. The old AGENTS.md survives only as `AGENTS.md.bak`.
3. Copilot's and Cursor's files also get a bare `@AGENTS.md`, which those tools don't expand.

Proposed change, not applied (needs Tim's call, since it changes D19):
- In `chooseSource`, if CLAUDE.md's body is only an `@AGENTS.md` import (plus optional Claude-only lines), treat **AGENTS.md as the source** and never overwrite CLAUDE.md.
- Generate Copilot/Cursor copies from AGENTS.md. (agents.md lists Cursor and GitHub Copilot's coding agent as reading AGENTS.md already, so those copies may become optional [O1].)
- `plumbline-mcp init` writes AGENTS.md plus a one-line CLAUDE.md, matching Anthropic's docs [A1].
- Add a test in `packages/core/test/agentfiles.test.ts` for the import case.

## Git control: Plumbline changes agent files only through git

Tim wants the agent files git-controlled. What that means for Plumbline (our design, proposed):

- **The repo is the record.** Agent files live in git and every change has a commit, an author and a way to revert it.
- **Plumbline proposes, people merge.** Any fix Plumbline makes to a repo's agent files (filling a template, syncing copies, ticking PROGRESS.md) goes out as a branch plus a pull request, never a direct write to the default branch. The existing `proposePlanPr` in `packages/server/src/github.ts` (used by opt-in write-back, D14) is the pattern to reuse.
- **The local CLI stays honest.** `sync-agents` writes files on disk; `doctor` then reports them as uncommitted (G3) until they're committed.
- **Checks G1 to G7** in CHECKLIST.md flag files that aren't committed, are gitignored, have local edits, or differ from the default branch or from Plumbline's hosted copy.
- **Open question for Tim:** D18 makes the hosted plan the source of truth over the repo's BUILD.md. "Git-controlled" points the other way: the repo copy wins and the hosted copy follows it. That would change D14 and D18. Proposed here, not applied.

## Where each group of checks goes

| Checks | Where | Notes |
|---|---|---|
| F, G1–G2, A (deterministic), S, B, C3, C4 | New `packages/core/src/agentlint.ts`, exported from `packages/core/src/index.ts` | Same shape as `lint.ts`: pure function, returns `Finding[]` (`level`, `code`, `message`). Input: a map of path → file text, plus the file tree. Works the same from disk (CLI) or GitHub (server). Add a `block` level next to `warn` / `info`. |
| Same checks, CLI | `plumbline-mcp doctor` in `packages/mcp/src/cli.ts` (around line 132) | Doctor already checks CLAUDE.md/AGENTS.md and sync. Call `agentLint` and print each finding as `ok` / `FIX`. Exit non-zero on `block` so it can run in CI. |
| Build type detection | `agentlint.ts` | Detect from the file tree and manifests (rules in build-types.md), then add that type's T-checks. |
| P1–P8, G4–G7 (git and CI truth checks) | `packages/server/src/github.ts` (`GithubApi`) + a new server module | Needs two new API calls: commits for a path (`GET /repos/{o}/{r}/commits?path=`) and check runs for a commit. The snapshot (`getRepoSnapshot`, `RepoSnapshot` in `packages/core/src/generate.ts`) already has the tree, manifest files (first 4,000 characters each) and the last 40 commit titles; extend it to read the agent files in full. |
| Run on every push / PR | `packages/server/src/webhook.ts` (`handleGithubWebhook`) | Run `agentLint` when a push or PR touches any agent file or `src/`. Post findings in the existing single PR comment (D4: advisory, never blocking; D10: only high-confidence model findings). |
| Show results | `packages/server/src/hub.ts` (where `lintPlan` feeds `health`, lines ~304 and ~337), dashboard `apps/web/app/dashboard/[id]/page.tsx`, digest `packages/server/src/digest.ts` | Add an "Agent files" health block next to plan health; digest lists new `block` findings. |
| Model checks (A11, A15, C1 rules, C2, C5, P9) | `packages/server/src/review.ts` (already calls the model with `lintPlan` gaps) | Add the agent files to that prompt; keep D10's rule of commenting only when confident. |
| Templates | `packages/core/src/` as string constants, used by `init` and the "AI-written plan" flow (`generate.ts`, `project.ts`) | `generatePlan` can fill SPEC / BUILD_STEPS / AGENTS.md from a description or repo snapshot, then run `agentLint` and retry once, like it does with `validateGenerated` today. |
| MCP | `packages/mcp/src/server.ts` `get_plan` | Append agent-file findings to the plan health text so an agent sees "not ready" before it starts. |

## BUILD.md vs SPEC / BUILD_STEPS / PROGRESS

Plumbline's own BUILD.md already holds Goal, Milestones (with "done when"), Decisions, Out of scope, Open questions and an Agent log. That covers much of SPEC + BUILD_STEPS + PROGRESS in one file. The checklist accepts either (F5, F6). Default I'd suggest: keep BUILD.md as Plumbline's plan and treat the three-file set as the template for repos that don't use Plumbline's format, mapping Milestones → steps and Agent log → progress. Tim may prefer one format everywhere.

## Plumbline's own files would fail a few checks today

Its AGENTS.md is a full generated copy of CLAUDE.md (fine for now, but not the import pattern), has no single-test command (A2), no "done means" section (A4) and no "never" section (A5). Running the new checks on Plumbline itself is a good first test.
