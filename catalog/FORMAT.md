# onplan requirements database: authoring format (v2; see "Current format" at the end)

The catalog is a typed graph, like requirements traceability tools (DOORS, Jama, Polarion):
typed nodes with required slots, a containment tree people read, and typed links a program checks
(requirement -> design -> build -> check). Every slot and rule is hand-reviewed and frozen per version.
At plan time the AI only FILLS slots. It never adds or removes slots.

Each author writes ONE YAML file in /mnt/project-files/onplan-requirements/build/fragments/.
A script merges all fragments, validates references, and generates catalog.md, catalog.yaml and SQL.

## Fixed ids (do not invent new node types or link types; propose them in `proposals:` instead)

### Node types (`node_types`)
Per-item (many per plan):
- `product` (root, exactly one): the idea itself.
- `user_role`: a kind of user (visitor, member, admin, owner, support agent, API client...).
- `feature`: a capability; has a `kind` from feature_kinds (or `custom`).
- `screen`: a page/view/dialog the user sees (web, mobile or CLI command output).
- `data_entity`: a stored record type (User, Order, Post).
- `data_field`: one field of an entity.
- `action`: a server operation / API endpoint / server action / CLI command, incl. inbound webhooks.
- `integration`: a third-party service or API the app calls or is called by.
- `notification`: an email, SMS, push or in-app message the app sends.
- `background_job`: scheduled or queued work with no user waiting.
- `ai_feature`: a feature that calls an AI model.
- `milestone`: a unit of build work that delivers nodes.
- `check`: a runnable verification attached to a milestone or node.

App-wide areas (exactly one each per plan, or marked not needed as a whole):
- `area_hosting` (hosting, deploy, environments, config, domains)
- `area_observability` (logs, metrics, traces, alerts, uptime)
- `area_reliability` (SLOs, backups, restore, DR, failure modes)
- `area_performance` (budgets, capacity, load)
- `area_security` (app-wide security baseline: headers, TLS, secrets, dependencies, disclosure)
- `area_privacy_legal` (privacy notice, terms, rights handling, retention, consent, laws that apply)
- `area_accessibility` (target level, testing, statement)
- `area_i18n` (languages, locales, time zones, currencies)
- `area_admin` (operator console, support tools, audit, feature flags)
- `area_billing` (pricing, plans, payments provider, tax, invoices) - conditional on paid product
- `area_email_delivery` (sender domain, provider, SPF/DKIM/DMARC, bounces) - conditional on sending email
- `area_mobile_release` (stores, versions, review, updates) - conditional on native app
- `area_web_presence` (SEO, metadata, trust pages, analytics consent) - conditional on public web
- `area_support` (help, contact, status page, docs)
- `area_quality` (test strategy, CI, environments for testing, code review)
- `area_analytics` (product analytics events, dashboards) - conditional

### Link types (`link_types`), from -> to
- `contains` (any parent -> child; the tree)
- `navigates_to` (screen -> screen)
- `entry_point` (screen -> screen|notification|feature: how the user arrives) (inverse helper)
- `shows` (screen -> data_entity|data_field)
- `calls` (screen -> action)
- `reads` (action|background_job|ai_feature -> data_entity|data_field)
- `writes` (action|background_job|ai_feature -> data_entity|data_field)
- `allowed_for` (action|screen -> user_role)
- `owned_by` (data_entity -> user_role|data_entity) (who owns a record)
- `references` (data_field -> data_entity) (foreign key)
- `uses` (feature|action|background_job|ai_feature -> integration)
- `sends` (action|background_job -> notification)
- `links_to` (notification -> screen)
- `triggers` (action -> background_job|notification)
- `implies` (any -> any; companion created by a rule)
- `delivers` (milestone -> any design node)
- `verifies` (check -> milestone|any design node)
- `depends_on` (milestone -> milestone)

## Feature kinds (`feature_kinds`) seed list
sign_up, sign_in_password, sign_in_magic_link, sign_in_oauth, sign_in_passkey, mfa, password_reset,
email_verification, sign_out, session_management, account_settings, email_change, account_deletion,
data_export, profile, teams_orgs, invitations, roles_permissions, user_generated_content, comments,
content_moderation, reporting_abuse, blocking_users, search, file_upload, media_processing,
notifications_center, messaging_chat, realtime_updates, payments_one_time, subscriptions, refunds,
invoicing, marketplace_payouts, checkout_cart, inventory, shipping, scheduling_booking, calendar_sync,
maps_location, public_api, api_keys, outbound_webhooks, inbound_webhooks, import_csv, export_reports,
dashboard_analytics, audit_log, admin_console, feature_flags, onboarding, help_support,
email_campaigns, sms_messaging, push_notifications, ai_chat_assistant, ai_generation, ai_agent_tools,
federation, offline_sync, cli_tool, custom
Add kinds you need in your fragment with a citation or `basis: practice`.

## Fragment layout

```yaml
author: <group name>
sources:            # every source you cite; merged by id
  - id: ASVS5
    name: OWASP Application Security Verification Standard
    version: "5.0.0"
    publisher: OWASP
    kind: standard        # standard | law | regulation | platform_policy | vendor_doc | practice_guide | dataset | spec
    url: https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en
    license: CC BY-SA 4.0  # if known
    retrieved: 2026-12-22
feature_kinds:      # only NEW kinds beyond the seed list
  - id: ...
    name: ...
    description: ...
slots:
  - id: screen.empty_state          # <node_type>.<snake_key>, unique
    node_type: screen
    name: Empty state
    question: What does this screen show before there is any data?   # plain words, asked of the user
    guidance: One sentence an agent can act on; say what a good answer contains.
    value_type: text            # text | enum | enum_list | bool | number | duration | ref | ref_list | url | json
    enum_values: [..]           # for enum / enum_list
    ref_type: user_role         # for ref / ref_list
    applies_when: always        # always, or a condition (see Conditions)
    not_needed_allowed: true    # may the user answer "Not needed"?
    default_policy: ask         # ask | default_accept (sensible default shown pre-filled, user confirms in bulk) | derive (computed from other slots/links)
    default_value: ...          # when default_accept
    check_hint: How a test or reviewer verifies the built app meets this value.
    basis: source               # source | practice (practice = common practice, no formal source; Tim judges)
    citations:
      - {source: NNG, section: "Designing Empty States in Complex Applications", note: optional}
companion_rules:
  - id: CR-AUTH-001
    name: Password sign-in needs password reset
    when:                        # trigger
      node_type: feature
      kind: sign_in_password     # optional
      condition: optional condition string
    requires:                    # what must exist
      node_type: feature
      kind: password_reset
      # or slot: area_security.vuln_disclosure  (a slot that must be filled, not 'not needed')
    question: Users who forget their password need a way back in. How will they reset it?
    severity: must              # must (standard says so) | should (strong practice) | legal_conditional (only when the law applies to this plan; never legal advice)
    chain_from: CR-...           # optional: parent rule in a chain (reset -> reset email -> email provider -> sender domain)
    basis: source
    citations: [{source: ASVS5, section: V6.4.3}]
crosslink_rules:                # checks a program runs on the plan graph, no AI
  - id: XL-001
    name: Every screen is reachable
    description: Every screen except entry screens has at least one incoming navigates_to or entry_point link.
    applies_to: screen
    query_hint: plain description of the graph query
    severity: error              # error | warning
    basis: source
    citations: [...]
proposals:                       # things you think the fixed lists are missing (new node type, link type)
  - what: ...
    why: ...
    citations: [...]
```

## Conditions (applies_when / condition)
A small expression language over the plan, checkable by a program:
- `always`
- `product.platforms has 'ios'`  (slot value contains)
- `data_field.personal_data != 'none'`
- `feature.kind = 'subscriptions'`
- `exists feature.kind = 'sign_in_password'`  (anywhere in the plan)
- `exists node_type = 'ai_feature'`
- combine with ` and `, ` or `, parentheses.
Use only slot ids that exist (yours or the seed slots in other fragments; if unsure, reference node types and kinds only).

## Rules for writing slots
1. One fact per slot. If a slot needs "and", split it.
2. The answer must be checkable: a value, a list, a choice, a reference, or a sentence a test can verify.
3. Plain words in `question`. No jargon without a gloss.
4. Cite the specific section. If no formal source, `basis: practice` with no citations, or cite a credible guide.
5. Prefer `default_accept` for slots where 90% of apps take the same answer (keeps the question count low).
6. Legal items are conditional (`applies_when`) and severity `legal_conditional`; wording never claims legal advice.
7. Do not copy long text from sources; paraphrase in one line.
8. Use only source ids that appear in your `sources:` list (you may reuse ids from the research files).

## Research files (already gathered, read these; cite their ids and sections)
/mnt/project-files/onplan-requirements/research/
- security.md, privacy-legal.md, payments-integrations.md, quality-ops-a11y.md,
  public-repos.md, laws-ops.md, ai-agents.md


## Current format (v2, after rounds 1-3). This section wins where it differs from the older text above.

Generated from the merged catalog; regenerate the lists with `tools/merge.py` and copy them here when ids change.


### Node types (36)

- `product` (singleton, requirement): The idea: purpose, users, scope, constraints, and the trigger facts that switch conditional rules on.
- `user_role` (per_item, requirement): A kind of user or client (visitor, member, admin, API client).
- `feature` (per_item, requirement): A capability, typed by feature kind; holds acceptance criteria.
- `journey` (per_item, requirement): An end-to-end path one role takes through the app, as ordered steps; used by walkthrough checks.
- `screen` (per_item, design): A page, view, dialog or CLI output the user sees.
- `data_entity` (per_item, design): A stored record type.
- `data_field` (per_item, design): One field of an entity.
- `action` (per_item, design): A server operation: API endpoint, server action, CLI command or inbound webhook.
- `event_type` (per_item, design): A named event the app emits or consumes (webhook event, realtime topic, domain event).
- `data_source` (per_item, design): An external database or data store that users or tenants connect and the app queries on their behalf (BI tools, sync tools). Added round 1 (Metabase test).
- `config_setting` (per_item, design): A runtime setting an operator or tenant admin can change that alters behaviour or security (e.g. login required, approval of new users). Added round 1 (Discourse test).
- `client_app` (per_item, design): A program the app ships to run on someone else's device or server: mobile app, desktop app, CLI binary, browser extension, SDK, self-hosted server package. Added round 1 (Immich, gh, Svix tests).
- `service_component` (per_item, design): A separately deployed part of the system: web server, worker, ML service, realtime server, queue, database. Added round 1 (Immich, Zulip tests).
- `integration` (per_item, design): A third-party service the app calls or is called by.
- `notification` (per_item, design): An email, SMS, push or in-app message.
- `background_job` (per_item, design): Scheduled or queued work with no user waiting.
- `ai_feature` (per_item, design): A feature that calls an AI model.
- `area_hosting` (singleton, design): 
- `area_observability` (singleton, design): 
- `area_reliability` (singleton, design): 
- `area_performance` (singleton, design): 
- `area_security` (singleton, design): 
- `area_privacy_legal` (singleton, design): 
- `area_accessibility` (singleton, design): 
- `area_i18n` (singleton, design): 
- `area_admin` (singleton, design): 
- `area_billing` (singleton, design): 
- `area_email_delivery` (singleton, design): 
- `area_mobile_release` (singleton, design): 
- `area_web_presence` (singleton, design): 
- `area_support` (singleton, design): 
- `area_quality` (singleton, design): 
- `area_analytics` (singleton, design): 
- `area_distribution` (singleton, design): Software that others install and run: release channels, versioning and upgrade contract, signing and provenance, update checks, telemetry to the vendor, first-run setup, supported versions, security advisories. Added round 1 (Mastodon, Immich, Discourse, Medusa, gh tests).
- `milestone` (per_item, build): A unit of build work that delivers design nodes.
- `check` (per_item, verify): A runnable verification of a milestone or node.

### Link types (40), from -> to

- `contains`: *any -> *any
- `navigates_to`: screen -> screen
- `entry_point`: screen, notification, feature, journey -> screen
- `shows`: screen -> data_entity, data_field
- `calls`: screen, background_job, ai_feature, integration, action -> action
- `reads`: action, background_job, ai_feature -> data_entity, data_field
- `writes`: action, background_job, ai_feature -> data_entity, data_field
- `allowed_for`: action, screen, feature -> user_role
- `owned_by`: data_entity -> user_role, data_entity
- `references`: data_field -> data_entity
- `uses`: feature, action, background_job, ai_feature, notification -> integration
- `delivered_by`: notification -> integration
- `sends`: action, background_job -> notification
- `addressed_to`: notification -> user_role
- `links_to`: notification -> screen
- `triggers`: action, event_type -> background_job, notification
- `emits`: action, background_job -> event_type
- `subscribes_to`: integration, background_job, action -> event_type
- `invokes`: action, background_job -> ai_feature
- `exposes_tool`: ai_feature -> action
- `exports`: feature, action, background_job -> data_entity
- `erases`: feature, action, background_job -> data_entity
- `depends_on`: milestone, feature -> milestone, feature
- `conflicts_with`: feature -> feature
- `performed_by`: journey -> user_role
- `step`: journey -> screen, action, notification (ordered, uses seq)
- `implies`: *any -> *any
- `delivers`: milestone -> *design
- `verifies`: check -> *any
- `enforces`: action, background_job, notification, ai_feature, screen -> data_entity
- `derived_from`: data_entity, data_field -> data_entity, data_field
- `returns`: action -> data_field
- `scoped_by`: data_entity -> data_entity
- `gated_by`: action, screen, feature -> feature, config_setting
- `configured_by`: *design -> config_setting
- `listens_to`: screen, client_app, integration, background_job -> event_type
- `delivered_to`: event_type -> user_role
- `compensates`: action, background_job -> action, background_job
- `runs_on`: action, background_job, ai_feature, screen -> service_component, client_app
- `connects_to`: feature, action, background_job, ai_feature -> data_source

### Slot fields
Required: `id` (node_type.key), `name`, `question`, `guidance`, `value_type`, `applies_when`, `default_policy`, `not_needed_allowed`, `check_hint`, `basis` (source|practice), `citations`, `group`, `review_group`.
Optional:
- `default_value`; `defaults: [{when, value}]` (first match wins; used by default_accept, derive and draft slots).
- `derive_rules: [{value, when}]` (enum_list: union of all matches; other types: first match) and `derive_fallback` (a value, or `ask` to make it a question when nothing matches).
- `inherits_from: other_slot_id` (when unfilled, copy the value from the same node, the singleton product/area node, or the nearest ancestor of that type; only when value types match). Pairs whose types differ use `derived_from` (documentation only).
- `not_needed_allowed_when: <condition>` ("not needed" is refused on a node where this is false).
- `enum_values`, `enum_labels`, `ref_type`, `duty_holder`, `build_owner`, `tags`, `bulk_review`, `default_is_template`, `note`.

### Default policies
- `ask`: a real decision only the user can make (counts as a question).
- `draft`: the AI drafts a value and the user reviews it in bulk (not a question).
- `default_accept`: a default most apps take; shown for bulk review.
- `derive`: computed from other answers by `derive_rules`; never asked unless `derive_fallback: ask` and nothing matched.

### Conditions (full grammar, tools/cond.py)
`always`; `path = v`, `!=`, `<`, `<=`, `>`, `>=`; `path has v` / `contains`; `path in [a, b]`; `exists <condition>` (any node in the plan);
`filled(path)` or `path filled`; a bare path is a truthy test; `not`, `and`, `or`, parentheses (mixing and/or without parentheses is flagged).
Reserved keys: `feature.kind` (the feature kind), `<type>.not_needed`, `node_type`.
An unset or "not needed" value never matches any comparison (like SQL NULL), so `x != 'a'` is false when x is unset.
Paths on another per-item type mean "any node of that type"; paths on product or an area read that single node.

### Fix files
Changes after a fragment is written go in `fixes*.yaml` (applied in filename order): `op: set | drop | add | replace_in_conditions`,
`path` (e.g. `slot.feature.reversibility.applies_when`), `value`, `reason`. `enum_values` are unioned, never shrunk; `default_value: null` removes it;
`derive_rules_append.<tag>` appends derive rules after all fixes; drops may set `alias_of` so old ids keep resolving. Two files in the same round setting the same field is an error.

### Companion and cross-link rules
Companion: `when: {node_type, kind?, condition}`, `requires: {slot | node_type + kind? + link + direction}`, `severity`, `chain` (optional next rule), citations.
Cross-link: a check over links and slots that a program runs; each one is implemented as a SQL view (`db/checks.sql`, `db/checks_more.sql`) listed in `crosslink_rule.implemented_in`.

