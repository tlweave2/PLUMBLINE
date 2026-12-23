# onplan requirements catalog: round 2 fresh-eyes review

Catalog version reviewed: 1.1.0-draft (build/out/merged.json: 2,115 slots, 751 companion rules, 271 cross-link rules, 375 sources, 125 feature kinds).
Reviewer did not build the catalog. Nothing existing was edited.

How this was checked
- Loaded db/schema.sql, db/seed.sql and build/tools/checks.sql into a throwaway PostgreSQL 16. All three load cleanly. Then tried bad inserts against the triggers (finding 4, finding 22).
- Ran build/tools/check_plan.py on the sample to-do plan, and the condition evaluator (cond.py) on two hand-made plans: a 2-page static site and single nodes of each type (finding 8).
- Every ASVS 5.0 citation (820 items, 825 requirement ids) was checked against the official 5.0.0 release JSON from github.com/OWASP/ASVS. All ids exist. 45 were read against the requirement text.
- About 70 more citations were read by hand across GDPR, WCAG 2.2, Apple, Google Play, DSA, CCPA, COPPA, CAN-SPAM, TCPA, HIPAA, NIST 800-63B, OWASP API/LLM, NIST 800-53 and Stripe. NIST 800-63B-4 section numbers and timeouts were checked on pages.nist.gov.
- Overlaps were found by script (same slot key under several node types, repeated questions, rules sharing targets, cross-link names) and then read by hand.

Severity counts: high 19, medium 36, low 23 (78 findings). Findings are listed most important first within each group.

---

## A. Things the program cannot check, or checks wrongly

### 1. HIGH: Companion rules are satisfied by any node of the right type, anywhere
Ids: 84 rules whose `requires` is only a node_type (e.g. CR-G1-AUTH-002, CR-G1-AUTH-005, CR-G1-AUTH-011, CR-DATA-023, CR-DATA-008, CR-FK-001, CR-AI-001, CR-DATA-064), 45 rules with `requires.link/direction` (CR-TRACE-001..028, R1-G6-001..007), 7 with `requires.condition` (R1-G1-030, R1-G2-015), and 16 slot rules whose slot is on another per-item type (CR-DATA-034 -> action.concurrency, CR-G1-ONB-003 -> screen.empty_state, CR-DATA-096 -> data_entity.tenant_scope).
What's wrong: check_plan.py `exists(rq.node_type, rq.kind)` ignores `link`, `direction`, `condition` and `or_via`. `slot_filled()` passes if *any* node of that type has the key. So:
- "Password reset sends a reset email" (CR-G1-AUTH-002) is met by any notification at all, such as a marketing digest.
- "Multi-tenant entity needs an isolation test" (CR-DATA-023) is met by any check, such as a lint check.
- R1-G6-002 (MFA negative check) and CR-TRACE-014 (authz-matrix check) say `link: verifies` plus a condition, and are met by any check node.
The schema drops `or_via` entirely. r1_g6's own proposal already says this.
Fix: Add `requires.scope: self | linked(<link>,<direction>) | singleton | anywhere`, and make the qualifier mandatory. merge.py should refuse a per-item `requires.node_type` that has no kind, condition or link. The engine should evaluate `requires_ast` against the candidate node, not through `_target()`. Add a regression test where each of these rules fails on a decoy node.

### 2. HIGH: 239 of 271 cross-link rules have no implementation path
Ids: all XL / R1-*-XL rules except the 32 views in checks.sql (XL-001..003, 011, 028, 040, 042-044, 046, 048, 060, 061, 064, 082, 083, 085, 087, 088, 095, 100-102, 112, 113, 130, 132, 133, 135, 137, 170, 172).
What's wrong:
- `crosslink_rule.implemented_in` is NULL for all 271, including the 32 that are implemented. gen.py never sets it.
- XL-020 (applicable slots filled) and XL-027 (companions satisfied) are said to "run in the engine", but the engine only counts them (finding 1).
- `query_hint` is prose or pseudocode, e.g. R1-G6-120 `slot(c, check.statement) has 'compensat'`. So "a program checks completeness without AI" is true for about 12% of graph rules.
- Many unimplemented rules need slot values that are free text, e.g. XL-G1-007 "Acceptance criteria are EARS" and XL-G1-017 "Glossary terms used consistently". A program cannot decide these.
Fix:
- Set implemented_in in gen.py from a map of rule id to view.
- Add a CI gate: every `error` rule must be `sql:` or `engine:`. Otherwise it is downgraded to `warning` with `implemented_in: manual_review`.
- Re-label rules a program cannot decide (EARS, glossary, "stale milestones re-synced") as reviewer checks, in a separate list.

### 3. HIGH: About 45 cross-link rules are duplicates of each other
Ids (keep / drop): XL-040/XL-G1-001, XL-044/XL-G1-002, XL-111/XL-G1-005, XL-137/XL-G1-009, XL-110/XL-G1-004, XL-011/XL-DATA-004, XL-046+047/XL-DATA-005, XL-050/XL-DATA-006, XL-070/XL-DATA-007, XL-071/XL-DATA-008, XL-072/XL-DATA-009 and XL-DATA-003, XL-095/XL-DATA-010, XL-065/XL-DATA-011, XL-073/XL-DATA-012, XL-087/XL-DATA-013, XL-088/XL-DATA-014, XL-074/XL-DATA-015, XL-069/XL-DATA-016, XL-067/XL-DATA-017, XL-096/XL-DATA-018, XL-100/XL-NOT-001, XL-101/XL-NOT-002, XL-102/XL-NOT-003, XL-103/XL-NOT-004 and XL-NOT-007, XL-104/XL-NOT-005, XL-105/XL-NOT-006 and XL-G5-005, XL-113/XL-JOB-001, XL-115/XL-JOB-002, XL-121/XL-JOB-004, XL-122/XL-JOB-005, XL-112/XL-INT-001, XL-123/XL-INT-003, XL-124/XL-AI-002, XL-125/XL-AI-003, XL-126/XL-AI-004, XL-127/XL-AI-005, XL-094/XL-G5-001, XL-089/XL-G5-002, XL-179/XL-OPS-004, R1-G6-126/XL-R1-G1-002, R1-G6-111/XL-R1-G1-001, R1-G6-109/XL-R1-G4-002 and XL-OPS-007, R1-G6-125/XL-R1-G4-001.
Companion-rule duplicates of the same kind: CR-TRACE-001..006 restate XL-130, and CR-G1-AUTH-030 restates XL-G1-011.
What's wrong: The same violation gets reported 2-3 times under different ids. When one copy is fixed the others drift; finding 14 shows this has already happened.
Fix: Merge into one id per check. Keep the dropped ids as `alias_of` so old reports still resolve. Add a merge.py check that rejects two XL rules with the same `applies_to` and near-identical names.

### 4. HIGH: Link endpoint trigger ignores direction (SQL bug, verified)
Ids: db/schema.sql `endpoint_ok()`, `trg_link_types`; XL-005.
What's wrong: In `endpoint_ok(lt text, side text, nt text)`, the clause `e.side = side` compares the column with itself. In SQL-language functions a column name wins over a parameter of the same name. So the function only asks whether the node type appears on either side.
Verified in Postgres 16:
- `endpoint_ok('calls','from','action')` returns true.
- A reversed `action -calls-> screen` link was accepted.
check_plan.py's "type trigger refused" test uses data_entity -> screen, which fails for an unrelated reason, so the bug is hidden.
Fix: Rename the parameters (`p_lt, p_side, p_nt`) or use `$2`. Add tests that insert a reversed link for every link type and expect refusal.

### 5. HIGH: No way to version or migrate the catalog, or plans built on it
Ids: db/schema.sql tables slot, companion_rule, crosslink_rule, plan, plan_slot_value; gen.py seed; merge.py fixes overlay (`op: drop`).
What's wrong:
- slot, rule and source primary keys are the bare id, so v1.1 and v1.2 cannot sit in one database. Seed uses plain INSERT, so loading v1.2 fails on duplicate keys.
- `plan_slot_value.slot_id REFERENCES slot(id)` with no ON DELETE, so a slot dropped in v1.2 cannot be removed while any plan uses it.
- There are no `status / introduced_in / deprecated_in / replaced_by / renamed_from` fields on slots, rules, enum values or kinds. A rename looks like a drop plus an add, and plan values are orphaned.
- `catalog_version.frozen` is never enforced; nothing stops UPDATE on a frozen version.
- The fixes overlay `drop` deletes items with no tombstone.
- Enum values can be removed while plans still hold them; plan values are not validated (finding 22).
Fix:
- Add lifecycle fields to every catalog row, and enum values as rows with status. Make keys `(catalog_version, id)`, or keep a `slot_revision` table.
- Ship a generated `migrations/1.1_to_1.2.yaml` (rename map, value map, dropped-with-reason). Add `onplan plan upgrade` that rewrites values and reports what needs re-asking.
- Add a trigger that blocks changes to frozen versions.
- Record on each plan_slot_value the catalog version and slot revision it was answered under.

### 6. HIGH: "derive" slots have no formula, yet 203 conditions depend on them
Ids: 152 derive slots. area_privacy_legal.laws_that_apply alone gates 109 conditions. Others: data_entity.contains_personal_data (18), screen.has_form (14), user_role.authenticated (10), action.execution_side (10), area_email_delivery.sends_marketing_email (7), area_billing.iap_required, product.youngest_user_band, area_privacy_legal.sells_or_shares_pi.
What's wrong: A derive slot carries only prose guidance, e.g. laws_that_apply: "regions_served eu -> gdpr, dsa (if hosting user content)…". The AI does the derivation, so which legal rules switch on is not repeatable across models. That is the property onplan was built for, failing at its most legally sensitive point.
Fix: Add `derive: [{value: <v>, when: <condition>}]` (for enum_list, union of matching values) or `derive_expr:` in the condition language, evaluated by the engine. For example:
`{value: gdpr, when: "product.regions_served in ['eu','global']"}`.
Keep prose only where a derivation truly needs judgement, and then make the slot `draft`, not `derive`.

### 7. HIGH: Condition evaluator picks the "first" node for per-item paths outside `exists`
Ids: cond.py `_target()`. 52 references, e.g. CR-TRACE-011..028 and R1-G6-001..007 (`check.kind`, `check.security_scope` in requires conditions), R1-G1-030 (`user_role.kind`), R1-G1-031 (`screen.kind`), R1-G2-015/016 (`event_type.kind`).
What's wrong: When a condition names another per-item type without `exists`, `_target()` returns whichever node of that type comes first in the list. So the result depends on node order.
The language also lacks three things:
- (a) `exists` cannot combine predicates on the *same* node (`exists check where kind='security' and security_scope has 'x'`).
- (b) No link traversal or parent scope (`parent.data_entity.*`, "the entity this action writes"), which g2 and r1_g2 both proposed.
- (c) No counts.
`has` means list membership or substring depending on type, and `=` on a list also means membership.
Fix:
- Make a bare cross-type per-item path a parse error.
- Add `exists <type> where <expr>`, `linked(<link>[,in|out]).<type>.<slot>`, `parent.<slot>` and `count(...)`.
- Split `has` (list member) from `contains_text`.

### 8. HIGH: The question load is far beyond what anyone can review
Ids: whole catalog; product.* trigger facts; screen.*, action.*, data_field.* per-item slots.
What's wrong:
- Sample 54-node to-do plan: 1,782 applicable slots (1,081 default_accept, 382 draft, 307 derive, 12 ask).
- A 2-page static marketing site: 546 slots (418 default_accept). That includes 30 reliability slots such as postmortem format and incident severity, 59 security slots, and two separate asks for the domain.
- Per node: one web list screen gets 81 slots, one POST action 48, one string field 30, one entity 36.
- A mid-size app (30 screens, 80 actions, 20 entities, 150 fields) comes to about 11,000 slot values.
The 30-40 question target is met only by turning decisions into defaults that are "confirmed in bulk". Nobody reads 1,000 defaults, so in practice they are unreviewed.
Fix:
- Add slot inheritance: `inherits_from: area_accessibility.keyboard_focus` for screen.a11y_*, action.csrf_protection, action.rate_limit, data_field.loggable and similar. The per-item value exists only when it differs.
- Add plan profiles (static_site, internal_tool, consumer_saas, regulated) that preset whole areas.
- Report "decisions that differ from the profile" as the bulk-review list. That list should be under 100.

### 9. HIGH: Trigger facts default to "no" and are confirmed in bulk, so whole legal rule families switch off silently
Ids: product.handles_health_data (false), product.hosts_user_content (false), product.child_directed (no), product.min_user_age (18), product.sells_or_shares_personal_data (false), product.has_ai_features (false), product.paid (false), product.sends_email, product.sends_sms, product.sends_marketing_messages, product.automated_significant_decisions, product.safety_critical, product.uses_precise_location (no).
What's wrong: These are default_accept, and their guidance says "TRIGGER". One wrong bulk confirmation turns off COPPA, HIPAA, DSA, Apple 1.2 and AI-disclosure rules with no warning.
Several also duplicate facts the plan already shows:
- hosts_user_content vs `exists feature.kind='user_generated_content'`
- has_ai_features vs `exists node_type='ai_feature'`
- paid vs product.monetization (ask)
- realtime vs realtime_updates
- offline_support vs offline_sync
- has_public_api vs public_api
- sends_push vs push_notifications
- has_accounts vs tenancy_model='no_accounts' vs account_required_for_core='no_accounts'
These pairs can contradict each other, and no rule catches it.
Fix:
- Make each trigger `derive` from plan contents where possible.
- Make the rest `ask`. Money, children, health and legal posture are the kinds of facts "ask" was meant for.
- Add consistency XL rules, e.g. `paid=false and monetization != ['free']` is an error.

### 10. HIGH: Operator-precedence bugs in five store slots (verified)
Ids: area_mobile_release.age_assurance_apis, .account_deletion_in_app, .ugc_safety_features, .push_setup, .review_demo_account.
What's wrong: Each is `product.platforms has 'ios' or product.platforms has 'android' and <X>`. `and` binds tighter, so every iOS app gets the slot whatever X is. For example, an iOS app with no sign-up is asked for its in-app deletion path and a review demo account, and an iOS app with no US users gets age_assurance_apis.
These look like output of the `replace_in_conditions` fix, which rewrote text without adding parentheses.
Fix: Add parentheses. Add a merge.py lint that rejects mixed `and`/`or` at the same depth without parentheses. Make `replace_in_conditions` work on the AST, not regex text.

### 11. HIGH: Region conditions forget "global"; US state list is incomplete
Ids: CR-UGC-013 and area_privacy_legal.copyright_agent (DMCA), CR-LEG-TCPA-004, area_privacy_legal.us_state_law_thresholds, area_mobile_release.age_assurance_apis, CR-PAY-011 (eu/uk only). Also product.regions_served enum.
What's wrong:
- A product serving "global" never gets the DMCA agent, TCPA or EU payment rules.
- The enum lists us_ca, us_tx, us_ut, us_la and us_other. About 20 US states now have comprehensive privacy laws (VA, CO, CT, OR, MT, DE, IA, NJ, NH, TN, MN, MD, IN, KY, RI, NE and others), so "us_other" hides which apply.
- Federal-law rules (DMCA, TCPA, CAN-SPAM) should key on "any US".
Fix: Derive flags such as `serves_us`, `serves_eu`, `serves_uk` and `us_states[]`, with `global` expanding to all. Write conditions only against these flags. Add a lint that bans raw `regions_served` in conditions.

### 12. HIGH: Magic-link lifetime default breaks the standard the slot cites
Ids: feature.magic_link_lifetime (default "15 minutes", guidance "<= 15 min"), its citation ASVS5 V6.5.5. Compare feature.mfa_code_rules (oob_ttl 10 minutes).
What's wrong: ASVS 5.0 V6.5.5 says out-of-band authentication requests, codes or tokens have a maximum lifetime of 10 minutes. The slot cites V6.5.5 and defaults to 15. The two sign-in-code slots disagree.
Fix: Default to 10 minutes and change the guidance to "<= 10 min". Add an engine check that a numeric default is inside any limit stated in the slot's own citation notes.

### 13. HIGH: Analytics is on by default and needs consent, but the consent default is "no banner"
Ids: area_analytics.tool (default posthog; the area always applies), area_analytics.consent_gating (opt_in_eu_uk), area_privacy_legal.cookie_consent_mechanism (none_strictly_necessary_only), CR-AN-001, CR-LEG-GDPR-008, CR-CONS-001.
What's wrong: Accepting the defaults gives an EU app third-party product analytics that needs opt-in, plus no consent banner. Accepting the defaults also adds PostHog as a processor and a vendor choice the user never made. No rule checks the two values against each other.
Fix:
- Default area_analytics.tool to `none`, or make it `ask`.
- Add an XL error: `consent_gating in [opt_in_*]` requires `cookie_consent_mechanism != none_strictly_necessary_only`.
- When tool != none, add the analytics vendor to area_privacy_legal.processors.

### 14. HIGH: The same security and session facts are asked in up to four places with different defaults
Ids:
- Sessions: feature.session_idle_timeout (30 min) / user_role.session_idle_timeout ("app default (area_security); 15 min for admins"). The same split exists for session_absolute_timeout. area_security has no session slot, so the referenced "app default" does not exist.
- Rate limits: action.rate_limit (60/min per user, 20/min per IP unauthenticated) / area_security.rate_limiting (100/min per IP globally; 5/min per account on sign-in) / feature.signin_throttling (10 failures in 15 min) / feature.reset_rate_limit.
- CSRF: action.csrf_protection / area_security.csrf_protection.
- Encryption: area_security.encryption_at_rest / area_security.field_level_encryption / data_entity.encryption_at_rest.
- Realtime: area_security.websocket_security / action.realtime_auth.
- Idempotency: area_reliability.idempotency / action.idempotency / background_job.idempotency / integration.idempotency_keys / area_billing.idempotency_keys.
- Cookies: area_security.cookie_flags / feature.session_token_handling.
- Sign-out cleanup: area_security.clear_site_data_on_logout / feature.signout_client_cleanup.
- Bot protection: area_security.bot_protection / feature.signup_bot_protection.
- Signing: area_security.release_signing / client_app.signing / area_distribution.desktop_code_signing / area_distribution.signing_key_custody.
- Passwords: feature.password_storage / data_field.password_hashing (identical question).
- MFA: user_role.mfa_required / feature.mfa_enforcement.
What's wrong: Each pair can be answered differently, and the builder gets two specs. Defaults already disagree: 30 min vs "app default"; 20 vs 100 requests per IP.
Fix: Pick one owner per fact. Use area_security (a new `auth_policy` group) for app-wide policy. Make per-item slots `override` slots that inherit and only record exceptions (finding 8). Add an XL rule that each override is stricter than the area value, or carries a stated reason.

### 15. HIGH: Password and sign-in policy is per feature, so it is asked once per auth feature
Ids: feature.password_min_length, password_max_length, password_blocklist, password_composition_rules, password_show_toggle (applies to sign_in_password, password_change, password_reset, sign_up), signin_* (five sign-in kinds), session_* (only if a session_management feature exists).
What's wrong: A normal app with sign-up, sign-in, change and reset answers "how short can a password be" four times. Each answer can differ, and XL-R1-G1-001 / R1-G6-111 then have to police the drift. If the plan has sign-in but no session_management node, idle and absolute timeouts are asked nowhere. CR-G1-AUTH-021 requires the node, but with finding 1 that holds only loosely.
Fix: Move password, sign-in throttling and session policy to one singleton (area_security or a new `area_identity`). Leave flow-specific slots (reset token lifetime, signup fields) on features.

### 16. HIGH: Two-sided marketplace with payouts cannot be described
Ids: feature kind marketplace_payouts (no kind-specific slots); area_billing.marketplace_payouts_provider (one free-text practice slot); CR-MKT-001..002 (practice, `must`); user_role.kind; product.monetization.
Missing:
- seller/provider and buyer role kinds;
- seller onboarding and KYC/KYB state;
- who is merchant of record per transaction;
- funds flow (destination charge vs separate charges and transfers; holding or escrow period; money-transmitter exposure);
- payout schedule and minimums; negative balances and clawback;
- split refunds and dispute liability between platform and seller; platform fee disclosure;
- seller tax reporting (US 1099-K thresholds, EU DAC7);
- US INFORM Consumers Act verification of high-volume third-party sellers;
- EU DSA Art. 30 trader traceability and Art. 31 compliance by design;
- reviews and ratings rules (FTC fake-reviews rule 2024);
- seller-facing statements.
Fix: Add slots on the marketplace_payouts kind, plus a `seller` user_role kind that triggers KYC and payout rules. Cite Stripe Connect / Adyen for Platforms docs, the INFORM Act (15 U.S.C. 45f), DSA Arts. 30-32, the DAC7 directive (EU) 2021/514 and IRS 1099-K instructions.

### 17. HIGH: An offline-first field app cannot be described
Ids: feature kind offline_sync (0 slots, 1 rule), product.offline_support, client_app.local_data_store, client_app.offline_behaviour, data_entity.concurrency_control, feature.session_idle_timeout.
Missing:
- sync model (which entities sync, direction, subset per user);
- conflict resolution per entity: field-level merge, CRDT, or manual review. The concurrency enum has only last_write_wins, optimistic, pessimistic and append_only.
- tombstones and deletes; client schema migrations on upgrade; sync queue retries and ordering; idempotent replay on the server; clock skew;
- attachments and photos captured offline and their size limits; storage quota behaviour;
- how long a device may stay offline and how auth works offline. The 30-minute idle timeout and 24-hour absolute session contradict multi-day offline work.
- lost-device remote wipe; GPS and time capture integrity; background sync OS limits.
Fix: Add offline_sync slots and an `entity.sync_policy` slot. Add rules: offline_sync requires conflict policy per synced entity, and requires a session policy compatible with the offline window.

### 18. HIGH: 36 feature kinds have no kind-specific slots, and `custom` escapes every rule
Ids: ai_agent_tools, ai_chat_assistant, ai_classification, ai_generation, ai_retrieval, api_keys, appeals, audit_log, automated_voice_calls, bulk_actions, checkout_cart, connected_accounts, cookie_consent, dashboard_analytics, data_migration, export_reports, feature_flags, file_upload, import_csv, in_app_purchase, inbound_webhooks, inventory, invoicing, language_switcher, marketplace_payouts, media_processing, offline_sync, outbound_webhooks, payments_one_time, privacy_requests, public_api, realtime_updates, refunds, sms_messaging, subscriptions, trash_restore.
What's wrong: Some are covered on other node types (ai_feature, area_billing, data_field.file_*). But in_app_purchase, appeals, cookie_consent, privacy_requests, bulk_actions, data_migration, language_switcher and ai_classification have no slots *and* no rules, so the kind is only a label.
Any feature tagged `custom` gets 38 generic slots and no domain rules. That is where games, IoT and pipelines will land (findings 37-41).
Fix: For each kind, either add slots and rules or drop the kind. Add a merge.py report "kind with no slots/rules". Make `custom` require a `custom_rationale` and an explicit list of the nearest seed kinds it resembles, so their rules can be pulled in.

### 19. HIGH: Legal rules fire with no jurisdiction condition
Ids: CR-LEG-TCPA-001, -002, -003, -005 (US texting law) fire for any sms_messaging feature; CR-LEG-SPAM-002 (CAN-SPAM postal address) fires for any email_campaigns. Also CR-G1-ACCT-009, CR-G1-AGE-003 and CR-FK-021. In all, 12 `legal_conditional` rules have no `when.condition`.
What's wrong: FORMAT rule 6 says legal items are conditional. An EU-only app gets US TCPA questions, and US-only apps get rules meant for elsewhere. This adds noise and erodes trust in the legal questions.
Fix: Every `legal_conditional` rule must carry a jurisdiction condition built on the derived region flags (finding 11). merge.py should reject a legal_conditional rule without one.

---

## B. Overlaps, contradictions and wrong defaults

### 20. MEDIUM: Same fact asked twice at product level and area level, with different enums or defaults
Ids:
- product.hipaa_role vs area_privacy_legal.hipaa_role: enum has `unsure` in one and not the other; not_needed_allowed is true vs false.
- product.min_os_versions ("current major - 1") vs area_mobile_release.min_os_versions ("iOS 17+, Android API 26+"). In Dec 2026 iOS 17 is several majors behind current.
- product.release_cadence vs area_mobile_release.release_cadence.
- area_hosting.domain vs area_web_presence.primary_domain: both are `ask`, so the domain is asked twice.
- product.success_metrics vs area_analytics.success_metrics.
- feature.parental_consent_method vs area_privacy_legal.parental_consent_method.
- feature.impersonation_controls vs area_admin.impersonation_controls.
- user_role.separation_of_duties vs area_admin.separation_of_duties.
- data_entity.processing_purposes vs area_privacy_legal.processing_purposes.
- data_field.money_storage vs area_i18n.money_storage.
- screen.text_expansion vs area_i18n.text_expansion.
- screen.structured_data vs area_web_presence.structured_data (enum values differ: `Organization` vs `organization`).
- area_performance.third_party_scripts vs area_web_presence.third_party_scripts.
- feature.help_placement vs area_support.help_placement.
- action.cli_help vs area_support.cli_help.
- screen.cli_exit_codes vs action.cli_exit_codes (identical question).
- action.webhook_event_types vs integration.webhook_event_types (identical question).
Fix: Keep one owner each. Make the other `derive` from it, or delete it. Add a merge.py lint for identical questions and for same-key slots with different enums.

### 21. MEDIUM: Backup retention, purge and deletion deadlines disagree
Ids: area_reliability.backup_retention (30d), area_privacy_legal.retention_default ("backups expire within 35 days"), data_entity.backup_expiry (35 days), feature.deletion_completion_deadline ("<= 35 days"), data_entity.purge_after (30 days), feature.deletion_grace_period (14 days).
What's wrong: Accepting all defaults gives a privacy notice that promises 35 days for backups a 30-day setting already covers. Harmless here, but there is no single source. If someone raises backup_retention to 90 days, the privacy promise silently becomes false.
Fix: Derive data_entity.backup_expiry and the backup clause of retention_default from area_reliability.backup_retention. Add an XL rule: backup_expiry >= backup_retention.

### 22. MEDIUM: Plan data is not validated against the catalog (verified)
Ids: db/schema.sql plan_slot_value, plan_link, plan_node; XL-001, XL-007, XL-022.
What's wrong:
- `"banana"` was accepted for enum slot screen.kind.
- Two identical `calls` links with NULL seq were both accepted. In PG14 UNIQUE treats NULLs as distinct; PG15+ supports NULLS NOT DISTINCT.
- The schema does not enforce: one product node; one node per area; feature nodes having a kind; kind present only on features; value type matching (bool, number, list); refs pointing at a node of `ref_types` in the same plan.
- There are no indexes on plan_link(to_node) or plan_node(parent_id), and has_in_link() and the recursive views use both.
Fix:
- Add a `validate_value(slot, jsonb)` function and a CHECK trigger using enum_values and value_type.
- Use `UNIQUE NULLS NOT DISTINCT`, or COALESCE(seq,0), and require PG 15.
- Add partial unique indexes for singletons.
- Add `CREATE INDEX ON plan_link(to_node, link_type_id)` and `ON plan_node(parent_id)`.

### 23. MEDIUM: Catalog defaults fail their own value types
Ids:
- 36 duration defaults are prose, e.g. user_role.session_idle_timeout "app default (area_security); 15 minutes for…", feature.signin_remember_me "30 days with 'keep me signed in'…", feature.freshness "on next load".
- enum_list defaults that are strings: feature.platforms "all product platforms", screen.platforms, area_privacy_legal.privacy_notice_contents "all_applicable", terms_contents.
- url defaults that are relative paths or placeholders: privacy_notice_url "/privacy", terms_url, area_accessibility.statement_url, area_mobile_release.account_deletion_web_url, support_and_marketing_urls, area_security.vuln_disclosure_policy "https://<domain>/security".
- ref defaults that are prose: user_role.can_hold_with.
What's wrong: XL-022 (values match type) would fail on the catalog's own defaults. Duration comparisons in conditions return False silently. merge.py checks enum defaults only when they are lists.
Fix: Store durations as ISO-8601 (`PT30M`). Make "all X" an explicit token such as `["*inherit_product_platforms"]` with engine support. Store url templates as `{domain}/privacy` with a template type. Make merge.py type-check every default.

### 24. MEDIUM: Defaults cannot depend on other answers, but guidance promises they do
Ids: area_reliability.readiness_tier ("The tier sets defaults for redundancy, recovery and deploy safety"); user_role.session_* ("15 minutes for platform_operator_admin"); feature.password_min_length ("15 if password is the only factor; 8 only if MFA is always required"); action.rate_limit ("…20 per minute per IP when unauthenticated").
What's wrong: default_value is one scalar. Conditional logic lives in prose, so an agent must interpret it, and different models will fill different values.
Fix: Add `defaults: [{when: <condition>, value: <v>}, {value: <fallback>}]`, evaluated by the engine. Encode readiness tier, audience (b2b_enterprise vs consumer) and MFA-always as default selectors.

### 25. MEDIUM: Contradictory scopes between companion and cross-link rules
Ids: CR-DATA-032 ("Every action needs a rate limit") vs XL-066 ("Costly or public actions are rate limited"); CR-G1-AUTH-030 (privileged = platform_operator_admin, tenant_owner, tenant_admin, support_agent, moderator) vs XL-G1-011 (platform_operator_admin, support_agent, moderator).
What's wrong: The same intent is stated with different populations, so a plan can pass one check and fail the other.
Fix: Define named sets once, e.g. `@privileged_roles`, as macros in core.yaml (r1_g4 proposed macros) and reference them everywhere.

### 26. MEDIUM: 302 companion rules repeat what the slot's applies_when already does; 168 of their targets allow "not needed"
Ids: e.g. CR-G1-AUTH-023 (feature/session_management -> feature.session_timeout_warning), CR-G1-AUTH-031, R1-G1-003..006, CR-DATA-027. Targets that allow not_needed: feature.password_min_length (CR-G1-AUTH-009), feature.signup_bot_protection (-017), feature.session_timeout_warning (-023), feature.reauth_required_for (-035) and others.
What's wrong: When a same-type slot already applies, the rule adds nothing except possibly "not 'not needed'". That is what FORMAT says `requires.slot` means, yet the slot itself allows not_needed. Which wins is undefined. The engine counts a not_needed value as filled (`k in values`).
Fix: Remove same-node slot rules. Express "must be answered" as `not_needed_allowed: false` on the slot, with a conditional override (`not_needed_allowed_when:`). Keep companion rules for things that cross nodes.

### 27. MEDIUM: The "good" sample plan fails 59 companion rules
Ids: check_plan.py on sample `good`. Examples: CR-G1-AUTH-004, -006, -007, -009, -016, -021, CR-G1-ACCT-005, -011, -015.
What's wrong: Unfilled default_accept values count as unmet, so the reference "good" plan is not green. The checker cannot tell "default not yet confirmed" from "missing". CR-G1-AUTH-016 is unmet on a plan that has f_signin, because its requires (feature.signup_methods) does not match its question ("Which sign-in features exist?"). XL-G1-014 is the real check.
Fix: Treat `status = default_pending` as satisfied-with-warning. Make the good sample fill or accept its defaults, and have CI require it to come out clean. Repoint CR-G1-AUTH-016 to an engine check: each signup method has a matching sign-in kind.

### 28. MEDIUM: Severity labels don't follow the stated policy
Ids: 28 rules are `basis: practice` with `severity: must` (CR-FK-001, CR-INV-001, CR-MKT-001, CR-MKT-002, CR-CART-001, CR-CART-003, CR-INVT-001, CR-SHIP-002, R1-G1-043, R1-G1-049…). 43 cross-link rules are practice with severity error.
What's wrong: FORMAT defines `must` as "standard says so", so these should be `should` and `warning`.
Fix: Downgrade them, or add a citation. Add a merge.py lint for practice + must.

### 29. MEDIUM: Wrong defaults for common apps
Ids:
- product.has_accounts (true) and product.tenancy_model (single_user_accounts): wrong for static sites, docs sites and widgets.
- area_security.assurance_level (L2 for every app, including a static brochure).
- area_privacy_legal.operator_postal_address (ask, always; not_needed has to be argued for internal tools and self-hosted packages).
- area_analytics.tool (posthog; see 13).
- area_mobile_release.min_os_versions (iOS 17+).
- feature.signin_remember_me (30 days) versus user_role.session_absolute_timeout of 12 h for admins: is remember-me exempt?
- product.min_user_age (18; most consumer apps allow 13+, which turns COPPA/teen rules on).
- area_security.csrf_protection / cookie_flags / hsts conditioned on `product.platforms has 'web'` rather than on cookies or actions existing, so a static site gets them.
Fix: Fix each default. Condition web security slots on `exists action.authentication = 'session_cookie'` and similar. Profiles (finding 8) remove most of these.

### 30. MEDIUM: Single-value enums force an opinion the user can't override
Ids: feature.password_rotation (enum: only_on_compromise), feature.password_composition_rules (none_with_strength_meter, none), area_privacy_legal.cookie_consent_mechanism (no "opt-out banner" for US-only), feature.mfa_factors (no hardware key distinct from passkey).
What's wrong: Regulated or enterprise customers sometimes impose 90-day rotation or composition rules by contract. The plan cannot record that it was imposed, so the agent either breaks the customer's rule or writes a value outside the enum.
Fix: Add `customer_mandated_other` values with a required reason. Keep the recommended value as default and warn on deviation.

---

## C. Citations

### 31. MEDIUM: Internal files cited as sources
Ids: sources ONPLAN-CHECKLIST, ONPLAN-BUILDTYPES (file:///mnt/project-files/agent-file-templates/…), cited 54 times. 15 items rest only on them with `basis: source`: milestone.order, milestone.blocked_by, milestone.done_commit, check.external_calls, check.secrets_needed, check.device_matrix, check.manual_steps, check.migration_data, check.last_result, CR-TRACE-012, …
What's wrong: onplan's own templates are cited as if they were outside evidence. The reasoning is circular, and the local URL can't be checked.
Fix: Mark these items `basis: practice` (owner judgement), or cite Spec Kit, GOV.UK or NASA SWE equivalents. Add `kind: internal` to the source CHECK list and forbid `basis: source` resting only on internal sources.

### 32. MEDIUM: Items whose only support is CVE advisories are labelled `basis: source`
Ids: 14 items, e.g. feature.product_catalog_channel_scope, feature.promotions_budget_scope, feature.promotions_budget_evaluation, feature.promotions_usage_reversal, feature.stored_value_ledger, feature.gift_purchases_price_source, area_billing.coupon_redemption_checks, R1-G1-069, R1-G5-001, R1-G5-011.
What's wrong: An advisory shows that a bug happened once in one product; it is not a requirement. The round-1 brief itself said to prefer a standard.
Fix: Label these `basis: evidence`, as a third value. Or cite ASVS V2.3 (business logic limits), V2.4 (anti-automation) or OWASP API6:2023 (unrestricted access to sensitive business flows), which cover most of them.

### 33. MEDIUM: Weak or mismatched citations found in the sample
- action.authentication -> ASVS5 V8.3.1: that is authorization at a trusted layer, not authentication. Use V6.x/V9/V10, or OWASP API2:2023.
- feature.reset_token_lifetime -> ASVS5 V6.4.1: about system-generated initial passwords and activation codes. Use CS-FORGOT "URL tokens" only, or V6.4.3 for the reset process.
- feature.export_delivery -> ASVS5 V14.2.1 ("no sensitive data in URL or query string"): the common answer, a signed download URL, *violates* this. The slot should say how that is reconciled (short-lived, single-use, not logged).
- CR-G1-ACCT-015 (needs account settings) -> V7.5.2 (view and terminate sessions): supports only one sub-item.
- feature.sso_protocols -> V6.8.1/V6.8.2: these are about assertion validation and IdP spoofing, not which protocols to support. Fine as security notes, not as the basis of the question.
- feature.migration_safeguards -> V7.5.3 (step-up for sensitive operations): loose.
- R1-G1-044 (paywalls cover every output) -> V8.2.2 (IDOR/BOLA): loose. OWASP API3/API5 or a practice label is closer.
- CR-INT-003 (provider in sub-processor list) -> APPLE-ARG 5.1.2(i): Apple doesn't require sub-processor lists. Use GDPR Art. 13(1)(e) recipients and Art. 28(2)/(4).
- area_analytics.consent_gating -> APPLE-ARG 1.3 (Kids Category): only relevant for kids apps. Use ePrivacy Art. 5(3) and GDPR Art. 7.
- notification.marketing_objection_notice -> GDPR Art. 21(2),(3): the "tell them at the first communication" duty is Art. 21(4).
- area_privacy_legal.international_transfers -> GDPR Art. 45(1) only: that covers adequacy alone. Cite Arts. 44-46 (SCCs) and 49.
- area_privacy_legal.age_gate -> DSA Art. 28(1)-(3): Art. 28(3) says platforms are *not* obliged to process extra data to assess age, which pulls against an age-screening slot. Cite COPPA 312.2 actual knowledge, UK AADC standard 3, or Apple/Google age APIs.
- screen.navigation_placement -> WCAG 3.2.3 Consistent Navigation: covers consistency of order, not placement. Treat as a practice item.
- CR-OPS-106 (impersonation safeguards) -> NIST 800-53 AU-03 (audit record content): only the logging part. Add AC-06(9)/(10) or ASVS V8 admin functions.
- area_support.support_address -> DSA Art. 12: right only for EU online intermediaries, yet the slot applies `always`. Condition the citation or add CAN-SPAM/consumer-law contact duties.
- feature.signin_accessible_auth / screen.a11y_auth: correct (WCAG 3.3.8, ASVS V6.2.7). area_security.hsts -> V3.4.1 correct.
Fix: Repoint as listed. Add a citation note field `supports: full | partial | context` so partial support is stated rather than implied.

### 34. MEDIUM: Practice items that a standard or platform rule actually covers
Ids and sources:
- area_mobile_release.review_demo_account: Apple guideline 2.1 (App Completeness) requires demo account details.
- area_mobile_release.export_compliance: Apple's export compliance docs and US EAR 740.17.
- area_billing.invoice_numbering and area_billing.business_tax_ids: EU VAT Directive 2006/112/EC Art. 226 (sequential number, VAT ids, reverse-charge mention).
- area_billing.trial_length and area_billing.plan_changes: CA-ARL 17602 (already a source) and the FTC negative-option rules.
- area_accessibility.third_party_components: WCAG 2.2 Conformance, "Statement of Partial Conformance - Third Party Content".
- area_security.csp_reporting: CSP Level 3 report-to / Reporting API.
- area_email_delivery.bounce_handling, streams_separated, delivery_events_webhook: Gmail and Yahoo sender requirements (spam-rate threshold) and RFC 3464 DSNs.
- area_billing.saved_payment_methods: card-network stored-credential framework, PSD2 SCA merchant-initiated transactions, Stripe "Save payment details".
- area_mobile_release.min_os_versions: Apple's current SDK upload requirement and Google Play target API (already GPLAY).
- area_privacy_legal.governing_law: EU Rome I Art. 6 consumer-law protection.
Fix: Add the citations and switch these to `basis: source`. Where they become checkable, tighten check_hint.

### 35. MEDIUM: Laws cited from secondary hosts
Ids: DSA (springlex.eu, 84 uses), CALOPPA (Justia), CA-ARL (california.public.law), SOC2-TSC (opensecurityarchitecture.org), EARS (Wikipedia).
What's wrong: The official texts are free online (EUR-Lex 2022/2065, leginfo.legislature.ca.gov, AICPA TSC PDF, the Mavin RE'09 paper). Secondary hosts can lag amendments; CA-ARL was amended by AB 2863, effective July 2025.
Fix: Repoint url to the official source and keep the secondary as alt_urls. Record the amendment date checked in `retrieved`.

### 36. LOW: OWASP LLM citations omit the edition, and 2025 and 2026 numbering differ
Ids: e.g. area_hosting.spend_hard_caps ("LLM06 #2"), R1-G3-053 ("LLM03 #7"). The research file itself warns that ids move between editions (LLM06 is Excessive Agency in 2025 and Unbounded Consumption in 2026).
Fix: Always write `LLM06:2026`. Add a merge.py check that LLM section ids carry the year.

---

## D. App types the catalog can't describe well

### 37. MEDIUM: Games
Missing:
- platform values (game_console, steam/pc_store, tv);
- game-loop and frame-rate budgets (area_performance has page metrics only);
- input methods (controller, touch gestures, keyboard remap: WCAG 2.1.4, Xbox Accessibility Guidelines);
- save games and cloud save conflict;
- multiplayer and netcode (authoritative server, cheat and anti-cheat, matchmaking);
- leaderboards and anti-tamper. badges_achievements exists, but there are no leaderboard slots.
- in-game currency and loot boxes: Apple 3.1.1 odds disclosure; Belgium and Netherlands loot-box rulings; the stored_value kind exists but has no game framing.
- age ratings (IARC, ESRB, PEGI) and store questionnaires;
- chat moderation for minors (UK OSA, COPPA);
- screen.kind for game scenes and HUD.
XL-043 / XL-176 (every role reaches a screen or journey) work only if game scenes are modelled as screens.
Fix: Add a `game` profile with these slots, platform values, a feature kind set (leaderboards, matchmaking, multiplayer_session, cloud_save, virtual_currency) and the rating and loot-box rules.

### 38. MEDIUM: IoT or hardware companion app
Missing:
- a node type for the device or firmware. client_app.kind has no `firmware`, and service_component doesn't fit a customer-owned device.
- pairing and provisioning (BLE or Wi-Fi onboarding, device ownership transfer and reset);
- device identity and certificates; OTA firmware update (signing, rollback, staged rollout);
- device telemetry ingestion and retention; offline device state and command queues;
- integration.category `iot_platform`;
- UK PSTI Act 2022 and its 2023 regulations (no default passwords, a vulnerability-reporting contact, a published support period);
- ETSI EN 303 645; EU Radio Equipment Directive delegated act 2022/30 (EN 18031, applying from Aug 2025); EU CRA for the device. area_distribution covers CRA only for software.
- FCC/CE are out of scope but should be named as such.
- action.kind for device commands (BLE GATT, MQTT topic).
Fix: Add a `device` node type, or a client_app kind `firmware` with slots, an `iot` integration category, and PSTI/EN 303 645/RED rules conditioned on `product.ships_hardware`.

### 39. MEDIUM: Data pipeline or ETL
Missing:
- a pipeline, dataset or DAG concept. background_job has no dependency graph, and `depends_on` is only feature/milestone.
- schema evolution of sources; data-quality checks (check.kind has no `data_quality`); lineage;
- backfills and reprocessing; late or out-of-order data; partitioning;
- freshness SLAs (area_reliability is request-oriented); exactly-once or idempotent loads;
- PII masking in the warehouse; orchestration tool; cost per run.
data_source models tenant-connected databases for BI and does not fit a pipeline's own sources and sinks.
UI-centric rules fire wrongly for a headless pipeline: XL-043 (human roles reach a screen), XL-061 (every action has a caller), XL-176/177 (journeys), and the screen-entry rules. product.platforms has no `none_headless` value.
Fix: Add a `dataset` node type with `produces` and `consumes` links from background_job; a `data_quality` check kind; and `product.platforms: headless`, which turns the screen and journey XL rules off.

### 40. MEDIUM: Browser extension
Present: product.platforms browser_extension, client_app.extension_host_permissions, area_distribution.extension_store_compliance.
Missing:
- Manifest V3 specifics: service-worker lifecycle and the ban on remotely hosted code (Chrome Web Store program policy).
- Single-purpose policy and the Chrome "Limited Use" user-data policy; Firefox AMO source-code submission.
- Content-script isolation and message-passing trust (`externally_connectable`, validating messages from pages).
- Extension-page CSP; optional versus required permissions; chrome.storage quotas and sync; update and rollback through stores.
- screen.kind for popup, options page and side panel.
- action.kind for the extension's message handlers.
Fix: Add extension slots under client_app (kind browser_extension) citing Chrome Web Store Program Policies and MV3 docs, and add the screen kinds.

### 41. MEDIUM: Voice assistant skill
Missing:
- platform values (alexa_skill, app_intents/siri, a voice IVR). Google Conversational Actions shut down in 2023 and should not be offered.
- an intent or utterance model: no node type, and screen is the wrong fit.
- invocation name and certification policies (Alexa policy requirements, kids skills and COPPA);
- account linking (oauth_authorization_server partly covers it);
- voice recordings as personal data (retention, deletion);
- re-prompt and error handling for no-match.
Journeys allow only screen, action and notification steps, so a voice dialogue cannot be walked. Accessibility slots assume screens. notification.channel `voice_call` is outbound telephony and does not cover this.
Fix: Add a `dialog_turn` node, or let screen.kind `voice_prompt` carry its own slots. Add platform values and certification rules, and allow journey steps on voice prompts.

### 42. MEDIUM: Static marketing site
Present: area_web_presence covers SEO well.
Missing:
- Content editing: who edits, CMS vs repo, preview and approval, scheduled publishing (content_publishing has no slots for a static site).
- Contact or lead form: where submissions go, spam protection, retention, notifying the owner, consent for marketing follow-up.
- Redirects from old URLs during migration; image and asset pipeline.
- deployment_model has no `static_cdn` value, so 30 reliability slots (postmortems, incident severity, SLOs) and area_admin apply.
- Wrong defaults: has_accounts=true, tenancy and assurance level L2 (finding 29). The domain is asked twice (finding 20).
Fix: Add a static_site profile, deployment_model `static_cdn`, and form and CMS slots. Gate area_reliability and area_admin on dynamic hosting.

### 43. MEDIUM: Platform enums miss whole app families
- product.platforms lacks wearable, tv, chat_platform_app (Slack, Teams, Discord), email_addin and spreadsheet_addin, and does not split desktop into macOS, Windows and Linux.
- feature.platforms lacks embedded_widget, which product.platforms has, so XL-G1-006 flags every widget feature.
- screen.platforms lacks embedded_widget and api_only.
Fix: Extend these enums, and generate feature.platforms and screen.platforms from product.platforms so they can't drift.

---

## E. Usability: wording, jargon, enums

### 44. MEDIUM: Questions that ask two or three things at once
Ids: 37 slots with more than one "?" (product.migration, product.release_cadence, product.precision_accuracy, user_role.can_hold_with, user_role.inactivity_disable, user_role.removable, feature.rationale, feature.conflicts_with…). 119 bool or enum slots join two facts with "and", e.g. feature.session_timeout_warning ("warned … and can they extend?"), feature.signin_accessible_auth ("avoid puzzles … and allow paste and password managers"), feature.password_blocklist ("common and breached"), feature.invite_revoke_resend, feature.deletion_ends_sessions, feature.help_signed_out_access, product.public_web_pages.
What's wrong: FORMAT rule 1 is "one fact per slot". A bool can't answer "yes to one half, no to the other".
Fix: Split them, or turn them into enum_list. Add a merge.py lint: bool or enum questions containing " and " or more than one "?".

### 45. MEDIUM: Enum vocabularies a user or agent can't apply
Ids:
- data_entity.kind (living, transaction, configuration, chronicle, reference_lookup, association).
- area_reliability.readiness_tier (A_critical, B_standard, C_experimental).
- user_role.kind (placeholder_unclaimed, federated_remote_actor, embedded_viewer).
- action.concurrency (etag_if_match_412, version_field_409).
- area_privacy_legal.records_of_processing (exempt_under_250_low_risk).
Fix: Give each enum value a `label` and a one-line `means` in the catalog (enum_values as objects), and show labels in the UI.

### 46. MEDIUM: Jargon in ask and draft questions
Ids: feature.sso_protocols (SAML 2.0, OIDC, SCIM), user_role.credential_type (mTLS), area_privacy_legal.customer_dpa_and_subprocessors (DPA), area_privacy_legal.hipaa_baa_vendors, hipaa_audit_review, hipaa_emergency_access, hipaa_breach_process (PHI, BAA, "four-factor test"), feature.extension_isolation (CSP). Default_accept questions shown for bulk review also use SPF/DKIM/DMARC, HSTS, CSP, RPO/RTO and SLO without a gloss.
Fix: Gloss on first use in the question ("health records covered by HIPAA (PHI)"). Add `term` links to a glossary table that the UI expands.

### 47. MEDIUM: Missing enum values
- data_field.type: address (structured postal), country, currency, timezone, locale, ip_address (matters for personal-data classification), percentage, binary/blob, geo_shape/polygon, date_range.
- screen.kind: map, calendar, feed, conversation/chat, editor/canvas, media_player, checkout, profile, board/kanban, camera/scanner, game_scene, extension popup/options.
- action.kind: queue_consumer, mcp_tool, graphql_subscription, inbound_email, scheduled_trigger, device_command.
- integration.category: identity_verification_kyc, iot_platform, social_media, helpdesk, erp, data_warehouse, captcha_bot_protection, feature_flags, translation, video_conferencing.
- check.kind: load, failure_injection. R1-G6-120 asks for failure-injection checks that no kind can express. Also fuzz, data_quality, dependency_scan, license_scan.
- background_job.trigger_type: stream_consumer, on_deploy.
- data_entity.concurrency_control: field_merge, crdt, manual_conflict_review.
- user_role.kind: seller_provider, buyer, courier/driver, device.
- product.deployment_model: static_cdn, byoc_managed_in_customer_cloud. `hybrid` is ambiguous, as r1_g4 noted.
- notification.channel: whatsapp (separate from chat_app because of Meta template rules), postal_mail.
- service_component has no `kind` slot at all (database, cache, queue, web, worker, ml_service).
Fix: Add the values. Where a value changes rules (ip_address, seller, crdt), add the matching conditions.

### 48. LOW: 510 slots share one boilerplate check_hint
Ids: "Reviewer confirms the plan value is present and the built app matches it." appears on 510 slots, e.g. user_role.session_idle_timeout, product.hipaa_role, product.min_os_versions.
What's wrong: This adds nothing that can be checked, so these slots can't seed checks.
Fix: Write a specific check_hint, or mark `check_hint: none (planning fact)` for facts that have no build check (product.goals, risks).

### 49. LOW: Statement-style "Confirm …" questions and bools that assume the answer
Ids: feature.search_permission_filtering, feature.org_isolation, feature.age_gate_minimal_data and 3 others.
What's wrong: They are worded as assertions, so "no" is not a meaningful answer.
Fix: Make them `default_accept` with `not_needed_allowed: false` and no question shown, or reword them as real questions.

---

## F. Schema, format and process

### 50. MEDIUM: plan_slot_value keeps no history or provenance
Ids: plan_slot_value (status, value, decided_by, decided_at only).
What's wrong: onplan's `--check` drift mode and repeatable workflow need to know who changed a value, from what, under which catalog version, and whether the user saw it. The table overwrites in place. `default_pending` vs `filled` from a default is ambiguous.
Fix: Add a `plan_slot_value_history` table (or temporal columns) plus `catalog_version`, `source` (user, default, derived, model:<id>), `confirmed_by_user` (bool) and `superseded_at`.

### 51. MEDIUM: Conditional areas are never checked for presence
Ids: XL-029 (not in checks.sql); v_xl_028 only covers areas with `applies_when IS NULL`; core.yaml area applies_when for billing, email, mobile, web presence and distribution.
What's wrong: A paid product with no area_billing node passes the SQL checks.
Fix: Implement XL-029 in the engine using node_type.applies_when_ast. It is already stored in seed.

### 52. MEDIUM: FORMAT.md has fallen behind core.yaml
Ids: build/FORMAT.md.
What's wrong:
- It lists 17 node types and 18 link types; core.yaml has 36 and 40.
- It omits `draft` from default_policy.
- It says `allowed_for` is action|screen only; core allows feature too.
- It calls area_analytics conditional; core has no applies_when for it.
- It doesn't document `requires.link/direction/condition/or_via`, `not filled()`, `in [...]`, `uses_slots` or `authoring_rules`.
Round-2 authors writing from it will produce invalid or inconsistent items.
Fix: Generate the node, link and policy sections of FORMAT.md from core.yaml in gen.py. Add a "semantics" section for conditions, NULL handling and requires scope.

### 53. MEDIUM: Proposals have no status; important ones are still open
Ids: 59 `proposals` in merged.json. Still open and significant:
- r1_g6: "teach check_plan.py to honour requires.link/direction/condition" (finding 1);
- g2 and r1_g2: parent-scope and link conditions (finding 7);
- r1_g4: condition macros, and splitting `hybrid`;
- r1_g5: splitting product.paid;
- g6: `decision`, `requirement` and `risk` node types;
- g5: `legal_document` and `processing_activity` node types;
- g4: `slo`, `alert` and `runbook` node types;
- r1_g2: `limited_counter` flag;
- r1_g6: `carries` link.
Others, such as journey, event_type and invokes, were adopted but are still listed as proposals.
Fix: Give each proposal `status: accepted | rejected | deferred` with a reason and the release it went into. Block a freeze while any are untriaged.

### 54. MEDIUM: No requirement, decision or risk nodes, so "why" and "open" can't be traced
Ids: product.risks, product.open_issues, feature.open_questions, milestone.risks, product.assumptions (all json or text); XL-148 ("Open questions block a milestone"), XL-149 ("Covered requirement ids resolve").
What's wrong: XL-149 checks requirement ids that have no node type. Decisions (the core of onplan's "guesses become choices" loop) aren't first-class, so a plan can't show which slot values came from which user decision.
Fix: Add `decision` (question, options, choice, reason, decided_by, date, supersedes) and `requirement` nodes as proposed by g6. Link plan_slot_value to the decision that set it.

### 55. MEDIUM: There is no "any-of" trigger, so one requirement is split across several rules
Ids: 25 required slots each have 2-4 rules (area_billing.entitlement_grant_source: R1-G5-010/011/012/014; area_billing.tax_approach: CR-PAY-012, CR-INV-004, R1-G5-020; area_email_delivery.dmarc: CR-NOT-002, CR-LEG-SPAM-005, R1-G5-040; area_billing.iap_required: CR-PAY-014, CR-SUB-016, CR-SHIP-003).
What's wrong: Questions are asked more than once, and the copies drift: CR-PAY-014 covers payments_one_time but not in_app_purchase, usage_credits or stored_value.
Fix: Allow `when.kind_in: [...]`, or a condition-only trigger on `exists`. Merge each family into one rule with one question.

### 56. MEDIUM: 180 conditions repeat the same deployment-model list
Ids: e.g. most area_hosting.*, area_reliability.* and area_observability.* slots carry `product.deployment_model in ['hosted_saas', 'hybrid']` or the 3-value variant. Some conditions run to 300 characters (area_support.supported_versions, area_security.release_signing).
What's wrong: Editing one copy creates inconsistency. That is how the precedence bugs in finding 10 appeared.
Fix: Add named macros in core.yaml (`@vendor_operates_prod`, `@ships_installable`, `@has_web_ui`, `@privileged_roles`) and expand them at merge time.

### 57. MEDIUM: Product analytics and observability use different words for the same things, and one area name is overloaded
Ids: area_observability.dashboards vs area_analytics.dashboards; area_observability.audit_log_store vs feature.audit_events vs data_entity.audit_trail vs area_security.security_events_logged vs area_admin audit slots.
What's wrong: There are five places to say what is audited. They can disagree, and XL rules check different ones.
Fix: Make one audit catalog (an `audit_event` node type, or one area slot holding a list), and derive the others from it.

### 58. MEDIUM: The fixes overlay changes items silently
Ids: build/fixes*.yaml; merge.py `apply fixes` (op set/drop/add/replace_in_conditions).
What's wrong: There are nine fixes files applied in sorted order. Later files can overwrite earlier `set`s with no conflict report, and `add` skips validation of id prefix and group. The merged item does not record which fix changed it. The reviewed fragment and the shipped item can differ with no visible trail.
Fix: Record `fix_history` on each changed item. Fail when two fixes `set` the same path. Fold fixes back into fragments before freezing, so each frozen item is reviewable in one place.

---

## G. Lower-priority items

### 59. LOW: XL-011 SQL uses an enum value that doesn't exist
Ids: checks.sql v_xl_011 `data_field.type IN ('reference','foreign_key')`. `foreign_key` is not in data_field.type.
Fix: Drop it. Add a test that every SQL literal compared to an enum slot is in its enum_values.

### 60. LOW: Dangling slot names in guidance and rules
Ids: XL-DATA-005 and XL-DATA-006 (`action.allowed_for`, `screen.allowed_for`: these are links, not slots), XL-157 (`area_hosting.env_vars`), XL-048 (`screen.layout`), check.ai_eval_set (`ai_feature.eval_cases`), and user_role.session_* defaults ("app default (area_security)").
Fix: Correct the names. Add a merge.py scan of guidance, description and query_hint text for `<type>.<key>` tokens that aren't slots.

### 61. LOW: crosslink_rule has no `uses_slots` data
Ids: all 271 XL rules. merge.py validates `uses_slots` but no rule fills it.
What's wrong: Impact analysis ("which checks break if I rename screen.auth_requirement") is impossible.
Fix: Generate uses_slots from the query or view text and require it for implemented rules.

### 62. LOW: The citation table can't say how much a source supports
Ids: citation(section, note).
Fix: Add `supports` (full | partial | context) and `quote_hash` or `checked_on`, so later reviewers know what was read (see 33).

### 63. LOW: area_distribution fires for any client_app, so proprietary mobile apps get licence questions
Ids: core.yaml area_distribution applies_when `exists node_type = 'client_app'`; area_distribution.project_license (ask, always), area_distribution.telemetry_consent (ask).
What's wrong: A closed-source iOS app is asked its open-source licence and about telemetry to the vendor. Store distribution is already covered by area_mobile_release.
Fix: Condition project_license on `self_hosted_by_customer or open_source = true`. Exclude ios_app and android_app from the area trigger, or split the area.

### 64. LOW: `chain_from` isn't used by the checker
Ids: e.g. CR-G1-AUTH-002..004 chained from CR-G1-AUTH-001; CR-DATA-023 from CR-DATA-022.
What's wrong: Chains are documented (reset -> email -> provider -> domain) but neither enforced nor shown. When a parent is "not needed", the children still fire.
Fix: Suppress children when the parent rule did not fire or was waived, and show chains as one question group.

### 65. LOW: `default_accept` on vendor choices
Ids: area_analytics.tool (posthog), area_mobile_release.crash_reporting ("Sentry with symbol upload in CI"), area_hosting.cdn, area_hosting.queue_service.
What's wrong: Choosing a vendor adds a processor, a cost and terms; that is a user decision (finding 9 logic).
Fix: Default to `none` or `platform default`, or make these `ask` with suggestions in guidance.

### 66. LOW: product.platforms and device_classes disagree
Ids: product.device_classes includes tv and watch; product.platforms has no tv or wearable values.
Fix: Align them (see 43).

### 67. LOW: The catalog has no "applies to self-hosted operators vs vendor" marking on legal items beyond conditions
Ids: e.g. R1-G5-036/037, area_privacy_legal.legal_role_scope, CR-UGC-010/013/014 (`not product.deployment_model = 'self_hosted_by_customer'`).
Fix: Add a `duty_holder: vendor | operator | both` field on legal slots and rules, rather than encoding it in each condition.

### 68. LOW: data_field.personal_data is single-valued
Ids: data_field.personal_data (enum).
What's wrong: One field can be both contact and identifying, and a free-text JSON field can hold several classes (the Cal.com note). Export, erasure and log masking go by the broadest class.
Fix: Make it enum_list, or add `max_sensitivity`.

### 69. LOW: user_role "owned_by -> user_role" mixes users and roles
Ids: link type owned_by (data_entity -> user_role | data_entity); XL-085, XL-086.
What's wrong: Records are owned by a *user* who holds a role, not by a role. Read rules and isolation checks need "owner = the acting user" vs "anyone with the role".
Fix: Add a link attribute, or data_entity.ownership_model values (`owning_user`, `owning_tenant`, `role_shared`), and use them in XL-065/XL-085.

### 70. LOW: The journey step link can't point at background jobs or voice turns
Ids: link type `step` (journey -> screen | action | notification). g6's proposal included background_job.
Fix: Allow background_job (and the dialog_turn from finding 41) as steps. Update XL-172 transitions.

### 71. LOW: The seed hides source license problems
Ids: VOLERE16 (77 uses; "use requires the Volere acknowledgement"), ISO-29148 and ISO25010 (paywalled; "clause titles only"), WITHALL (sample pages).
What's wrong: Slot wording drawn from copyrighted templates may need attribution in a shipped product. Paywalled standards were verified by title only.
Fix: Add `use_terms` and `verified_depth: title_only | full_text` to sources, and add attribution to generated docs where needed.

### 72. LOW: The money check keys only on data_field.type = 'money'
Ids: v_xl_064.
What's wrong: Credits, points and stored value as integers (usage_credits, stored_value kinds) aren't covered.
Fix: Add a field flag `is_balance_or_money` (or r1_g5's `limited_counter`) and key the idempotency check on it.

### 73. LOW: Areas cannot be partly not needed
Ids: plan_node.not_needed (whole node), XL-028.
What's wrong: A plan either has area_support or marks the whole area not needed. Users then mark slots one at a time (finding 8 load).
Fix: Add `not_needed` groups within areas (e.g. area_reliability: incident process) driven by profile.

### 74. LOW: In-app purchase rules don't cover all digital kinds
Ids: CR-PAY-014 (payments_one_time), CR-SUB-016 (subscriptions); missing in_app_purchase, usage_credits, stored_value, gift_purchases, content_paywall.
Fix: Use an any-of trigger (finding 55) across all digital-sale kinds.

### 75. LOW: area_web_presence.agent_tools and llms_txt are default_accept with no standard
Ids: area_web_presence.agent_tools, area_web_presence.llms_txt.
What's wrong: Both are speculative and not standardised. Defaulting them invites work that may have no value.
Fix: Default to false, mark them `basis: practice` with an explicit "emerging" tag, and keep them out of the bulk-review list.

### 76. LOW: Duplicate ask for the security contact
Ids: area_security.security_contact (draft), area_security.vuln_disclosure_policy (url), area_security.security_txt (bool), area_privacy_legal.privacy_contact.
What's wrong: Three slots describe one contact path.
Fix: Make security_txt and the disclosure page derive from security_contact.

### 77. LOW: action.http_method enum lacks HEAD and OPTIONS, and GraphQL and RPC have no method
Ids: action.http_method (derive; GET, POST, PUT, PATCH, DELETE); CR-DATA-027 condition `action.http_method != 'GET'`.
What's wrong: Under the NULL rule, a graphql_operation with no method never matches `!= 'GET'`, so GraphQL mutations over cookie sessions get no CSRF rule.
Fix: Key CSRF on `action.operation in [create, update, delete, …]`, or add `not filled(action.http_method)`.

### 78. LOW: check_plan.py counts at most one firing per rule
Ids: check_plan.py (`break  # one firing per rule is enough for counting`).
What's wrong: A rule that should be met for each of 20 entities reports as one item. Per-node gaps after the first are invisible.
Fix: Evaluate every firing node and report per node (needed anyway once finding 1 is fixed).

---

## Suggested order of work
1. Engine and schema correctness: findings 1, 4, 7, 10, 22, 2.
2. Determinism: 6 (derive formulas), 24 (conditional defaults), 11 and 19 (jurisdiction flags).
3. De-duplication: 3, 14, 15, 20, 26, 57.
4. Load: 8 and 9 (inheritance, profiles, ask the trigger facts).
5. Versioning before the first freeze: 5, 50, 58.
6. Content: 12, 13, 16, 17, 18, then the app-type profiles 37-42, then citations 31-35.
