# Revision round 2 brief (onplan requirements catalog)
You are one of four parallel revisers. Inputs:
- build/review/round2_review.md (78 numbered findings from a fresh-eyes reviewer; read the ones assigned to you in full)
- build/apptests/plane.yaml, formbricks.yaml, chatwoot.yaml (saturation test: remaining gaps) and build/blindfill/fill_A.json + fill_B.json "unclear" entries (vague slots)
- build/out/merged.json (current catalog after round 1) and build/out/catalog_index.txt (grep before adding)
- build/core.yaml (node/link types; policies ask, draft, default_accept, derive), build/FORMAT.md (fragment format), research/ (citations)
Condition language: always, =, !=, has, in [...], <, <=, >, >=, exists, filled(x), not, and, or, parentheses. Unset or not-needed slots never match a comparison. Paths on another per-item node type now mean "any node of that type" (engine change this round); paths on singleton types (product, area_*) read that node.
The engine owner (not you) is fixing findings 1, 2, 4, 5, 6 (incl. a structured formula for area_privacy_legal.laws_that_apply), 7, 10, 11, 22, 27, 50, 51, 52, 56, 58, 59, 61, 64, 78. Don't edit those.
Write only two files: build/fragments/r2_<id>.yaml (new items; rule ids R2-<ID>-###; slot ids on node types per your assignment) and build/fixes_r2_<id>.yaml (ops set/drop with a reason that names the finding number or test). Before writing a fix, check no other round-2 file of yours already sets the same field. Validate YAML parses and every id you reference exists. Do NOT call any mcp__hearthbot__ tools. No web posting or sign-ins; you may WebFetch to verify a citation. Write early and append as you go, so work survives an interruption.
Final message: what you fixed by finding number, counts, and anything left open with the reason.
