# Proposed plan updates for onplan's own plan (2026-12-21)

The 2026-12-21 task asked for five things that touch `DECISIONS.md`, `BUILD_STEPS.md` and `SPEC.md`: record Q6 to Q10 and the exit rule, restructure the build steps per Q10, add an Interfaces line to every step, and make `npm run plan -- --check .` pass. `.claude/settings.json` in this repo denies edits to those three files (and to `.claude/**`), so the changes are prepared here as complete replacement files and verified on a scratch copy of the repo. They are not applied to the repo files.

## Files

- `spec-proposed.md` → copy over `SPEC.md`
- `build-steps-proposed.md` → copy over `BUILD_STEPS.md`
- `decisions-proposed.md` → copy over `DECISIONS.md`

To apply (a person with edit rights):

```bash
cp docs/plan-updates/spec-proposed.md SPEC.md
cp docs/plan-updates/build-steps-proposed.md BUILD_STEPS.md
cp docs/plan-updates/decisions-proposed.md DECISIONS.md
npm run plan -- --check .
```

## What changed

- **DECISIONS.md:** Q6 to Q10 marked answered 2026-12-21 with Tim's answers. New entries DEC-75 (revise returns section patches), DEC-76 (exit rule: stop on no guesses a user or a test would notice, or maxRounds, listing what's left), DEC-77 (Sonnet 5.5 writes plans, Haiku 5.5 and DeepSeek outline), DEC-78 (Q10 step restructure), DEC-79 (`--check` GitHub Action and its output), DEC-80 (onplan's own plan brought up to the rules).
- **BUILD_STEPS.md (Q10):** steps 14 to 22 dropped (noted, text stays in git history); steps 9 and 10 replaced by the `--check` GitHub Action and its `--check` output for CI; steps 2 to 4, 23 to 25 and 27 moved to a "Later" section as `### Step N:` headings that are not built now; active steps are 1, 5 to 13, 26 and Final. Every active step has an Interfaces line. Step 13's "either way" is reworded.
- **SPEC.md:** "Later and dropped (Q10)" section lists R1 to R3, R12, R13, R15 and R16 to R25 as plain bullets; active Requirements are R4 to R11 and R14, with R8 rewritten for the `--check` GitHub Action. Adds Exact strings and Data shapes sections (for `DriftFinding`, `AgentFinding`, `GitRunner`, `RaceResult` and others), a Dependencies section naming every package.json dependency at its manifest version (`pg` 8.13.0, `@electric-sql/pglite` 0.3.0, `@anthropic-ai/sdk` 1.23.0, `@modelcontextprotocol/sdk` 1.32.0, `next` 16.5.0, `react` 19.0.0, `react-dom` 19.0.0, `typescript` 5.6.0, `zod` 3.25.0), and rewords "(Slack or email)".

## Verification

The repo's tracked files were copied to a scratch folder, the three proposed files replaced the originals there, and `node packages/planner/dist/src/cli.js --check <scratch copy>` printed:

```
The plan and the code agree.
```

and exited 0 (no plan, library or blocked findings).

## Why the loop was not run on the repo files

A `--replan` loop on the real repo would write its revised plan to the run folder; copying the result back with `--write` would do the denied edit a different way, so it was not done. The proposed files are the output of applying Q10 and the plan rules, and `--check` passes on them. Run `npm run plan -- --replan . --dir plans/onplan-replan` after applying them if you want the tool's own choices round to re-check them with real models.
