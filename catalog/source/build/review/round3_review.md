# onplan requirements catalog: round 3 fresh-eyes review

Catalog reviewed: 1.1.0-draft as of build/out/merged.json (Dec 23 05:04). It has 2,394 slots, 513 companion rules, 251 cross-link rules, 420 sources, 140 feature kinds and 353 aliases. problems.txt is empty.
The reviewer did not build the catalog. The only file written under /mnt/project-files is this one.

How this was checked
- Copied build/ to /tmp/r3b and re-ran merge.py. The output matched the shipped merged.json byte for byte.
- Built a pre-round-2 catalog (/tmp/r3pre) by leaving out every fixes_r2_* and r2_* file. It reproduces round 2's counts (2,115 / 751 / 271), so I could diff what round 2 changed.
- Regenerated the seed with gen.py, which matched db/seed.sql. Loaded schema.sql, seed.sql and checks.sql into my own PostgreSQL 16 (/tmp/r3pg, port 5444) and loaded the good sample plan. Then tried bad inserts.
- Wrote a harness (a function copy of check_plan.py's engine) and ran 9 plans of my own: US telehealth app, two-sided marketplace (global), offline field-service app, self-hosted server package, on-device CLI, static marketing site, global consumer UGC app with 13+ users and Brazil, a US-CA consumer app at three company sizes, and the to-do sample before and after round 2.
- Ran static checks by script:
  - mixed and/or without parentheses
  - region lists that miss `global`
  - SQL literals against enum values
  - dangling `type.key` tokens in text
  - default value types
  - `inherits_from` type and enum compatibility
  - negated conditions on derive slots that have no formula
  - dropped rules against target `not_needed` status
  - alias integrity
  - chain consistency

Counts: of round 2's 19 HIGH findings, 8 are fixed, 10 partly fixed and 1 open. Of its 36 MEDIUM findings, 12 are fixed, 16 partly fixed and 8 open. Of its 23 LOW findings, 10 are fixed, 9 partly fixed and 4 open.
New in round 3: 16 findings (high 4, medium 9, low 3). Most of the new problems come from parallel revisers whose changes interact, or from catalog features (inheritance, `defaults`, `not_needed_allowed_when`, `duty_holder`) that were added as data but that no tool reads.

---

## Part A. Status of round-2 findings

### HIGH
| # | Status | Note |
|---|---|---|
| 1 | partly | check_plan.py now ties rules to the trigger node and honours `link`, `direction` and `requires.condition`. It reports strong and weak results. Gaps: `or_via` is still ignored, so CR-TRACE-009 fails all 8 features of the good plan. 86 rules still require a per-item node with no kind, condition or link (CR-DATA-023 is met by any check). There is no merge lint and no decoy regression test. |
| 2 | partly | `implemented_in` now comes from out/xl_impl.json (34 rules). 217 rules are still unimplemented, 133 of them at error, including every new round-2 consistency rule (R2-B-XL-001..010, R2-A-001/002, R2-C-XL-*). There is no CI gate and no downgrade. XL-020 is marked as engine-implemented, but check_plan only lists open `ask` slots. |
| 3 | fixed | 40 XL duplicates were dropped with aliases, and CR-TRACE-001..006 were dropped. Minor: XL-OPS-007 was aliased to the unimplemented XL-022. XL-DATA-005 (subset, error) was folded into XL-046, which only checks overlap. XL-AI-004 went from error to warning via XL-126. There is no near-duplicate lint. |
| 4 | fixed | `endpoint_ok(p_lt, p_side, p_nt)`. Verified: the DB refuses a reversed `calls` link. |
| 5 | partly | Added: the frozen trigger, `introduced_in/deprecated_in/replaced_by`, catalog_alias (353 rows) and a catalog_migration table (empty). Still missing: slot, rule and XL primary keys are the bare id, so two versions can't coexist. The frozen flag can be flipped back to false and then edited. INSERTs and source or citation edits are not blocked. plan_slot_value has no catalog version. |
| 6 | partly | 11 derive slots now have `derive_rules` (laws_that_apply has a 25-value formula). 262 derive slots still have no formula, and 37 of them gate 180 conditions, including legal_role_scope, youngest_user_band, sells_or_shares_pi, iap_required and contains_personal_data. The new formula has its own errors (B1, B2, B7-B10). |
| 7 | partly | Every cross-type per-item reference now goes through `exists`, so ordering no longer matters in practice. Still missing: `filled()` still takes the first node, and there is no `exists ... where`, no `linked()`, no `parent`, no `count`. `has` is still both list membership and substring. |
| 8 | partly | Added: review_group on 2,284 slots (110 round-2 slots have none) and inherits_from on 98 (not implemented, see B3). No profiles. The good plan's bulk list fell from 1,463 to 1,298 values, mostly by relabelling slots as derive, which the engine can't compute. Applicable slots went up from 1,782 to 1,886. |
| 9 | partly | Trigger facts are now `ask`, or `derive` with an `ask` fallback. The consistency rules R2-B-XL-001..008 exist but are not implemented. New defaulted triggers bring the problem back: product.is_game and product.ships_hardware (both default false), and product.org_size, which gates CCPA, state laws and the EAA (B2, B12). |
| 10 | **open** | All 5 conditions in area_mobile_release are unchanged and there is no lint. Verified: an iOS app with no TX/UT/LA users still gets age_assurance_apis. |
| 11 | partly | The law formula includes `global`. 6 conditions still miss it: CR-UGC-013, area_privacy_legal.copyright_agent, CR-LEG-TCPA-004, us_state_law_thresholds, age_assurance_apis and CR-PAY-011. The US state list was not expanded, and there are no serves_us flags and no lint. The new canada/brazil/australia/india values derive nothing (B10). |
| 12 | fixed | PT10M, guidance "<= 10 minutes". |
| 13 | fixed | area_analytics.tool now defaults to none, cookie_consent_mechanism is derived, and R2-B-010 makes the vendor a processor. Remaining gap: the derivation only looks at analytics (B11). |
| 14 | partly | An owner was picked for each fact and the per-item slots inherit from it. But inheritance is not implemented and 47 pairings can't be copied (B3). Override slots now allow Not needed, which can be read as "no CSRF here". user_role.mfa_required and feature.mfa_enforcement both remain. |
| 15 | fixed | Password, throttling, session and remember-me policy moved to area_security. The 12 old slots were dropped with aliases and no text references dangle. |
| 16 | partly | Added 14 `feature.mkt_*` slots, the marketplace_seller role and R2-B-001/002/008. Still missing: reviews and ratings (FTC 16 CFR 465), DSA Art. 31 and a seller-facing transparency rule. |
| 17 | fixed | Added 16 offline_sync slots, entity sync_direction and conflict slots, R2-C-001..004 and an extended concurrency enum. The XL checks are unimplemented, and the 30-min/24-h session defaults still apply to multi-day offline work unless the user changes them. |
| 18 | fixed | Every kind now has slots or rules. 15 kinds have rules only. `custom` now requires nearest kinds and external effects. |
| 19 | fixed | TCPA, CAN-SPAM, parental consent and voice calls now carry US regions. The remaining unconditioned legal rules are defensible. |

### MEDIUM
| # | Status | Note |
|---|---|---|
| 20 | partly | Owners are set via inherits_from, but inheritance is unimplemented. Two run the wrong way: a singleton inherits from a per-item slot (area_admin.impersonation_controls from feature.impersonation_controls, area_i18n.money_storage from data_field.money_storage). There is no identical-question lint, though only one identical pair is left. |
| 21 | partly | data_entity.backup_expiry inherits from backup_retention (not implemented). R2-A-002 is not implemented. |
| 22 | partly | Now checked: enum, bool, number and list types; duplicate links (coalesce index); the new indexes. Verified as still accepted: a second product node, a second area_security, a feature with no kind, a duration of "banana", a ref to a non-existent node, and Not needed on a slot whose not_needed_allowed_when forbids it. |
| 23 | fixed | Durations are ISO. Regression: 7 new prose durations in r2_c (feature.appeals_window "6 months", inbox_retention, contact_form_retention and others). |
| 24 | partly | 13 slots have `defaults` selectors, but 7 are on derive or draft slots, which the engine ignores (B4). |
| 25 | fixed | CR-G1-AUTH-030 and XL-G1-011 use the same role set, and CR-DATA-032 is an alias of XL-066. |
| 26 | fixed | 301 same-node rules were dropped. There are regressions: B5 and B6, and reviser c added about 35 new same-node rules (B16). |
| 27 | **open** | The good sample still has 46 unmet firings: 8 rule questions and 22 build gaps. The sample was not updated (it has no password_change, session_management or security checks), and CR-TRACE-009 relies on or_via. |
| 28 | fixed | 9 rules are practice + must, 8 of them new in R2-C. The 37 practice/error XL rules have 29 severity_reason notes. |
| 29 | partly | Fixed: min_user_age is ask and analytics is none. Still wrong: product.has_accounts still defaults to true, so the static site and CLI get session timeouts, L2, terms acceptance and a breach plan. action.authentication defaults to session_cookie on every action, so the new cookie and CSRF conditions are true for CLI commands (B8, B14). |
| 30 | fixed | customer_mandated values were added. |
| 31 | fixed | |
| 32 | fixed | Two new items rest only on advisories with basis source: milestone.variant_sweep and R2-A-003. |
| 33 | fixed | The repoints are in. I spot-checked 10 and they are correct. |
| 34 | fixed | 19 citation additions; not each re-verified. |
| 35 | fixed | Official URLs, with secondary hosts kept in alt_urls. |
| 37 | partly | Game kinds and slots were added, but is_game defaults to false. |
| 38 | partly | device_firmware slots and PSTI/RED/CRA rules were added, but ships_hardware defaults to false (B12) and there is no device node type. |
| 39 | partly | Added job_kind data_pipeline_step and platform `headless`. But the SQL views v_xl_043, 061 and 170 still fire for headless plans. |
| 40 | fixed | |
| 41 | partly | voice_skill slots and screen.kind voice_prompt were added. Journeys still can't include background jobs. |
| 42 | partly | static_cdn, contact_form and content slots were added. has_accounts still defaults to true. |
| 43 | fixed | |
| 44 | partly | Questions with more than one "?" fell from 37 to 1. 78 bool questions still contain " and ". |
| 45 | partly | Only 8 slots have enum_labels. |
| 46 | partly | 21 questions were glossed. |
| 47 | partly | Most values were added. Still missing: data_field.type address and binary, and service_component still has no kind. |
| 50 | partly | A plan_slot_value_history trigger exists. There is still no catalog_version, source or confirmed_by_user per value. |
| 51 | **open** | XL-029 (conditional areas present) is not implemented. |
| 52 | **open** | FORMAT.md does not describe draft, derive_rules, defaults, inherits_from, not_needed_allowed_when, review_group, duty_holder, or the 36 node types and 40 link types. |
| 53 | **open** | 73 proposals, none with a status. |
| 54 | **open** | No decision or requirement nodes. |
| 55 | **open** | R2-B-009 (any-of) was added without dropping CR-PAY-014, CR-SUB-016 and CR-SHIP-003, so 4 rules now target area_billing.iap_required. The other families are unchanged. |
| 56 | **open** | No macros. |
| 57 | **open** | |
| 58 | partly | Conflicting sets within one round are now caught. There is still no fix_history, and the fixes have not been folded back into fragments. |

### LOW
- Fixed: 36, 49, 59, 60, 63, 66, 72, 75, 77, 78.
- Partly fixed:
  - 48: 400 boilerplate check_hints remain.
  - 61: 126 of 251 rules have uses_slots.
  - 65: Sentry, platform_edge and database_backed are still defaults.
  - 67: see B13.
  - 68: personal_data_classes was added only for free-text and JSON fields.
  - 69
  - 71: use_terms and verified_depth are in merged.json but not in the DB source table.
  - 74
  - 76
- Open: 62, 64 (chain_from is still unused), 70, 73.

---

## Part B. New findings

### B1. HIGH: HIPAA is never derived, even when the user says they are a covered entity
Ids: area_privacy_legal.laws_that_apply derive rule `hipaa`, product.hipaa_role, area_privacy_legal.hipaa_role. Downstream: CR-LEG-HIPAA-002..005 and 10 area_privacy_legal.hipaa_* slots.
What's wrong:
- The formula reads `product.hipaa_role in ['covered_entity','business_associate']`.
- product.hipaa_role is now `derive` with `inherits_from: area_privacy_legal.hipaa_role`, and the engine has no inheritance (B3). The user answers the area slot, which is the `ask` one, so product.hipaa_role stays unset.
- Verified: in a US telehealth plan with `handles_health_data = true` and area_privacy_legal.hipaa_role = covered_entity, laws_that_apply came out as [ca_auto_renewal, caloppa, us_breach_notification].
  - All HIPAA rules and slots stay off. Only CR-LEG-HIPAA-001 (the role question) fires.
  - `unsure` is also not handled.
Fix:
- Point the rule at area_privacy_legal.hipaa_role and drop product.hipaa_role.
- Treat `unsure` as a trigger for a legal-review question.
- Add a regression plan that must derive hipaa.

### B2. HIGH: CCPA, US state laws and the EAA are off by default; the user's "we sell data" answer is ignored
Ids: laws_that_apply rules ccpa_cpra, us_state_privacy and eaa; product.org_size (default_accept `individual_or_micro`); product.sells_or_shares_personal_data (ask); area_privacy_legal.sells_or_shares_pi (derive, no formula); CR-LEG-CCPA-003.
What's wrong:
- ccpa_cpra and us_state_privacy need `org_size in [medium, large]`, and eaa needs `not org_size = individual_or_micro`.
- org_size is confirmed in bulk with a default of micro. So by default no CA, other US state or EAA duties are derived. That is exactly the finding-9 failure, now built into the formula.
- CCPA's other two prongs are ignored: 100k+ CA consumers, and 50% of revenue from selling or sharing personal data.
- product.sells_or_shares_personal_data, which the user is asked, is used nowhere in the formula.
- area_privacy_legal.sells_or_shares_pi applies only once ccpa or a state law is already derived, so it is circular, and it has no formula. So CR-LEG-CCPA-003 (opt-out of sale/share) never fires in the engine, even for a medium company that answered "yes, we sell".
- Verified with a US-CA consumer app that answered sells = true:
  - micro or small company: laws = [caloppa, us_breach_notification]
  - medium company: ccpa_cpra is derived, but CCPA-003 still does not fire.
- `derive_fallback: ask` only triggers when no law at all matched. An unset trigger therefore silently means "does not apply", which contradicts the stated reason for the fallback.
Fix:
- Change the rule to `ccpa_cpra when us_ca/global and (org_size in [medium, large] or product.sells_or_shares_personal_data = true or <new ask: 100k+ CA consumers>)`.
- Make org_size `ask`.
- Derive sells_or_shares_pi from product.sells_or_shares_personal_data.
- Ask when any trigger fact a matching law reads is unset.

### B3. HIGH: Inheritance (`inherits_from`) is not implemented, and half the pairings can't be copied
Ids: 98 slots with inherits_from (75 from r2_d, 23 from r2_a), AR-R2D-02, check_plan.py and the DB (neither reads the field).
What's wrong:
- AR-R2D-02 says the per-item slot copies the source value. check_plan.py never does, so every inheriting slot is unset.
- 47 of the 98 pairs have a different value_type or enum, so a copy would produce an invalid value even once inheritance is implemented. For example:
  - action.exposure from action.authentication
  - milestone.status from check.last_result
  - screen.is_terminal (bool) from screen.exits (ref_list)
  - data_field.translatable (bool) from area_i18n.localized_content_scope (enum_list)
  - data_entity.tenant_scope from product.tenancy_model (different enums)
  - notification.security_event from notification.purpose_class
- Two run the wrong way: a singleton inherits from a per-item slot, which raises "which node?" (area_admin.impersonation_controls, area_i18n.money_storage).
- Verified effects:
  - screen.platforms lost its default and inherits from product.platforms, so it is never set. All 50 platform-gated screen slots (route, deep_link, loading_state, offline_state, the a11y slots) never apply. The offline app's list screen got 30 slots and none of those.
  - data_entity.tenant_scope is never set, so CR-DATA-023 (the multi-tenant isolation test) can't fire.
Fix:
- Split the field in two: `inherits_from` (literal copy) and `derived_from` (documentation only).
- Add a merge lint: inherits_from needs the same value_type and the source enum must be a subset.
- Implement the copy in check_plan before conditions are evaluated, and do the same in any DB view.
- Reverse the two singleton pairs.
- Add a test that a web screen gets screen.route.

### B4. MEDIUM: `defaults` selectors and kept `default_value`s on derive slots are dead
Ids:
- `defaults` on derive or draft slots: area_reliability.rpo, rto and redundancy_level; user_role.session_idle_timeout, session_absolute_timeout and inactivity_disable; client_app.signing.
- 106 slots that round 2 moved from default_accept to derive while keeping their default_value, e.g. area_security.security_txt (True) and data_entity.encryption_at_rest.
What's wrong:
- check_plan only applies `defaults` and default_value when the policy is default_accept.
- So readiness-tier recovery targets and 15-minute admin sessions are never set.
- On the good plan, CR-OPS-109 (RPO, must), CR-OPS-040/041 (security.txt) and others show as unmet even though the catalog holds values for them.
- r2_a added the selectors (finding 24) to slots that r1 or r2 had already made derive.
Fix:
- Define one precedence for every policy: user value > inherits_from > derive_rules > defaults > default_value. Implement it in the engine.
- Add a lint: `defaults` or default_value on a derive slot needs that path to exist.

### B5. MEDIUM: Mass-assignment allowlist became waivable through two revisers' changes
Ids: action.writable_fields, CR-DATA-024 (dropped by r2_a), and r2_d's not_needed_allowed true. Also action.realtime_auth (CR-DATA-092 dropped; the slot made optional).
What's wrong:
- r2_a dropped CR-DATA-024 (must, for create/update actions) because the slot "already asks it". At that point the slot was not_needed_allowed false.
- r2_d then set not_needed_allowed true so that deletes and commands could skip it.
- Together, a create or update action can now mark its client-writable field allowlist Not needed (ASVS V15.3.3 mass assignment).
- The merge conflict check doesn't catch this because the two fixes set different paths.
Fix:
- Set `not_needed_allowed_when: action.operation in ['delete','command',...]` on writable_fields.
- Do the same for realtime_auth.
- Add a merge check: when a rule is dropped "because the slot asks it", the slot's not_needed status must not be loosened later.

### B6. HIGH: `not_needed_allowed_when`, which replaced the dropped must/legal rules, is enforced nowhere
Ids: 23 slots, among them data_entity.lawful_basis, data_entity.retention_period, data_entity.user_correctable, feature.profile_default_visibility (EU), feature.stored_value_disclosures/expiry, notification.quiet_hours (marketing SMS), screen.untrusted_text_rendering, action.referenced_record_authz, integration.secret_storage and area_hosting.data_residency. Also the DB trigger trg_slot_value_type and check_plan.py.
What's wrong:
- The DB trigger reads only the boolean `not_needed_allowed`, which is true on all 23 slots.
- The engine ignores the field and no XL rule reads it.
- Verified: the DB accepted `not_needed` on data_entity.lawful_basis for the User entity (personal data, EU users), and v_xl_all reported nothing.
- The mechanism that replaced 301 companion rules therefore can't catch the one thing those rules were kept for: a required legal or security answer being waived.
Fix:
- Evaluate not_needed_allowed_when in the engine, and in the DB (store the AST and check it in a plan-level validation view).
- Add a regression test per slot.

### B7. MEDIUM: Self-hosted products are given the vendor's DSA, UK OSA, DMCA and GDPR duties
Ids: laws_that_apply rules gdpr, uk_gdpr, dsa, uk_osa and dmca_safe_harbor (`not area_privacy_legal.legal_role_scope = 'operators_operate_installs'`); area_privacy_legal.legal_role_scope (derive, no formula).
What's wrong:
- legal_role_scope is never set, so `not ... =` is true.
- Verified: a self_hosted_by_customer plan derived [dmca_safe_harbor, dsa, gdpr, uk_gdpr, uk_osa, us_breach_notification].
- Every legal companion rule instead keys on `product.deployment_model = 'self_hosted_by_customer'`, so the same fact has two keys that disagree.
Fix:
- Give legal_role_scope derive_rules from deployment_model (self_hosted_by_customer gives operators_operate_installs, hybrid gives both, otherwise vendor_operates_service), or use deployment_model in the formula.

### B8. MEDIUM: Laws are derived from region alone, so products that hold no personal data get privacy duties
Ids: laws_that_apply rules gdpr, uk_gdpr, caloppa and us_breach_notification; product.has_accounts (default true); action.authentication (default session_cookie).
What's wrong:
- On-device CLI, no accounts, global: gdpr, uk_gdpr and caloppa are derived. 9 legal rules fire, among them CR-LEG-GDPR-008 (cookie consent), GDPR-009 (EU representative) and CR-PRIV-001.
- Static brochure site: has_accounts true leads to us_breach_notification, CR-TERMS-001 (terms acceptance), CR-G1-ACCT-015 (account settings), L2 assurance and session timeouts.
Fix:
- Require the vendor to process personal data before deriving these laws (has_accounts, exists data_entity.contains_personal_data, forms, analytics and so on).
- Derive has_accounts from the sign_up and sign_in_* kinds, with an ask fallback (finding 29).

### B9. MEDIUM: youngest_user_band has no formula, so EU child-consent rules are missed
Ids: product.youngest_user_band (derive, no rules), used by the coppa and gdpr_child_consent rules and 6 conditions (e.g. R2-C-033).
What's wrong: The band can be computed directly from product.min_user_age, which is asked, but it is left to the model. Verified: an EU consumer app with min_user_age 13 got no gdpr_child_consent, though GDPR Art. 8 sets consent ages from 13 to 16.
Fix: Add derive_rules: under 13 gives children_under_13, 13-15 gives teens_13_15, 16-17 gives teens_16_17, otherwise adults_18_plus.

### B10. MEDIUM: New region values derive no law, and nothing warns
Ids: product.regions_served values canada, brazil, australia, india and other.
What's wrong:
- No laws_that_apply value exists for PIPEDA or Quebec Law 25, Brazil's LGPD, Australia's Privacy Act/APPs or India's DPDP Act 2023.
- Because other laws usually match, derive_fallback `ask` never fires.
- Verified: a plan with [eu, us_other, brazil] got nothing for Brazil.
Fix: Add those laws with conditions. Or add a `regions_not_covered` derive with a warning XL, plus a legal-review question.

### B11. MEDIUM: Cookie consent is derived only from analytics
Ids: area_privacy_legal.cookie_consent_mechanism derive_rules (consent_gating, embeddable_widget; fallback none_strictly_necessary_only), opt_out_link_us_state_laws.
What's wrong:
- None of these count: ad or marketing pixels, session replay, embedded third-party media, or the user's own "we share for ads" answer.
- An EU site with ad pixels gets "no banner" (ePrivacy Art. 5(3)).
- A CCPA site that shares data through pixels never gets the opt-out link value; no rule produces it.
Fix:
- Add rules keyed on product.sells_or_shares_personal_data (gives the opt-out link) and on area_analytics.session_replay.
- Add a structured third-party-scripts category slot that the derivation can read.

### B12. MEDIUM: New trigger facts default to false, so device and game rules switch off silently
Ids: product.ships_hardware (default_accept false), which gates R2-C-039..044 (UK PSTI, EU RED/CRA); product.is_game (default_accept false), which gates game age ratings and frame-rate rules.
What's wrong:
- A plan with a client_app of kind device_firmware but the default ships_hardware gets no PSTI or RED rules: R2-C-040..044 also require `ships_hardware = true`.
- This is the finding-9 pattern again.
Fix:
- Derive ships_hardware from `exists client_app.kind = 'device_firmware'` and is_game from game_console or the game kinds, each with an ask fallback.
- Or drop the ships_hardware conjunct from R2-C-040..044.

### B13. MEDIUM: duty_holder mislabels build work as operator-only duties
Ids: 98 slots and 70 rules marked `service_operator`. Only service_operator and both are used; software_publisher appears nowhere. The r2_b proposal says the engine should skip service_operator duties for self-hosted products.
What's wrong:
- Many of these items are capabilities the publisher must build so that operators can comply:
  - CR-DATA-001/002 (export and erasure paths), CR-DATA-008 (consent record)
  - CR-LEG-TCPA-002 (STOP handling), CR-LEG-SPAM-003 (unsubscribe)
  - CR-SUB-007 (online cancel), R1-G5-027 (order button label), CR-OPS-108 (takedown tools)
  - area_privacy_legal.hipaa_automatic_logoff, hipaa_encryption and hipaa_audit_review
  - sms_opt_out, and retention_configurable_by (a slot that exists for self-hosted products)
- Meta slots carry the label too (laws_that_apply, legal_role_scope).
- If the proposed engine behaviour ships, self-hosted software would ship without these features.
Fix:
- Separate `duty_holder` (who is liable) from `build_owner` (who builds the capability).
- Label capabilities software_publisher or both, and never skip build work.
- Take the label off meta slots.

### B14. LOW: Headless and CLI plans still trip web rules
Ids: v_xl_043, v_xl_061, v_xl_170 (no headless exemption); area_security.cookie_flags and csrf_protection (`exists action.authentication = 'session_cookie'`); action.authentication (default session_cookie on every action); CR-DATA-027 (`or not filled(action.http_method)`, but http_method has no formula).
What's wrong:
- CSRF fires on CLI commands and on the GET list action of the good plan.
- The finding-29 fix for cookie and CSRF conditions has no effect because every action defaults to session_cookie.
Fix:
- Set action.authentication through `defaults` by action.kind (cli_command: none_local, inbound_webhook: webhook_signature).
- Derive http_method from operation.
- Exempt headless plans in the three views.

### B15. LOW: Any-of rule added on top of the old copies; CR-SHIP-003 is mis-aimed
Ids: R2-B-009, CR-PAY-014, CR-SUB-016, CR-SHIP-003 (all target area_billing.iap_required, a derive slot with no formula).
What's wrong: The family now has 4 rules instead of 1. CR-SHIP-003 ties physical shipping to the IAP question, but physical goods are exempt from IAP (Apple 3.1.3(e)/3.1.5).
Fix: Drop the three old rules, and keep R2-B-009 with payments_one_time and subscriptions in its list.

### B16. LOW: Round-2 additions break round-2 rules, and no lint catches it
Ids: about 35 new same-node slot rules (R2-C-002, -003, -010, -014, -023, -026, -027, -029, -030, -034, -040..045, -050..057 and others), 8 new practice+must rules (R2-C-006..039), 2 items that rest only on advisories with basis source (milestone.variant_sweep, R2-A-003), 7 prose durations in r2_c, and 110 r2 slots with no review_group (AR-R2D-01). Also: R2-C-001 requires sync_conflict_resolution on "any data_entity", but the slot applies only to two-way entities, so a plan whose synced entities are all one-way can never satisfy it.
Fix: Add merge lints for each pattern (same-node slot rule, practice+must, advisory-only source basis, ISO duration, review_group present). Re-run reviser c's items through them.

---

## Suggested order
1. Make the engine read what the catalog now says: inheritance (B3), defaults and default_value precedence (B4), not_needed_allowed_when (B6), or_via (finding 1). Add a regression plan for each.
2. Fix the law formula: B1, B2, B7, B9, B10, then B8 and B11. Add the 9 test plans above as CI fixtures with expected law lists.
3. Fix finding 10's five parentheses and add the precedence lint (still open).
4. B5, B12, B13, then the lints in B16.
