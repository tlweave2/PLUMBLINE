# Recommended answers brief (onplan requirements catalog)

The owner wants every question the catalog asks a user to come with the best answer already picked, so the user only changes what they disagree with. For a simple to-do app with sign-in, nearly every pick must be acceptable as is.

Input: build/rec/input_<GROUP>.json (the slots you own: id, question, guidance, value_type, enum_values, applies_when, derive_rules). Context: build/out/catalog_index.txt (one line per catalog item) and build/out/merged.json if you need more detail. Condition language: always, =, !=, has, in [...], <, <=, >, >=, exists, filled(x), not, and, or, parentheses (parenthesize mixed and/or). Unset values never match a comparison. Paths: <node_type>.<key>; on a per-item node type it means "this node" when the slot is on that type, otherwise "any node of that type"; product.* and area_*.* read the single node. `feature.kind` is the feature kind.

Write ONE file: build/fixes_r4_rec_<GROUP>.yaml, in this exact shape:

```yaml
round: r4
group: rec_<GROUP>
fixes:
- op: set
  target: slot
  id: product.org_size
  path: recommended
  value:
  - when: product.audience has 'business'     # optional; first match wins
    value: small
    reason: Business tools are usually run by a small team at first.
  - value: individual_or_micro                 # last entry has no `when`: the fallback
    reason: Most new apps start with one person or a tiny team.
  reason: 'Round 4: recommended answer (owner asked for pre-picked answers).'
```

Rules for each entry:
- Every slot in your input gets a `recommended` list whose LAST entry has no `when`.
- `value` must be valid for the slot: one of enum_values for enum; a list of enum_values for enum_list; true/false for bool; a number; a duration like `30d`/`15m`; a short sentence for text; an object for json.
- When the right answer is a fact only the user knows (product name, domain, legal name, postal address, budget, brand style), use `draft:` instead of `value:` with a short instruction for the AI to draft a pre-filled value, e.g. `draft: a short, plain product name drawn from the idea` or `draft: the legal name from the sign-up account; for an individual, their full name` or `draft: a free subdomain on the chosen host (e.g. <name>.<host>.app)`. Still give a reason.
- Pick the best default for a typical small new app: the safe, private, secure, cheapest and simplest option that still works. Prefer "no" for risky or costly extras (tracking, precise location, automated significant decisions, safety-critical) unless the conditions show the app needs them. Never pick an answer that claims legal compliance or gives legal advice; for legal facts pick the conservative answer (e.g. `unsure` where that value exists and it switches on the protective rules) or the one that matches the plain facts in the plan.
- Use `when` only for common, checkable facts (audience, regions, platforms, feature kinds, has_accounts, handles_health_data, etc.) that change the best answer. Keep to 1 to 3 entries per slot.
- `reason`: one plain sentence, 15 words at most, no jargon, says why this is the usual best choice.
- For a to-do app with email sign-in (consumer, web, regions eu+us, free, no ads, no tracking), check your pick is acceptable as is.
- Do not change any other field. Do not touch slots outside your input.

Validate on a copy before finishing: `rm -rf /tmp/r4<GROUP> && cp -r build /tmp/r4<GROUP> && python3 -I /tmp/r4<GROUP>/tools/merge.py /tmp/r4<GROUP>`; your file must cause no problems in /tmp/r4<GROUP>/out/problems.txt (the merge validates `recommended` values and conditions). Write early and append as you go. Do NOT call any mcp__hearthbot__ tools. No web posting or sign-ins.

Final message: count of slots covered (must equal your input), how many use `draft`, and any slot where you were unsure of the best pick and why.
