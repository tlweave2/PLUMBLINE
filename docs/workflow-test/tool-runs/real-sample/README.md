# Real-model sample run: Slug (2026-12-21)

Goal: run `npm run plan` and the intent stage on a small sample idea with real models, capped at $10 total.

## What actually happened

- **API keys:** the environment had no `ANTHROPIC_API_KEY` (the tool switched to manual mode for the Claude models) and the `DEEPSEEK_API_KEY` that was set was rejected by DeepSeek with `401 Authentication Fails ... api key ... is invalid`. No API call succeeded, so **$0.00** was spent (the run-log's budget line says `$0.00 of a $10 budget`).
- **Manual mode:** every model call was written to `manual/<call>.prompt.md` and answered as a fresh manual stand-in (the same method as the earlier proof runs in this folder). The person's choices were answered with the recommended option as a test stand-in; see `test-picks.md`.
- **Run directories:** `run/` is the first run. It finished, and it surfaced two resume bugs that are now fixed and covered by tests: a manual preview answer used to re-run the outline round, and a manual generalize answer was skipped because the phase was already `done`. `run-clean/` is the same sample replayed with the fixed engine and the saved calls and answers; it is the run to read.
- **What the clean run did:**
  - intent call: playback (3 flows, 3 assumptions) and 9 examples (E1-E9), confirmed in `intent/answers.md`, written to `plan/INTENT.md` and `plan/EXAMPLES.md`; traceability lint passed at draft (no `trace` items).
  - draft call: SPEC.md, BUILD_STEPS.md, AGENTS.md, DECISIONS.md, all 38 catalog questions answered. Round 0 had 2 lint items (both false hits about generated `dist/src/cli.js`), dismissed.
  - outline round 1 (two outliners): 2 guesses, both about unknown `--flags`; grouped into 1 person choice; person picked option 1 (DEC-11: unknown flags are bad usage); revise returned 4 section/find patches (`revise.v3.md`) and applied them.
  - outline round 2: 0 items; the new exit rule stopped the loop ("found no guesses a user or a test would notice") with nothing left open.
  - preview call: E1-E9 rendered with the pinned output shapes, confirmed ok.
  - generalize call: proposed one catalog question, `cli/cli_unknown_flags`, in `catalog-additions.json` (not merged).

## What still needs a real run

1. The same sample with real `ANTHROPIC_API_KEY` (Sonnet 5.5 writes, Haiku 5.5 outlines) and a valid `DEEPSEEK_API_KEY` (second outliner), to check the real API paths, the `claude-sonnet-5-5` / `claude-haiku-5-5` model ids, effort/beta parameters, and real token/cost numbers.
2. The intent stage's model calls (intent, preview) with real models; here they were manual answers.
3. A real cross-company outline disagreement on a plan that is less complete than this one.
