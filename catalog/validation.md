# onplan requirements catalog: validation report

Catalog version 1.1.0-draft, Dec 23 2026. Files in this folder: `catalog.md` (readable), `catalog.yaml` (machine), `db/schema.sql`, `db/seed.sql`, `db/checks.sql`, `db/checks_more.sql`, `FORMAT.md` (how to add or change items), `build/` (sources, fragments, fix files, tools, all test inputs and outputs), `research/` (source notes with section ids).

## What is in it

| | count |
|---|---|
| Node types | 36 |
| Link types | 40 |
| Feature kinds | 206 |
| Slots | 2,853 (228 are questions, each with a pre-picked answer) |
| Companion rules ("if X then you also need Y", with chains) | 589 |
| Cross-link rules (program checks over the plan graph) | 259, of which 235 run as SQL views |
| Authoring rules | 28 |
| Sources | 492 |

Every slot and rule has `basis: source` with citations (source id + section) or `basis: practice`.

Layout choice: a typed graph with a containment tree, the pattern requirement traceability tools (DOORS, Jama, Polarion) use, because it lets a program check links from requirement to design to build to test, which a plain outline can't.

## Public sources used and what each added

- OWASP ASVS 5.0 (JSON release), MASVS, Top 10 2025, API Top 10, cheat sheets: most security slots and rules, cited by requirement id.
- OpenCRE: cross-check that security topics map to ASVS/NIST/CWE; filled gaps in session, logging and file upload.
- NIST SP 800-53 (OSCAL JSON), 800-63B-4, SSDF 800-218, CWE Top 25: identity, assurance and secure-build slots.
- WCAG 2.2 (W3C JSON), EN 301 549, EAA: accessibility slots and the EU accessibility law trigger.
- W3C DPV, schema.org: privacy data categories and data field types.
- Laws by feature (conditional, never legal advice): GDPR, UK GDPR, CCPA/CPRA and US state laws, COPPA, HIPAA, 42 CFR Part 2, ONC information blocking, GLBA, CFPB 1033, PSD2, FERPA, PPRA, student privacy laws, UK Children's Code, AVMSD, DSA, EU AI Act, PIPEDA, LGPD, Australia Privacy Act, India DPDP, CAN-SPAM and Gmail/Yahoo sender rules, TCPA, PCI DSS, US gift card rule.
- Operations: 12-factor, AWS and Google Well-Architected, Google SRE production readiness, SOC 2 criteria.
- Platforms and UX: Apple HIG and App Review, Google Play policy, Material, Nielsen heuristics.
- AI features and coding agents: OWASP LLM Top 10 and Agentic Top 10, NIST AI RMF and AI 600-1, Google SAIF, MITRE ATLAS, Anthropic/OpenAI/Google usage policies.
- Requirement sets checked for missing topics: PURE, PROMISE, Withall's requirement patterns, public launch checklists (Mercari and others).
- Real bug history: GitHub security advisories and CVEs for each test app (evidence only, never the sole basis when a standard exists).

## Tests and results

### 1. Real open-source apps (22 apps)
Each test: build the plan for the real app from the catalog, compare with the real code and docs, list misfits (missing slot, wrong rule, rule that fires wrongly), then check its real security advisories.

- Round 0, 11 apps (Discourse, Ghost, Cal.com, Mastodon, Immich, Medusa, Zulip, GitHub CLI, Svix, Metabase, Open WebUI): 426 misfits; 153 real bugs, 73 covered (about 48%). Fixed in round 1.
- App-type spread inside those 11: mobile (Immich), API-only (Svix), internal admin (Metabase), e-commerce (Medusa), realtime chat (Zulip), CLI (GitHub CLI), AI app (Open WebUI).
- Saturation round, 3 apps (Plane, Formbricks, Chatwoot): security and ops near saturated (30 of 33 real bugs covered); each app still added 1 to 5 feature kinds. Fixed in round 2.
- New domains, 8 apps (Lichess games, Home Assistant smart home, Firefly III finance, OpenEMR health, Moodle schools, PeerTube video, Airbyte data pipelines, Vaultwarden encryption): about 65 kinds proposed, folded into 66 kinds in round 3. Bug coverage before the fix: Firefly 9 of 9 at least partly; OpenEMR 9 partly, 1 not; Lichess 7 of 9; PeerTube 3 full, 7 partial; Home Assistant 5 of 10; Moodle 1 full, 6 partial, 3 not; Airbyte 2 full, 6 partial, 2 not; Vaultwarden 1 full, 8 partial, 6 not.

### 2. Rebuild test
A planner with only the catalog planned 11 one-line app ideas. Found 8 rule bugs (for example, unset values making `!=` true, age gate on every app, password reset forcing email). All fixed in round 1.

### 3. Blind fill
Two separate runs filled the same 95 ask/draft slots for a habit tracker without seeing each other. Both filled all 95; they disagreed the same way on retention period, data entity kind, reminder purpose, age rating vs minimum age. Those slots were reworded or split in round 2. Limit: both runs used the same model.

### 4. Question count (to-do app with sign-in)
| | questions to the user |
|---|---|
| Round 0 | about 420 |
| Round 1 | about 19 |
| Round 2 | 25 |
| Round 3 | 31 (23 asks + 8 rule questions), plus 22 build items the planner adds itself |
| Final (pre-picked answers) | 0 questions without an answer: 23 pre-picked answers and 7 pre-picked additions to look over |

Every one of the catalog's 228 questions now carries a recommended answer with a one-line reason (`recommended` on the slot: first matching `when` wins, the last entry is the fallback). 27 of them are drafted from the idea or the account instead of fixed, such as the product name, domain, legal name and mailing address. A missing companion item is pre-picked as "add it". For the to-do app the user can accept everything as is; the picks include email and password sign-in, free with no ads, no outside tracking, one small EU server, data kept in the EU, about 100 people online at most, and a PO box for the published address. Of about 2,200 applicable slots, the rest are drafted, defaulted (996), derived (48), inherited from app-wide answers (150) or set by conditional defaults (11).

### 5. Database test (Postgres 16)
`schema.sql`, `seed.sql`, `checks.sql`, `checks_more.sql` load cleanly in under 2 seconds.
- Good to-do plan: 0 violations from the 34 core checks; 42 findings from the extra 201 checks, all real gaps in the sample plan (it does not fill every optional item).
- Broken to-do plan with planted defects: every planted defect caught (XL-040, 046, 048, 060, 087, 088, 100, 101, 113, 133, 137 twice, 172), plus the missing password reset (CR-G1-AUTH-001) and a "not needed" on a lawful basis for personal data.
- The database itself refuses: a reversed link, a link between the wrong node types, an enum value not in the catalog, text in a yes/no slot, a duplicate link, a slot on the wrong node type.

## Revision rounds
- Round 1 (6 parallel revisers): applied 426 app misfits, 80 uncovered advisories, rebuild-test gaps; added 5 node types, 11 link types, the `draft` policy; question count 420 to about 19.
- Round 2 (fresh-eyes review, 78 findings, 19 high; 4 revisers + engine): rules tied to the node that triggered them, derived law list, conditional defaults, database checks on values and links, saturation apps.
- Round 3 (fresh-eyes review of round 2, 16 new findings; 3 revisers + engine): 66 new kinds from 8 new domains, HIPAA and CCPA derivation fixed, 15 law values added to the derived law list, 35 duplicate rules removed, inheritance and conditional "not needed" enforced, format guide rewritten.
- Round 4 (owner's request): a recommended answer with a reason on all 228 questions, so a simple app needs no typed answers.
- Of round 2's high findings, 8 fully fixed, 10 partly, 1 open after round 3. Review stopped after round 3 at Tim's request; there was no round 4 review.

## Known gaps
1. 24 cross-link rules have no SQL view (they need AI judgement, outside data, or were not defined precisely enough).
2. "Not needed only when..." is enforced by the engine, not by the database trigger.
3. Many derive slots still have no formula and fall back to a draft.
4. Round 3 citations were not re-fetched: FERPA, PPRA, SOPIPA, ICO Children's Code, AVMSD, AI Act Annex III, some CFR sections; CFPB 1033 status is in flux.
5. `contains_personal_data` can't yet derive from its own fields (needs conditions scoped to children).
6. 77 proposals (new kinds and slots) are recorded without an accepted/rejected status.
7. About 400 check hints are boilerplate.
8. Secondary legal sources (DSA, CalOPPA, California auto-renewal, SOC 2) were summarized, not checked line by line.
9. `duty_holder` and `build_owner` were set by rule of thumb and need a human pass.
10. Bug coverage in the newest domains is mostly partial (see test 1); expect more misfits on real plans in those domains.

## How it was built
Fragments by parallel authors in `build/fragments/`, later changes in `build/fixes*.yaml`, merged and validated by `build/tools/merge.py` (0 problems), then `gen.py` writes catalog.md, catalog.yaml and SQL. `tools/check_plan.py` runs the engine and database tests on the sample plans in `tools/sample_plans.py`.
