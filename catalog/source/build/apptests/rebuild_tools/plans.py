"""Seed plans for the rebuild test. Only catalog terms. src: one_liner | obvious | planner."""
from engine import Plan, EMAIL_PROVIDER  # noqa

GLOBAL_LAWS = ["gdpr", "uk_gdpr", "caloppa", "ccpa_cpra", "us_breach_notification"]


def laws(ugc=False, marketing=False, subs=False, digital_eu=False, ai=False, sms=False, ecommerce=False):
    L = list(GLOBAL_LAWS)
    if ugc: L += ["dsa", "uk_osa", "dmca_safe_harbor"]
    if marketing: L += ["can_spam"]
    if subs: L += ["ca_auto_renewal"]
    if digital_eu: L += ["eu_vat_oss"]
    if ai: L += ["eu_ai_act"]
    if sms: L += ["tcpa"]
    if ecommerce: L += ["eaa"]
    return L


def common(p, console="built_in_admin_pages", analytics="none", **law_kw):
    p.add("area_privacy_legal", "area_privacy_legal", src="planner", laws_that_apply=laws(**law_kw))
    p.add("area_hosting", "area_hosting", src="planner", user_regions=["global"])
    p.add("area_i18n", "area_i18n", src="planner", launch_languages="en")
    p.add("area_admin", "area_admin", src="planner", console_scope=console)
    p.add("area_analytics", "area_analytics", src="planner", tool=analytics)


def user_entity(p, tenant=False, password=True):
    p.add("data_entity", "User", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned",
          tenant_scope="row_scoped_tenant_id" if tenant else "not_tenant_scoped", retention_period="until account deletion")
    p.add("data_field", "User.email", src="planner", type="email", personal_data="contact")
    if password:
        p.add("data_field", "User.password_hash", src="planner", type="password_hash", personal_data="authenticating")


def email_provider(p):
    p.add("integration", "Email sending provider", src="planner", **EMAIL_PROVIDER)
    p.add("action", "Email provider webhook (bounces)", src="planner", kind="inbound_webhook", operation="command",
          exposure="webhook_receiver", authentication="webhook_signature")


# ---------------------------------------------------------------- 1 discourse
def discourse(p):
    p.product(platforms=["web"], audience=["consumer"], regions_served=["global"], has_accounts=True,
              account_required_for_core="optional_sign_in", tenancy_model="single_user_accounts",
              hosts_user_content=True, user_content_visibility="public_internet", sends_email=True,
              public_web_pages=True, paid=False, min_user_age=18, child_directed="no", realtime=False,
              has_ai_features=False, has_public_api=False, deployment_model="hosted_saas")
    common(p, ugc=True)
    p.role("Visitor", "anonymous_visitor")
    p.role("Member", "end_user")
    p.role("Moderator", "moderator")
    p.role("Site admin", "platform_operator_admin")
    p.feat("Sign up", "sign_up", signup_methods=["email_password"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Topics and posts", "user_generated_content")
    p.feat("Replies", "comments", src="obvious")
    p.feat("Communities / categories", "custom", custom_description="content taxonomy: categories that group topics")
    p.feat("Trust levels", "custom", custom_description="automatic permission tiers earned by activity")
    p.feat("Moderation", "content_moderation")
    p.feat("Search", "search", src="obvious")
    p.feat("Notifications", "notifications_center", src="obvious")
    p.feat("Email digests", "custom", custom_description="periodic summary email of activity")
    p.feat("Profiles", "profile", src="obvious")
    p.feat("Admin console", "admin_console", src="obvious")
    user_entity(p)
    p.add("data_entity", "Topic", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until author deletes")
    p.add("data_entity", "Post", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until author deletes")
    p.add("data_field", "Post.body", src="planner", type="markdown", personal_data="communication")
    p.add("data_entity", "Category", src="planner", kind="configuration", contains_personal_data=False, ownership_model="system_owned")
    p.add("data_entity", "Trust level / user stats", src="planner", kind="living", contains_personal_data=True, ownership_model="system_owned", retention_period="until account deletion")
    p.add("data_entity", "Flag (report)", src="planner", kind="transaction", contains_personal_data=True, ownership_model="system_owned", retention_period="2 years")
    p.add("data_entity", "Notification", src="planner", kind="chronicle", contains_personal_data=True, ownership_model="user_owned", retention_period="90 days")
    email_provider(p)
    p.add("notification", "Email digest", src="one_liner", channel="email", purpose_class="digest")
    p.add("notification", "Reply / mention notification", src="obvious", by="CR-FK-001", channel="in_app", purpose_class="transactional")
    p.add("notification", "Reply / mention email", src="obvious", channel="email", purpose_class="transactional")
    p.add("background_job", "Digest builder (scheduled)", src="planner", job_kind="notification_send", trigger_type="cron_schedule")
    p.add("background_job", "Trust level promotion job", src="planner", job_kind="other", trigger_type="cron_schedule")
    p.add("background_job", "Search indexing", src="planner", job_kind="search_indexing", trigger_type="queue_event")
    for s, k in [("Home / latest topics", "list"), ("Category page", "list"), ("Topic page", "detail"), ("New topic composer", "form"),
                 ("Search results", "search_results"), ("User profile", "detail"), ("Notifications", "list"),
                 ("Moderation / review queue", "list"), ("Admin settings", "settings"), ("Sign in", "auth"), ("Sign up", "auth"),
                 ("Account preferences (incl. digest frequency)", "settings")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Trust levels: no feature kind or role mechanism for permissions earned automatically by activity (reputation tiers); custom loses companions (abuse limits per tier, promotion/demotion job, audit).")
    p.gap("Email digest: no feature kind; purpose_class=digest exists on notification but no rule requires a scheduled batching job, a per-user frequency setting, or 'skip if user active recently'.")
    p.gap("Communities/categories (content taxonomy, per-category permissions) has no kind; custom.")
    p.gap("Moderator role is not in CR-G1-AUTH-030 privileged list, so moderators get no MFA requirement despite delete/suspend powers.")
    p.gap("No rule links content_moderation to a moderator user_role or a moderation queue screen (area_admin.moderation_queue is only a slot).")


# ---------------------------------------------------------------- 2 ghost
def ghost(p):
    p.product(platforms=["web"], audience=["consumer"], regions_served=["global"], has_accounts=True,
              account_required_for_core="optional_sign_in", tenancy_model="single_user_accounts",
              hosts_user_content=True, user_content_visibility="public_internet", sends_email=True,
              sends_marketing_messages=True, public_web_pages=True, paid=True, monetization=["subscription"],
              has_free_trial_or_auto_renewal=True, min_user_age=18, child_directed="no", has_ai_features=False,
              deployment_model="hosted_saas")
    common(p, ugc=True, marketing=True, subs=True, digital_eu=True)
    p.add("area_billing", "area_billing", src="planner", checkout_method="hosted_redirect", free_trial="none")
    p.role("Reader (visitor)", "anonymous_visitor")
    p.role("Free member", "end_user")
    p.role("Paid member", "end_user", src="one_liner", provisioning_method=["purchase_upgrade"])
    p.role("Writer", "tenant_member", src="one_liner", provisioning_method=["invitation"])
    p.role("Editor", "tenant_admin", src="planner")
    p.role("Publication owner", "tenant_owner", src="planner")
    p.feat("Member sign up", "sign_up", signup_methods=["email_magic_link"])
    p.feat("Member sign in (magic link)", "sign_in_magic_link", src="planner")
    p.feat("Staff sign in", "sign_in_password", src="planner")
    p.feat("Write and publish posts", "user_generated_content")
    p.feat("Newsletter sending", "email_campaigns", src="one_liner")
    p.feat("Paid memberships", "subscriptions")
    p.feat("Free vs paid content access (paywall)", "custom", custom_description="content gated by membership tier")
    p.feat("Staff roles", "roles_permissions", src="planner")
    p.feat("Invite writers", "invitations", src="planner", invite_method=["email_invite"])
    p.feat("Author pages", "profile", src="obvious")
    user_entity(p)
    p.add("data_entity", "Member", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until unsubscribed/deleted")
    p.add("data_entity", "Post", src="planner", kind="living", contains_personal_data=False, ownership_model="tenant_owned")
    p.add("data_field", "Post.body", src="planner", type="rich_text", personal_data="none")
    p.add("data_entity", "Membership tier / price", src="planner", kind="configuration", ownership_model="system_owned")
    p.add("data_field", "Tier.price", src="planner", type="money", personal_data="none")
    p.add("data_entity", "Subscription", src="planner", kind="transaction", contains_personal_data=True, ownership_model="user_owned", retention_period="7 years (tax)")
    p.add("data_entity", "Newsletter / email send", src="planner", kind="chronicle", contains_personal_data=False, ownership_model="system_owned")
    p.add("data_entity", "Newsletter subscription (consent)", src="planner", kind="chronicle", contains_personal_data=True, ownership_model="user_owned", retention_period="life of membership", lawful_basis=["consent"])
    email_provider(p)
    p.add("integration", "Payment provider", src="planner", category="payments", direction="both", auth_method="api_key",
          personal_data_sent="personal", critical_path="critical", provider_webhooks=True, account_scope="app_account")
    p.add("action", "Payment provider webhook", src="planner", kind="inbound_webhook", operation="command", exposure="webhook_receiver", authentication="webhook_signature")
    p.add("notification", "Newsletter issue email", src="one_liner", by="CR-FK-003", channel="email", purpose_class="relationship_update")
    p.add("notification", "Welcome / signup confirmation", src="planner", channel="email", purpose_class="transactional")
    p.add("notification", "Subscription receipt / confirmation", src="planner", channel="email", purpose_class="transactional")
    p.add("notification", "Failed payment notice", src="planner", channel="email", purpose_class="transactional")
    p.add("notification", "Renewal reminder", src="planner", channel="email", purpose_class="transactional")
    p.add("background_job", "Newsletter bulk send", src="planner", by="CR-FK-004", job_kind="notification_send", trigger_type="queue_event")
    p.add("background_job", "Billing reconciliation", src="planner", job_kind="billing_reconciliation", trigger_type="cron_schedule")
    for s, k in [("Public home / post index", "landing_marketing"), ("Post page (with paywall)", "detail"), ("Pricing / tiers (portal)", "landing_marketing"),
                 ("Member sign up / sign in", "auth"), ("Member account (billing, newsletters)", "settings"), ("Editor (post composer)", "form"),
                 ("Posts list (staff)", "list"), ("Members list (staff)", "list"), ("Newsletter settings", "settings"), ("Tiers & pricing settings", "settings"),
                 ("Staff management", "settings"), ("Author page", "detail")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Newsletter (content email to opted-in subscribers) has no kind; email_campaigns is framed as marketing, so the newsletter gets marketing-only rules (postal address, CAN-SPAM) and no rule for per-post send scheduling, segment by tier, or email-vs-web versions.")
    p.gap("Paywall / content gating by tier has no kind; only area_billing.entitlements and feature.plan_gating (feature-level, not content-level).")
    p.gap("Publishing workflow (draft/scheduled/published, scheduled publish job, preview) has no kind; user_generated_content assumes end-user posts and pulls abuse/report/block companions that make little sense for staff writers.")
    p.gap("Paid member vs free member is a plan/entitlement, not a role kind; user_role.kind has no subscriber/member tier.")
    p.gap("SEO/RSS/sitemap for a publication only via area_web_presence slots; no rule ties public posts to sitemap/feeds.")


# ---------------------------------------------------------------- 3 calcom
def calcom(p):
    p.product(platforms=["web"], audience=["b2b_smb", "consumer"], regions_served=["global"], has_accounts=True,
              account_required_for_core="required_for_core_features", tenancy_model="shared_teams_or_orgs",
              hosts_user_content=False, sends_email=True, public_web_pages=True, paid=True, monetization=["one_time_purchase"],
              min_user_age=18, child_directed="no", has_ai_features=False, deployment_model="hosted_saas")
    common(p)
    p.add("area_billing", "area_billing", src="planner", checkout_method="hosted_redirect")
    p.role("Booker (visitor)", "anonymous_visitor")
    p.role("Host", "end_user")
    p.role("Team owner", "tenant_owner")
    p.role("Team admin", "tenant_admin")
    p.role("Team member", "tenant_member")
    p.feat("Sign up", "sign_up", signup_methods=["email_password", "oauth_google"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Sign in with Google", "sign_in_oauth", src="planner")
    p.feat("Booking links and booking", "scheduling_booking")
    p.feat("Calendar connection", "calendar_sync")
    p.feat("Paid bookings", "payments_one_time")
    p.feat("Host connects own payment account", "connected_accounts", src="planner")
    p.feat("Teams", "teams_orgs")
    p.feat("Availability / working hours", "custom", src="obvious", custom_description="recurring availability rules per host")
    p.feat("Team booking (round robin / collective)", "custom", src="obvious", custom_description="assign a booking across team members")
    user_entity(p, tenant=True)
    p.add("data_entity", "Event type (booking link)", src="planner", kind="configuration", ownership_model="user_owned", tenant_scope="row_scoped_tenant_id")
    p.add("data_field", "EventType.price", src="planner", type="money", personal_data="none")
    p.add("data_entity", "Availability schedule", src="planner", kind="configuration", ownership_model="user_owned")
    p.add("data_entity", "Booking", src="planner", kind="transaction", contains_personal_data=True, ownership_model="shared_between_users", retention_period="2 years", tenant_scope="row_scoped_tenant_id")
    p.add("data_field", "Booking.attendee_email", src="planner", type="email", personal_data="contact")
    p.add("data_field", "Booking.start", src="planner", type="datetime", personal_data="behavioural")
    p.add("data_entity", "Calendar credential", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until disconnected", classification="restricted")
    p.add("data_field", "CalendarCredential.refresh_token", src="planner", type="secret_token", personal_data="authenticating")
    p.add("data_entity", "Payment", src="planner", kind="transaction", contains_personal_data=True, ownership_model="shared_between_users", retention_period="7 years")
    p.add("data_entity", "Team / membership", src="planner", kind="living", contains_personal_data=True, ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id", retention_period="until team deleted")
    email_provider(p)
    p.add("integration", "Google Calendar", src="planner", by="CR-FK-011", **{**dict(category="calendar", direction="both", auth_method="oauth2_authorization_code_pkce", account_scope="per_user_connected", personal_data_sent="personal", critical_path="critical", provider_webhooks=True)})
    p.add("integration", "Microsoft 365 calendar", src="planner", by="CR-FK-011", category="calendar", direction="both", auth_method="oauth2_authorization_code_pkce", account_scope="per_user_connected", personal_data_sent="personal", critical_path="critical", provider_webhooks=True)
    p.add("integration", "Payment provider (host-connected accounts)", src="planner", by="CR-FK-022", category="payments", direction="both", auth_method="oauth2_authorization_code_pkce",
          account_scope="per_user_connected", personal_data_sent="personal", critical_path="critical", provider_webhooks=True)
    p.add("integration", "Google sign-in", src="planner", by="CR-G1-AUTH-026", category="auth_identity", direction="outbound", auth_method="oauth2_authorization_code_pkce", account_scope="app_account", personal_data_sent="personal", critical_path="critical")
    p.add("action", "Calendar push webhook", src="planner", kind="inbound_webhook", operation="command", exposure="webhook_receiver", authentication="webhook_signature")
    p.add("action", "Payment webhook", src="planner", kind="inbound_webhook", operation="command", exposure="webhook_receiver", authentication="webhook_signature")
    p.add("action", "Create booking", src="planner", kind="http_endpoint", operation="create", exposure="internal_ui_only", authentication="none_public")
    p.add("notification", "Booking confirmation (attendee + host)", src="planner", by="CR-FK-009", channel="email", purpose_class="transactional")
    p.add("notification", "Booking reminder", src="planner", by="CR-FK-009", channel="email", purpose_class="transactional")
    p.add("notification", "Booking cancelled / rescheduled", src="planner", channel="email", purpose_class="transactional", link_token="per_booking_manage_token")
    p.add("notification", "Payment receipt", src="planner", channel="email", purpose_class="transactional")
    for s, k in [("Public booking page", "landing_marketing"), ("Slot picker", "form"), ("Booking confirmed", "confirmation"), ("Manage booking (reschedule/cancel)", "form"),
                 ("Event types list", "list"), ("Event type editor", "form"), ("Availability editor", "form"), ("Bookings list", "list"),
                 ("Connected calendars / apps", "settings"), ("Team settings & members", "settings"), ("Payment settings", "settings"), ("Sign in / Sign up", "auth")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Paid bookings where money goes to the host (not the platform) has no clean expression: marketplace_payouts implies platform-held funds; connected_accounts is generic OAuth. No slot for 'who is merchant of record'.")
    p.gap("Availability rules (working hours, buffers, minimum notice, date overrides) and team assignment (round robin/collective) have no kind; scheduling_booking has no slot list of its own beyond rules (concurrency, notifications, reminder job).")
    p.gap("No rule: anonymous booker writes a record (public create) -> booking spam/abuse limits and attendee email verification; only generic action.public_reason and rate_limit.")
    p.gap("Video-meeting links and calendar invite (ICS) attachment not expressible as a part; ICS email is a notification detail.")


# ---------------------------------------------------------------- 4 mastodon
def mastodon(p):
    p.product(platforms=["web"], audience=["consumer"], regions_served=["global"], has_accounts=True,
              account_required_for_core="optional_sign_in", tenancy_model="single_user_accounts",
              hosts_user_content=True, user_content_visibility="public_internet", sends_email=True,
              public_web_pages=True, paid=False, min_user_age=18, child_directed="no", has_ai_features=False,
              deployment_model="self_hosted_by_customer", context_external_systems=["other federated servers"])
    common(p, ugc=True)
    p.role("Visitor", "anonymous_visitor")
    p.role("User", "end_user")
    p.role("Moderator", "moderator")
    p.role("Server admin", "platform_operator_admin")
    p.role("Remote server", "service_account", src="one_liner")
    p.feat("Sign up", "sign_up", signup_methods=["email_password"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Short posts", "user_generated_content")
    p.feat("Replies", "comments", src="obvious")
    p.feat("Federation with other servers", "federation")
    p.feat("Follow accounts and home timeline", "custom", src="obvious", custom_description="social graph and feed")
    p.feat("Profiles", "profile", src="obvious")
    p.feat("Notifications (mentions, follows)", "notifications_center", src="obvious")
    p.feat("Moderation", "content_moderation", src="obvious")
    p.feat("Admin console", "admin_console", src="obvious")
    user_entity(p)
    p.add("data_entity", "Account (local + remote actors)", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until deletion; remote cached")
    p.add("data_entity", "Status (post)", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until author deletes")
    p.add("data_field", "Status.content", src="planner", type="rich_text", personal_data="communication")
    p.add("data_field", "Account.remote_url", src="planner", type="url", personal_data="identifying", url_fetched_by_server=True)
    p.add("data_entity", "Follow", src="planner", kind="association", contains_personal_data=True, ownership_model="user_owned", retention_period="until unfollow")
    p.add("data_entity", "Report", src="planner", kind="transaction", contains_personal_data=True, ownership_model="system_owned", retention_period="2 years")
    p.add("data_entity", "Domain block", src="planner", kind="configuration", ownership_model="system_owned")
    email_provider(p)
    p.add("integration", "Remote federated servers (ActivityPub peers)", src="one_liner", by="CR-FK-015", category="other", direction="both", auth_method="signed_request_hmac",
          personal_data_sent="personal", user_supplied_urls=True, critical_path="non_critical", provider_webhooks=True)
    p.add("action", "Federation inbox", src="planner", kind="inbound_webhook", operation="command", exposure="webhook_receiver", authentication="webhook_signature")
    p.add("background_job", "Federation outbound delivery", src="planner", by="CR-FK-014", job_kind="integration_sync", trigger_type="queue_event")
    p.add("background_job", "Inbox processing", src="planner", by="CR-DATA-083", job_kind="integration_sync", trigger_type="queue_event")
    p.add("background_job", "Remote media/actor refresh", src="planner", job_kind="integration_sync", trigger_type="queue_event")
    p.add("notification", "Mention / follow notification", src="obvious", by="CR-FK-001", channel="in_app", purpose_class="transactional")
    p.add("notification", "Mention / follow email", src="obvious", channel="email", purpose_class="transactional")
    for s, k in [("Home timeline", "list"), ("Local / federated timeline", "list"), ("Compose post", "form"), ("Post detail (thread)", "detail"),
                 ("Profile", "detail"), ("Notifications", "list"), ("Sign in / Sign up", "auth"), ("Settings", "settings"),
                 ("Moderation reports", "list"), ("Admin: domain blocks", "list"), ("About / server rules", "legal_page")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Self-hosted software: deployment_model=self_hosted_by_customer drives no rules. The legal/ops rules fire as if the author operated the service; no way to say 'ship operator tools for compliance' (configurable rules page, operator contact, takedown tools) vs 'we comply'.")
    p.gap("Federation: only 2 companions (delivery queue, inbound verification integration). No rules for: remote content moderation (domain blocks/defederation), deletion propagation to remote servers (Delete activities), remote media caching/retention, actor key rotation, discovery (WebFinger) endpoints.")
    p.gap("Social graph/follows and timelines/feeds have no kind (fan-out job, privacy of follower lists, post visibility levels).")
    p.gap("Remote server as a role: user_role.kind has service_account/api_client but nothing for a federated peer; inbound_webhook is the nearest action kind for an inbox.")
    p.gap("Post visibility levels (public/unlisted/followers-only/direct) only via product.user_content_visibility (one value for whole product).")


# ---------------------------------------------------------------- 5 immich
def immich(p):
    p.product(platforms=["web", "ios", "android"], audience=["consumer"], regions_served=["global"], has_accounts=True,
              account_required_for_core="required_for_everything", tenancy_model="single_user_accounts",
              hosts_user_content=False, sends_email=False, public_web_pages=False, paid=False, min_user_age=18, child_directed="no",
              has_ai_features=False, deployment_model="self_hosted_by_customer", offline_support="read_only_cache", sends_push=False)
    common(p, console="built_in_admin_pages")
    p.role("User", "end_user", provisioning_method=["assigned_by_admin"])
    p.role("Server admin", "platform_operator_admin", provisioning_method=["seeded_at_setup"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Photo/video upload", "file_upload")
    p.feat("Automatic phone backup", "custom", custom_description="background auto-upload of new device photos")
    p.feat("Thumbnails, metadata, video transcoding", "media_processing", src="obvious")
    p.feat("Timeline and albums", "custom", src="obvious", custom_description="browse library by date; albums")
    p.feat("Share albums / links", "custom", src="obvious", custom_description="share with other users or public link")
    p.feat("Admin: manage users", "admin_console", src="obvious")
    user_entity(p)
    p.add("data_entity", "Asset (photo/video)", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until user deletes", delete_mode="soft_delete_then_purge")
    p.add("data_field", "Asset.file", src="planner", type="image", personal_data="personal_document")
    p.add("data_field", "Asset.gps", src="planner", type="geo_point", personal_data="location")
    p.add("data_entity", "Album", src="planner", kind="living", contains_personal_data=True, ownership_model="shared_between_users", retention_period="until deleted")
    p.add("data_entity", "Shared link", src="planner", kind="living", contains_personal_data=False, ownership_model="user_owned")
    p.add("data_entity", "Device (backup state)", src="planner", kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until removed")
    p.add("background_job", "Thumbnail / transcode", src="planner", by="CR-DATA-072", job_kind="media_processing", trigger_type="queue_event")
    p.add("background_job", "Metadata extraction (EXIF)", src="planner", job_kind="media_processing", trigger_type="queue_event")
    p.add("background_job", "Mobile background backup (on device)", src="planner", job_kind="other", trigger_type="cron_schedule")
    p.add("background_job", "Trash purge", src="planner", by="CR-DATA-063", job_kind="retention_delete", trigger_type="cron_schedule")
    for s, k in [("Timeline", "list"), ("Asset viewer", "detail"), ("Albums", "list"), ("Album detail", "detail"), ("Upload", "form"),
                 ("Mobile backup settings", "settings"), ("Shared links", "list"), ("Trash", "list"), ("Sign in", "auth"),
                 ("Admin: users", "list"), ("Admin: server settings / jobs", "settings"), ("First-run admin setup", "onboarding")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Automatic device backup (background upload of the camera roll, resumable, dedupe by hash) has no kind; offline_sync is about offline editing. Rules would miss: OS background-task limits, battery/Wi-Fi-only settings, duplicate detection, resumable uploads, storage quota.")
    p.gap("Sharing (share a record with another user or by public link with expiry/password) has no feature kind; it is a common capability with clear companions (link expiry, revoke, access checks, link enumeration).")
    p.gap("Self-hosted: no rules for first-run setup/admin bootstrap, upgrade/migration path between versions, backup of the media library (area_reliability has backup slots but not 'operator-run backups of user files'), or storage capacity.")
    p.gap("Admin-provisioned accounts (no sign_up) skip sign-up-keyed rules (terms, account_settings, mobile in-app deletion CR-G1-ACCT-001); deletion only comes back via CR-DATA-002.")
    p.gap("Photo location/EXIF stripping on share is a data_field.location_precision slot, but no rule ties sharing to metadata stripping.")


# ---------------------------------------------------------------- 6 medusa
def medusa(p):
    p.product(platforms=["api_only", "web"], audience=["b2b_smb"], regions_served=["global"], has_accounts=True,
              account_required_for_core="optional_sign_in", tenancy_model="single_user_accounts",
              hosts_user_content=False, sends_email=True, public_web_pages=False, paid=True, monetization=["physical_goods"],
              min_user_age=18, child_directed="no", has_public_api=True, has_ai_features=False, deployment_model="self_hosted_by_customer",
              eu_consumer_service_sector=["ecommerce"])
    common(p, ecommerce=True)
    p.add("area_billing", "area_billing", src="planner", checkout_method="provider_iframe_fields")
    p.role("Storefront app", "api_client", src="one_liner")
    p.role("Shopper (guest)", "anonymous_visitor", src="planner")
    p.role("Customer", "end_user", src="planner")
    p.role("Store admin", "platform_operator_admin", src="planner")
    p.feat("Storefront API", "public_api")
    p.feat("Admin API", "public_api", src="planner")
    p.feat("Cart and checkout", "checkout_cart", src="obvious")
    p.feat("Payments", "payments_one_time", src="obvious")
    p.feat("Inventory", "inventory", src="obvious")
    p.feat("Shipping / fulfillment", "shipping", src="obvious")
    p.feat("Product catalog", "custom", src="obvious", custom_description="products, variants, prices, collections")
    p.feat("Order management", "custom", src="obvious", custom_description="order lifecycle, edits, returns, exchanges")
    p.feat("Discounts / promotions", "custom", src="obvious", custom_description="codes and automatic promotions")
    p.feat("Customer accounts", "sign_up", src="planner", signup_methods=["email_password"])
    p.feat("Customer sign in", "sign_in_password", src="planner")
    p.feat("Admin dashboard", "admin_console", src="obvious")
    p.feat("Product search", "search", src="obvious")
    p.feat("Event webhooks / subscribers", "outbound_webhooks", src="planner")
    user_entity(p)
    for e, v in [("Product / variant", dict(kind="living", ownership_model="system_owned")),
                 ("Price", dict(kind="configuration", ownership_model="system_owned")),
                 ("Cart", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="30 days")),
                 ("Order", dict(kind="transaction", contains_personal_data=True, ownership_model="user_owned", retention_period="7 years")),
                 ("Customer", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until deletion")),
                 ("Address", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until deletion")),
                 ("Inventory level / location", dict(kind="living", ownership_model="system_owned")),
                 ("Fulfillment / shipment", dict(kind="transaction", contains_personal_data=True, ownership_model="system_owned", retention_period="7 years")),
                 ("Return / refund", dict(kind="transaction", contains_personal_data=True, ownership_model="system_owned", retention_period="7 years")),
                 ("Discount", dict(kind="configuration", ownership_model="system_owned")),
                 ("Region / tax rate", dict(kind="configuration", ownership_model="system_owned")),
                 ("Payment", dict(kind="transaction", contains_personal_data=True, ownership_model="system_owned", retention_period="7 years"))]:
        p.add("data_entity", e, src="planner", **v)
    p.add("data_field", "Order.total", src="planner", type="money", personal_data="financial")
    p.add("data_field", "Address.line1", src="planner", type="string", personal_data="contact")
    email_provider(p)
    p.add("integration", "Payment provider", src="planner", category="payments", direction="both", auth_method="api_key", personal_data_sent="personal", critical_path="critical", provider_webhooks=True, account_scope="app_account")
    p.add("integration", "Shipping carrier / fulfillment provider", src="planner", category="shipping", direction="both", auth_method="api_key", personal_data_sent="personal", critical_path="critical", provider_webhooks=True)
    p.add("integration", "Tax calculation provider", src="planner", category="accounting_tax", direction="outbound", auth_method="api_key", personal_data_sent="personal", critical_path="critical")
    p.add("integration", "Search engine", src="planner", category="search", direction="outbound", auth_method="api_key", personal_data_sent="none", critical_path="non_critical")
    p.add("integration", "File storage (product images)", src="planner", category="file_storage", direction="outbound", auth_method="api_key", personal_data_sent="none", critical_path="non_critical")
    p.add("action", "Payment webhook", src="planner", kind="inbound_webhook", operation="command", exposure="webhook_receiver", authentication="webhook_signature")
    p.add("action", "Storefront: list products", src="planner", kind="http_endpoint", operation="list", exposure="public_api", authentication="api_key")
    p.add("action", "Storefront: complete cart", src="planner", kind="http_endpoint", operation="command", exposure="public_api", authentication="api_key")
    p.add("notification", "Order confirmation", src="obvious", channel="email", purpose_class="transactional")
    p.add("notification", "Shipping confirmation", src="obvious", channel="email", purpose_class="transactional")
    p.add("notification", "Refund / return confirmation", src="planner", channel="email", purpose_class="transactional")
    p.add("background_job", "Search index sync", src="planner", job_kind="search_indexing", trigger_type="queue_event")
    p.add("background_job", "Abandoned cart cleanup", src="planner", job_kind="cleanup_maintenance", trigger_type="cron_schedule")
    for s, k in [("Admin: orders", "list"), ("Admin: order detail", "detail"), ("Admin: products", "list"), ("Admin: product editor", "form"),
                 ("Admin: inventory", "list"), ("Admin: customers", "list"), ("Admin: discounts", "list"), ("Admin: regions/tax/shipping settings", "settings"),
                 ("Admin: API keys", "settings"), ("Admin: webhooks", "settings"), ("Admin sign in", "auth"), ("API reference", "help_page")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Product catalog (products/variants/options/collections), order management (order lifecycle, edits, returns, exchanges) and discounts/promotions have no kinds - the core of an e-commerce backend is 'custom'.")
    p.gap("Headless: storefront screens are built by the customer, not this product; no product slot or rule for 'this product has no end-user UI; consumers are other apps' beyond platforms=api_only. Screen rules (a11y etc.) then apply only to admin.")
    p.gap("Multi-currency/region pricing and tax-inclusive pricing: only area_i18n.currencies and area_billing.tax_approach slots; no rule for price lists per region.")
    p.gap("Extensibility (plugins/modules, event subscribers) has no kind.")
    p.gap("Customer accounts with guest checkout: no slot for guest vs account order claiming.")


# ---------------------------------------------------------------- 7 zulip
def zulip(p):
    p.product(platforms=["web", "ios", "android"], audience=["b2b_smb", "b2b_enterprise"], regions_served=["global"], has_accounts=True,
              account_required_for_core="required_for_everything", tenancy_model="shared_teams_or_orgs",
              hosts_user_content=True, user_content_visibility="shared_with_invited_people", sends_email=True, sends_push=True,
              public_web_pages=True, realtime=True, paid=False, min_user_age=18, child_directed="no", has_ai_features=False,
              deployment_model="hosted_saas")
    common(p, ugc=True)
    p.role("Organization owner", "tenant_owner")
    p.role("Organization admin", "tenant_admin")
    p.role("Moderator", "moderator", src="planner")
    p.role("Member", "tenant_member")
    p.role("Guest", "guest_collaborator", src="planner")
    p.feat("Sign up", "sign_up", signup_methods=["email_password", "oauth_google"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Sign in with Google", "sign_in_oauth", src="planner")
    p.feat("Organizations", "teams_orgs")
    p.feat("Channel messages with topics", "messaging_chat")
    p.feat("Channels (create, subscribe, permissions)", "custom", custom_description="conversation containers with membership and privacy")
    p.feat("Topics within channels", "custom", custom_description="threading: every message has a topic")
    p.feat("Direct messages", "messaging_chat", src="obvious")
    p.feat("Live updates", "realtime_updates", src="obvious")
    p.feat("Mobile push notifications", "push_notifications", src="one_liner")
    p.feat("Message search", "search", src="obvious")
    p.feat("File attachments", "file_upload", src="obvious")
    p.feat("Unread / notifications", "notifications_center", src="obvious")
    p.feat("Message editing and deletion", "user_generated_content", src="planner")
    user_entity(p, tenant=True)
    for e, v in [("Organization (realm)", dict(kind="living", ownership_model="tenant_owned", contains_personal_data=False)),
                 ("Channel", dict(kind="living", ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id")),
                 ("Subscription (user-channel)", dict(kind="association", contains_personal_data=True, ownership_model="user_owned", tenant_scope="row_scoped_tenant_id", retention_period="until left")),
                 ("Message", dict(kind="living", contains_personal_data=True, ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id", retention_period="org retention policy")),
                 ("User message flags (read/starred)", dict(kind="association", contains_personal_data=True, ownership_model="user_owned", tenant_scope="row_scoped_tenant_id", retention_period="with message")),
                 ("Attachment", dict(kind="living", contains_personal_data=True, ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id", retention_period="with message")),
                 ("Push device token", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until stale"))]:
        p.add("data_entity", e, src="planner", **v)
    p.add("data_field", "Message.content", src="planner", type="markdown", personal_data="communication")
    p.add("data_field", "Attachment.file", src="planner", type="file", personal_data="communication")
    email_provider(p)
    p.add("integration", "Push provider (APNs/FCM)", src="planner", by="CR-FK-007", category="push", direction="outbound", auth_method="service_account_jwt", personal_data_sent="personal", critical_path="critical")
    p.add("integration", "Google sign-in", src="planner", by="CR-G1-AUTH-026", category="auth_identity", direction="outbound", auth_method="oauth2_authorization_code_pkce", account_scope="app_account", personal_data_sent="personal", critical_path="critical")
    p.add("integration", "Object storage (attachments)", src="planner", category="file_storage", direction="outbound", auth_method="api_key", personal_data_sent="personal", critical_path="critical")
    p.add("action", "Event stream (live updates)", src="planner", kind="websocket_channel", operation="command", exposure="internal_ui_only", authentication="session_cookie")
    p.add("notification", "Mobile push: new message / mention", src="one_liner", by="CR-FK-002", channel="push_mobile", purpose_class="transactional")
    p.add("notification", "Missed-message email", src="planner", by="CR-FK-002", channel="email", purpose_class="transactional")
    p.add("notification", "Unread badge / in-app alert", src="planner", by="CR-FK-001", channel="in_app", purpose_class="transactional")
    p.add("background_job", "Push / missed-message email sender", src="planner", job_kind="notification_send", trigger_type="queue_event")
    p.add("background_job", "Message retention purge", src="planner", job_kind="retention_delete", trigger_type="cron_schedule")
    p.add("background_job", "Search indexing", src="planner", job_kind="search_indexing", trigger_type="queue_event")
    for s, k in [("Message feed (channel/topic view)", "list"), ("Compose box", "form"), ("Channel browser", "list"), ("Channel settings", "settings"),
                 ("Direct messages", "list"), ("Search results", "search_results"), ("Personal settings (notifications)", "settings"),
                 ("Organization settings", "settings"), ("Users / invitations", "list"), ("Sign in / Sign up", "auth"),
                 ("Create organization", "wizard_step"), ("Mobile: conversation list", "list")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Channels and topics (conversation containers with membership, privacy, per-channel permissions; topic threading, topic rename/move) have no kind; messaging_chat is one kind for all of chat.")
    p.gap("Org-level message retention policy and legal hold: data_entity.retention_period is a slot per entity, but no rule for tenant-configurable retention or export of the whole org (compliance export).")
    p.gap("Mentions (@user, @channel) and their notification fan-out rules have no slot (who gets pushed, mute/follow topic).")
    p.gap("Bots/integrations posting into chat (incoming webhooks per channel) not expressible except generic inbound_webhooks.")
    p.gap("Mobile app talking to the server: push notification content privacy (message text in push payload) has no slot.")


# ---------------------------------------------------------------- 8 gh-cli
def gh_cli(p):
    p.product(platforms=["cli"], audience=["consumer", "b2b_smb"], regions_served=["global"], has_accounts=False,
              hosts_user_content=False, sends_email=False, public_web_pages=False, paid=False, min_user_age=18,
              child_directed="no", has_ai_features=False, deployment_model="on_device_only", context_external_systems=["GitHub API"])
    common(p, console="none")
    for a in ["area_observability", "area_reliability", "area_performance", "area_admin", "area_analytics"]:
        p.add(a, a, src="planner", not_needed=True)
    p.role("Developer", "end_user", authenticated=True)
    p.feat("Command-line tool", "cli_tool", cli_auth_method="browser device flow or token")
    p.feat("Sign in to GitHub from terminal", "connected_accounts", src="planner")
    p.feat("Repos, pull requests, issues commands", "custom", custom_description="CRUD over a third-party API from the terminal")
    p.feat("Raw API passthrough", "custom", src="obvious", custom_description="call any GitHub API endpoint")
    p.feat("Extensions / aliases", "custom", src="obvious", custom_description="user-installed command plugins")
    p.add("data_entity", "Local config + stored token", src="planner", kind="configuration", contains_personal_data=True, ownership_model="user_owned",
          storage_location="device keychain/config file", retention_period="until logout")
    p.add("data_field", "Config.oauth_token", src="planner", type="secret_token", personal_data="authenticating")
    p.add("integration", "GitHub API", src="one_liner", by="CR-FK-022", category="source_control", direction="outbound", auth_method="oauth2_authorization_code_pkce",
          account_scope="per_user_connected", personal_data_sent="personal", critical_path="critical")
    for c in ["gh auth login", "gh repo clone/create", "gh pr create/list/checkout/merge", "gh issue create/list", "gh api"]:
        p.add("action", c, src="planner", kind="cli_command", operation="command", exposure="internal_ui_only", authentication="bearer_token")
    for s in ["gh auth login output", "gh pr list output", "gh pr view output", "gh issue list output", "gh help / --help", "gh api output (JSON)"]:
        p.add("screen", s, src="planner", kind="cli_command_output", platforms=["cli"])
    p.gap("A client of someone else's API (no backend, no accounts of its own) is hard to express: CLI commands are 'action' (server operation) nodes, so every-action rules fire (CR-DATA-032 rate_limit, CR-TRACE-014 authz matrix) though nothing runs server-side.")
    p.gap("OAuth device authorization flow is not in integration.auth_method enum; no slot for local token storage (OS keychain vs plaintext config) beyond data_field.secret_handling.")
    p.gap("Plugin/extension system (installing third-party code) has no kind and no supply-chain rule (verify, pin, sandbox).")
    p.gap("Shell completion, pager, update notifier, telemetry opt-out have no slots (cli slots cover syntax/help/exit codes/streams/color/interactivity).")
    p.gap("Default min_user_age=18 > 0 fires CR-LEG-AGE-001 (age gate) for a developer CLI with no accounts; and regions=global triggers GDPR/CCPA account rules-family even with has_accounts=false (only product-level ones; sign_up-keyed ones correctly skip).")


# ---------------------------------------------------------------- 9 svix
def svix(p):
    p.product(platforms=["api_only", "web"], audience=["b2b_smb", "b2b_enterprise"], regions_served=["global"], has_accounts=True,
              account_required_for_core="required_for_everything", tenancy_model="shared_teams_or_orgs",
              hosts_user_content=False, sends_email=True, public_web_pages=True, paid=False, min_user_age=18,
              child_directed="no", has_public_api=True, has_ai_features=False, deployment_model="hosted_saas")
    common(p)
    p.role("Customer's backend (API client)", "api_client")
    p.role("Organization owner", "tenant_owner", src="planner")
    p.role("Organization admin", "tenant_admin", src="planner")
    p.role("Organization member", "tenant_member", src="planner")
    p.role("Customer's end customer (endpoint owner)", "guest_collaborator", src="planner")
    p.feat("Message send API", "public_api")
    p.feat("API keys", "api_keys", src="planner")
    p.feat("Reliable webhook delivery (signing, retries, logs)", "outbound_webhooks")
    p.feat("Customer dashboard sign up", "sign_up", src="planner", signup_methods=["email_password", "oauth_github"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Sign in with GitHub", "sign_in_oauth", src="planner")
    p.feat("Organizations / teams", "teams_orgs", src="planner")
    p.feat("Embeddable endpoint portal for end customers", "custom", src="planner", custom_description="white-label UI the tenant embeds so their customers manage endpoints")
    p.feat("Delivery logs and replay", "custom", src="obvious", custom_description="message attempt history, manual/automatic resend")
    p.feat("Event types catalog", "custom", src="planner", custom_description="tenant-defined event schemas")
    user_entity(p, tenant=True)
    for e, v in [("Organization / environment", dict(kind="living", ownership_model="tenant_owned")),
                 ("Application (tenant's customer)", dict(kind="living", ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id", contains_personal_data=False)),
                 ("Endpoint", dict(kind="living", ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id")),
                 ("Event type", dict(kind="configuration", ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id")),
                 ("Message (payload)", dict(kind="chronicle", contains_personal_data=True, ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id", retention_period="90 days")),
                 ("Message attempt", dict(kind="chronicle", ownership_model="tenant_owned", tenant_scope="row_scoped_tenant_id", contains_personal_data=False))]:
        p.add("data_entity", e, src="planner", by="CR-DATA-085" if e in ("Endpoint", "Message attempt") else None, **v)
    p.add("data_field", "Endpoint.url", src="planner", type="url", personal_data="none", url_fetched_by_server=True)
    p.add("data_field", "Endpoint.signing_secret", src="planner", type="secret_token", personal_data="none")
    p.add("data_field", "Message.payload", src="planner", type="json", personal_data="communication")
    email_provider(p)
    p.add("integration", "Tenant-registered endpoint URLs (outbound)", src="one_liner", category="other", direction="outbound", auth_method="signed_request_hmac",
          personal_data_sent="personal", user_supplied_urls=True, critical_path="critical")
    p.add("integration", "GitHub sign-in", src="planner", by="CR-G1-AUTH-026", category="auth_identity", direction="outbound", auth_method="oauth2_authorization_code_pkce", account_scope="app_account", personal_data_sent="personal", critical_path="critical")
    p.add("action", "POST message", src="planner", kind="http_endpoint", operation="create", exposure="public_api", authentication="api_key")
    p.add("action", "Create/update endpoint", src="planner", kind="http_endpoint", operation="create", exposure="public_api", authentication="api_key")
    p.add("action", "Generate portal access token", src="planner", kind="http_endpoint", operation="command", exposure="public_api", authentication="api_key")
    p.add("background_job", "Delivery + exponential retry", src="planner", by="CR-DATA-087", job_kind="notification_send", trigger_type="queue_event")
    p.add("background_job", "Payload retention purge", src="planner", by="CR-DATA-004", job_kind="retention_delete", trigger_type="cron_schedule")
    p.add("notification", "Endpoint failing / disabled", src="planner", by="CR-DATA-088", channel="email", purpose_class="transactional")
    for s, k in [("Dashboard home (delivery stats)", "dashboard"), ("Applications", "list"), ("Endpoints", "list"), ("Endpoint detail + attempts", "detail"),
                 ("Message log", "list"), ("Event types", "list"), ("API keys", "settings"), ("Organization / members", "settings"),
                 ("Embedded portal (end customer)", "list"), ("Sign in / Sign up", "auth"), ("API docs", "help_page"), ("Landing / pricing", "landing_marketing")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Webhook delivery as the product: outbound_webhooks companions assume webhooks are a side feature of the tenant's own app (one endpoint entity, one retry job); no slots for delivery guarantees (at-least-once, ordering), retry schedule, per-endpoint rate limits, payload signing scheme, static source IPs, replay, throughput SLO.")
    p.gap("Embedded/white-label portal used by a tenant's own customers: no role kind for 'customer of a tenant' and no rule for embed tokens (scoped, short-lived) or framing/CSP for embedding.")
    p.gap("Multi-environment (test/live) per tenant and API key per environment: no slot outside area_billing.keys_test_live (payments-only).")
    p.gap("Inbound side (verifying webhooks the product's SDK gives to receivers): client SDKs/libraries as deliverables have no node type.")
    p.gap("Paid usage-based plan obvious for an API service but not stated; left free.")


# ---------------------------------------------------------------- 10 metabase
def metabase(p):
    p.product(platforms=["web"], audience=["internal_tool"], regions_served=["global"], has_accounts=True,
              account_required_for_core="required_for_everything", tenancy_model="single_user_accounts",
              hosts_user_content=False, sends_email=True, public_web_pages=False, paid=False, min_user_age=18,
              child_directed="no", has_ai_features=False, deployment_model="self_hosted_by_customer")
    common(p)
    p.role("Admin", "platform_operator_admin")
    p.role("Analyst", "end_user", provisioning_method=["invitation"])
    p.role("Viewer", "end_user", src="planner", provisioning_method=["invitation"])
    p.role("Public link viewer", "anonymous_visitor", src="planner")
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Company SSO", "sign_in_enterprise_sso", src="planner")
    p.feat("Invite users", "invitations", src="planner", invite_method=["email_invite"])
    p.feat("Groups and data permissions", "roles_permissions", src="obvious")
    p.feat("Connect databases", "custom", custom_description="register external databases as data sources")
    p.feat("Query builder and SQL editor", "custom", custom_description="users author queries run against connected databases")
    p.feat("Dashboards", "dashboard_analytics")
    p.feat("Share dashboards (link / embed)", "custom", custom_description="share with colleagues, public links, embeds")
    p.feat("Export results", "export_reports", src="obvious")
    p.feat("Dashboard email subscriptions", "custom", src="obvious", custom_description="scheduled delivery of dashboards")
    p.feat("Admin settings", "admin_console", src="obvious")
    user_entity(p)
    for e, v in [("Database connection", dict(kind="configuration", ownership_model="system_owned", classification="restricted")),
                 ("Question (saved query)", dict(kind="living", ownership_model="user_owned", contains_personal_data=False)),
                 ("Dashboard", dict(kind="living", ownership_model="shared_between_users", contains_personal_data=False)),
                 ("Collection (folder)", dict(kind="living", ownership_model="shared_between_users", contains_personal_data=False)),
                 ("Permission group", dict(kind="configuration", ownership_model="system_owned")),
                 ("Public link / embed token", dict(kind="living", ownership_model="user_owned", contains_personal_data=False)),
                 ("Subscription (pulse)", dict(kind="configuration", ownership_model="user_owned", contains_personal_data=True, retention_period="until removed")),
                 ("Query result cache", dict(kind="chronicle", ownership_model="system_owned", contains_personal_data=True, retention_period="24 hours"))]:
        p.add("data_entity", e, src="planner", **v)
    p.add("data_field", "DatabaseConnection.password", src="planner", type="secret_token", personal_data="none")
    p.add("data_field", "DatabaseConnection.host", src="planner", type="url", personal_data="none", url_fetched_by_server=True)
    email_provider(p)
    p.add("integration", "Customer databases (Postgres, MySQL, warehouses...)", src="one_liner", category="other", direction="outbound", auth_method="basic_auth",
          personal_data_sent="personal", user_supplied_urls=True, critical_path="critical")
    p.add("integration", "Company identity provider", src="planner", by="CR-G1-AUTH-027", category="auth_identity", direction="both", auth_method="oauth2_authorization_code_pkce", account_scope="app_account", personal_data_sent="personal", critical_path="critical")
    p.add("integration", "Slack (subscriptions)", src="planner", category="chat_app", direction="outbound", auth_method="api_key", personal_data_sent="personal", critical_path="non_critical")
    p.add("action", "Run query", src="planner", kind="http_endpoint", operation="command", exposure="internal_ui_only", authentication="session_cookie")
    p.add("action", "Export results", src="planner", kind="http_endpoint", operation="export", exposure="internal_ui_only", authentication="session_cookie")
    p.add("action", "Public dashboard (by token)", src="planner", kind="http_endpoint", operation="read_one", exposure="internal_ui_only", authentication="none_public")
    p.add("notification", "Dashboard subscription email", src="planner", channel="email", purpose_class="digest")
    p.add("notification", "Dashboard subscription Slack message", src="planner", channel="chat_app", purpose_class="digest")
    p.add("background_job", "Subscription sender (scheduled)", src="planner", job_kind="report_generation", trigger_type="cron_schedule")
    p.add("background_job", "Database schema sync / field scan", src="planner", job_kind="integration_sync", trigger_type="cron_schedule")
    p.add("background_job", "Result cache refresh", src="planner", job_kind="report_generation", trigger_type="cron_schedule")
    for s, k in [("Home", "dashboard"), ("Query builder", "form"), ("SQL editor", "form"), ("Question result", "report"), ("Dashboard", "dashboard"),
                 ("Collections browser", "list"), ("Admin: databases", "settings"), ("Admin: people & groups", "list"), ("Admin: permissions grid", "settings"),
                 ("Public dashboard", "dashboard"), ("Sign in", "auth"), ("Subscription settings", "form")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Querying customer-connected databases: integration category has no 'database/data source'; no slots for read-only credentials, query timeouts/row limits, per-source permissions (row/column-level), or that end users intentionally run arbitrary SQL.")
    p.gap("Sharing (public links, embedding with signed tokens) has no kind; same gap as immich.")
    p.gap("Scheduled report delivery (subscriptions/alerts on thresholds) has no kind; only a digest notification + generic job.")
    p.gap("Internal tool defaults: min_user_age=18 fires age gate; regions=global fires consumer-privacy features (cookie consent etc.); audience=internal_tool switches nothing off.")
    p.gap("dashboard_analytics is framed as the app's own analytics for its users; here dashboards are user-built over external data. Companions (query budget, freshness) are relevant but no rule for caching or cost of queries against customer warehouses.")


# ---------------------------------------------------------------- 11 open-webui
def open_webui(p):
    p.product(platforms=["web"], audience=["consumer", "internal_tool"], regions_served=["global"], has_accounts=True,
              account_required_for_core="required_for_everything", tenancy_model="single_user_accounts",
              hosts_user_content=False, sends_email=False, public_web_pages=False, paid=False, min_user_age=18,
              child_directed="no", has_ai_features=True, deployment_model="self_hosted_by_customer")
    common(p, ai=True)
    p.role("User", "end_user", provisioning_method=["self_sign_up"])
    p.role("Admin", "platform_operator_admin", provisioning_method=["seeded_at_setup"])
    p.feat("Sign up (admin approves)", "sign_up", src="planner", signup_methods=["email_password"])
    p.feat("Sign in", "sign_in_password", src="planner")
    p.feat("Chat with AI models", "ai_chat_assistant")
    p.feat("Document search (RAG)", "ai_retrieval")
    p.feat("Document upload", "file_upload", src="obvious")
    p.feat("Model connections (local + API)", "custom", src="obvious", custom_description="admin configures model backends")
    p.feat("Chat history", "custom", src="obvious", custom_description="saved conversations, rename, delete")
    p.feat("Approve new users", "approval_workflow", src="planner")
    p.feat("Admin settings", "admin_console", src="obvious")
    user_entity(p)
    for e, v in [("Chat (conversation)", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until user deletes")),
                 ("Message", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="with chat")),
                 ("Document / knowledge base", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="until deleted")),
                 ("Document chunk embedding", dict(kind="living", contains_personal_data=True, ownership_model="user_owned", retention_period="with document")),
                 ("Model connection", dict(kind="configuration", ownership_model="system_owned"))]:
        p.add("data_entity", e, src="planner", **v)
    p.add("data_field", "Document.file", src="planner", type="file", personal_data="personal_document")
    p.add("data_field", "Chunk.embedding", src="planner", type="vector_embedding", personal_data="communication")
    p.add("data_field", "ModelConnection.api_key", src="planner", type="secret_token", personal_data="none")
    p.add("data_field", "ModelConnection.base_url", src="planner", type="url", personal_data="none", url_fetched_by_server=True)
    p.add("integration", "AI model providers (OpenAI-compatible APIs, local Ollama)", src="one_liner", by="CR-AI-001", category="ai_model", direction="outbound", auth_method="api_key",
          personal_data_sent="personal", user_supplied_urls=True, critical_path="critical")
    p.add("integration", "Embedding model", src="planner", by="CR-AI-001", category="ai_model", direction="outbound", auth_method="api_key", personal_data_sent="personal", critical_path="critical")
    p.add("ai_feature", "Chat completion", src="one_liner", by="CR-FK-017", pattern="single_call", uses_retrieval=False, output_types=["text"], eu_exposure=True)
    p.add("ai_feature", "Retrieval-augmented answers", src="one_liner", by="CR-FK-020", pattern="single_call", uses_retrieval=True, output_types=["text"], eu_exposure=True)
    p.add("action", "Chat completion stream", src="planner", kind="sse_stream", operation="command", exposure="internal_ui_only", authentication="bearer_token")
    p.add("background_job", "Document chunking + embedding", src="planner", job_kind="search_indexing", trigger_type="queue_event")
    p.add("background_job", "Embedding deletion on document/account delete", src="planner", by="CR-AI-007", job_kind="retention_delete", trigger_type="queue_event")
    for s, k in [("Chat", "detail"), ("Chat history sidebar", "list"), ("Model picker", "dialog_modal"), ("Knowledge / documents", "list"), ("Document upload", "form"),
                 ("Sign in / Sign up", "auth"), ("Pending approval", "empty_state_page"), ("User settings", "settings"),
                 ("Admin: users (approve)", "list"), ("Admin: connections", "settings"), ("Admin: documents/RAG settings", "settings")]:
        p.add("screen", s, src="planner", kind=k)
    p.gap("Bring-your-own model endpoints (admin-configured base URLs, local models): integration.user_supplied_urls covers SSRF but no slot for model choice per user, per-model access control, or model-not-available fallback.")
    p.gap("Account approval by admin (pending users) maps awkwardly to approval_workflow (second person approves an action); no signup_activation_rule value 'pending admin approval'.")
    p.gap("Self-hosted AI: spend caps / cost alerts / provider data terms rules fire as if the author pays; for self-hosted the operator does. Same deployment_model gap.")
    p.gap("Chat history as data (sharing a chat, exporting a chat, archiving) has no kind.")
    p.gap("Retrieval document scoping (per-user vs shared knowledge bases) only via ai_feature.retrieval_access_control slot; fine.")


APPS = [("discourse", discourse), ("ghost", ghost), ("calcom", calcom), ("mastodon", mastodon), ("immich", immich),
        ("medusa", medusa), ("zulip", zulip), ("gh-cli", gh_cli), ("svix", svix), ("metabase", metabase), ("open-webui", open_webui)]
