# Proposed plan updates for onplan's own plan (2026-12-21)

The task asked for changes that touch `DECISIONS.md`, `BUILD_STEPS.md` and `SPEC.md`. `.claude/settings.json` in this repo denies edits to those three files (and to `.claude/**`), so the changes are prepared here as complete replacement files and verified on a scratch copy of the repo. They are not applied to the repo files.

## Product correction (Tim, 2026-12-21)

onplan is a **web product**. "CLI" meant that a coding CLI (Claude Code, Codex, Cursor) does the programming, while onplan plans the project and keeps the coding CLI on track. Q10 is reversed by DEC-81: build steps 1 to 27 are all active again (2 to 4 deploy, 9 and 10 hosted checks and findings, 14 to 22 the workflow as web pages, 23 to 25 mission control, 27 scoreboard), and the `--check` GitHub Action is an addition (step 28), not a replacement. The planning engine (`packages/planner`, `npm run plan`, `--check`) is the backend the website runs, plus the check that watches the coding CLI's pull requests.

Product flow planned for: sign up on onplan.dev, describe the idea, answer the questions, approve the plan; the plan goes to the repo; Claude Code builds from it and pulls the next step through the Claude connector; `--check` runs on every pull request and reports drift back to the site. Hosting is Coolify on Tim's Contabo VPS, with the Anthropic and DeepSeek keys set as environment variables there.

Q6 to Q9 and the exit rule stay as answered.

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

- **DECISIONS.md:** Q6 to Q9 answered 2026-12-21; Q10 marked answered then reversed by DEC-81. New entries: DEC-75 (revise returns section patches), DEC-76 (exit rule), DEC-77 (Sonnet 5.6 writes plans, Haiku 5.5 and DeepSeek outline), DEC-78 (former Q10 restructure, marked reversed), DEC-79 (`--check` GitHub Action, now an addition), DEC-80 (onplan's own plan brought up to the rules), DEC-81 (Q10 reversed; onplan is a web product; product flow, hosting and keys), DEC-82 (`--check` action posts its report to `POST /api/plan-check` and the site shows it).
- **BUILD_STEPS.md:** all original steps 1 to 27 restored to active (steps 9 and 10 are the hosted checks and the findings page again), plus new step 28 in phase 8 for the `--check` GitHub Action and drift report. Every step 1 to 28 and the Final check has an Interfaces line. Step 13's "either way" and step 16's "Decide screen" are reworded to pass the choice-phrase check.
- **SPEC.md:** web-product Purpose and product flow, original requirements R1 to R25 restored plus R26 for the `--check` Action and drift report, original Pages/API/Environments restored (Coolify on Tim's Contabo VPS, Anthropic and DeepSeek keys as environment variables there), D-O8 dated 2026-12-21 stating the product and reversing Q10/D-O7, Exact strings and Data shapes sections, Dependencies section naming every package.json dependency at its manifest version, and "(Slack or email)" reworded.

## Verification

The repo's tracked files were copied to a scratch folder, the three proposed files replaced the originals there, and `node packages/planner/dist/src/cli.js --check <scratch copy>` printed:

```
The plan and the code agree.
```

and exited 0 (no plan, library or blocked findings).

## Why the loop was not run on the repo files

A `--replan` loop on the real repo writes its revised plan to the run folder; copying the result back with `--write` would do the denied edit a different way, so it was not done. The proposed files are the output of applying the Q10 reversal, the product framing and the plan rules, and `--check` passes on them. Run `npm run plan -- --replan . --dir plans/onplan-replan` after applying them to re-check with real models.
