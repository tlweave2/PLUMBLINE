# Revision round 1 brief (onplan requirements catalog)

You are one of six parallel revisers. Tim (owner) wants the requirements database COMPLETE, then revised in rounds until a round finds nothing significant. Round 1 applies what the 11 app tests, bug-history checks and the rebuild test found.

Read first:
- /mnt/project-files/onplan-requirements/build/FORMAT.md (fragment format; still valid)
- /mnt/project-files/onplan-requirements/build/core.yaml (UPDATED: new node types data_source, config_setting, client_app, service_component, area_distribution; new link types enforces, derived_from, returns, scoped_by, gated_by, configured_by, listens_to, delivered_to, compensates, runs_on, connects_to; new default_policy `draft`)
- /mnt/project-files/onplan-requirements/build/out/round1_inputs.md (426 misfits from 11 apps, 80 uncovered real advisories, rebuild-test gaps). Grep it for your domain.
- /mnt/project-files/onplan-requirements/build/out/catalog_index.txt (current catalog, one line per item; grep before adding anything) and out/merged.json for full detail.
- Research files in /mnt/project-files/onplan-requirements/research/ for citations. The app test files in build/apptests/*.yaml hold evidence URLs.

Condition semantics changed: an unset or not-needed slot now NEVER matches a comparison, including `!=`. Write `not filled(x)` when you mean unset. Comparisons `<`, `>`, `in [...]`, `not`, `filled(x)` are supported.

Default policy meanings (new): ask = a real user decision (a trade-off, money, legal posture, or a fact only the user knows such as a name, price, domain). draft = the AI drafts the value from the idea and existing plan; the user reviews it in bulk; NOT a question. default_accept = standard answer pre-filled. derive = computed from other slots or links. Target: a simple to-do app with sign-in should ask the user at most about 30-40 questions in total across the whole plan.

Write two files (only these):
1. /mnt/project-files/onplan-requirements/build/fragments/r1_<group>.yaml : NEW items (sources, feature_kinds, slots, companion_rules, crosslink_rules) in FORMAT.md format. Slot ids must start with a node type you own. Rule ids must be new (prefix R1-<GROUP>-###). New sources may include real advisories as kind `advisory` (CVE/GHSA id, URL from the app test files) and cite them as evidence, but prefer a standard (ASVS 5.0, cheat sheets, RFCs, laws) when one exists; otherwise basis: practice with a note naming the evidence.
2. /mnt/project-files/onplan-requirements/build/fixes_r1_<group>.yaml : changes to EXISTING items in your domain, format:
   round: r1
   fixes:
     - {op: set, target: slot|rule|xl|kind, id: <id>, path: <dotted field e.g. default_policy, applies_when, when.condition, requires>, value: <new>, reason: "<why, cite the test>"}
     - {op: drop, target: ..., id: ..., reason: ...}
   Required in your fixes:
   a) Reclassify EVERY slot with default_policy: ask in your node types into ask or draft (or default_accept with a default_value, or derive). Keep ask only for genuine user decisions. One fix entry per changed slot.
   b) Slots that duplicate a link type (e.g. data_field.shown_on_screens vs `shows`, data_field.written_by_actions vs `writes`, data_field.references vs `references`, notification.links_to vs `links_to`, ref slots naming roles where `allowed_for` exists) become default_policy derive with guidance "derived from <link> links".
   c) Fix the rule bugs assigned to you below.
Validate both files parse (python3 -I -c "import yaml,sys;[yaml.safe_load(open(f)) for f in sys.argv[1:]]" files) and that every id you reference exists in merged.json or your own file. Do NOT call any mcp__hearthbot__ tools. No web posting/sign-ins. Final message: counts (new slots/kinds/rules/xl, fixes by kind incl. ask->draft count), which round1_inputs items you addressed vs. rejected (and why), anything unsourced.
