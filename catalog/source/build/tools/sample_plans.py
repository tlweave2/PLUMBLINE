"""Two sample plans for the database test: a simple to-do app with sign-in.
GOOD is wired correctly; BROKEN has deliberate defects, each tagged with the rule that should catch it."""

def todo_plan(broken=False):
    N, L = [], []
    def node(nid, t, name, parent=None, fkind=None, **values):
        N.append({"id": nid, "type": t, "name": name, "parent": parent, "kind": fkind, "values": values})
        return nid
    def link(lt, a, b, seq=None):
        L.append({"type": lt, "from": a, "to": b, "seq": seq})

    node("p", "product", "Todo", platforms=["web"], audience=["consumer"], regions_served=["us_other", "eu"],
         min_user_age=16, youngest_user_band="teens_16_17", has_accounts=True, paid=False, sends_email=True,
         public_web_pages=True, hosts_user_content=False, handles_health_data=False, has_ai_features=False,
         has_public_api=False, realtime=False, tenancy_model="single_user_accounts", child_directed="no",
         sends_marketing_messages=False, sends_sms=False, sends_push=False, sells_digital_goods_in_app=False,
         has_free_trial_or_auto_renewal=False, sells_or_shares_personal_data=False)
    for a in ["area_hosting", "area_observability", "area_reliability", "area_performance", "area_security",
              "area_privacy_legal", "area_accessibility", "area_i18n", "area_admin", "area_support", "area_quality",
              "area_analytics", "area_email_delivery", "area_web_presence"]:
        node(a, a, a.replace("area_", "").title(), "p")
    node("r_user", "user_role", "Member", "p", **{"kind": "end_user", "authenticated": True})
    node("r_visitor", "user_role", "Visitor", "p", **{"kind": "anonymous_visitor", "authenticated": False})
    # features
    node("f_signup", "feature", "Sign up", "p", fkind="sign_up")
    node("f_signin", "feature", "Sign in", "p", fkind="sign_in_password")
    if not broken:   # BROKEN: no password reset feature -> companion rule CR (sign_in_password -> password_reset)
        node("f_reset", "feature", "Password reset", "p", fkind="password_reset")
    node("f_verify", "feature", "Email verification", "p", fkind="email_verification")
    node("f_signout", "feature", "Sign out", "p", fkind="sign_out")
    node("f_delete", "feature", "Delete account", "p", fkind="account_deletion")
    node("f_export", "feature", "Export my data", "p", fkind="data_export")
    node("f_todos", "feature", "Manage todos", "p", fkind="custom")
    # screens
    node("s_land", "screen", "Landing", "f_signup", **{"kind": "landing_marketing", "is_entry": True, "entry_kind": "public_landing", "auth_requirement": "public"})
    node("s_signin", "screen", "Sign in", "f_signin", **{"kind": "auth", "is_entry": True, "entry_kind": "sign_in", "auth_requirement": "public"})
    node("s_signup", "screen", "Sign up", "f_signup", **{"kind": "auth", "auth_requirement": "public"})
    node("s_list", "screen", "Todo list", "f_todos", **({"kind": "list", "auth_requirement": "signed_in"} if broken else
         {"kind": "list", "auth_requirement": "signed_in", "empty_state": "No todos yet. Add your first one."}))  # BROKEN: XL-048
    node("s_edit", "screen", "Edit todo", "f_todos", **{"kind": "form", "auth_requirement": "signed_in"})
    node("s_settings", "screen", "Settings", "f_delete", **{"kind": "settings", "auth_requirement": "signed_in"})
    node("s_orphan" if broken else "s_reset", "screen", "Reset password" if not broken else "Old help page", "f_signin",
         **{"kind": "auth" if not broken else "help_page", "auth_requirement": "public", "entry_kind": "notification_target" if not broken else "not_entry"})
    # navigation
    link("navigates_to", "s_land", "s_signin"); link("navigates_to", "s_land", "s_signup")
    link("navigates_to", "s_signin", "s_list"); link("navigates_to", "s_signup", "s_list")
    link("navigates_to", "s_list", "s_edit"); link("navigates_to", "s_edit", "s_list")
    link("navigates_to", "s_list", "s_settings"); link("navigates_to", "s_settings", "s_list")
    if broken:
        link("navigates_to", "s_orphan", "s_land")        # BROKEN: s_orphan unreachable -> XL-040
    else:
        link("navigates_to", "s_reset", "s_signin")
    for s in ["s_list", "s_edit", "s_settings"]:
        link("allowed_for", s, "r_user")
    for s in ["s_land", "s_signin", "s_signup", ("s_orphan" if broken else "s_reset")]:
        link("allowed_for", s, "r_visitor")
    # data
    node("e_user", "data_entity", "User", "p", ownership_model="user_owned", contains_personal_data=True,
         included_in_user_export=True, erasure_on_account_deletion="delete",
         **({"lawful_basis": "__not_needed__"} if broken else {}))  # BROKEN: lawful basis marked not needed on personal data (not_needed_allowed_when)
    node("fd_email", "data_field", "email", "e_user", type="email", personal_data="contact")
    node("fd_pw", "data_field", "password_hash", "e_user", type="password_hash", personal_data="authenticating", write_mode="server_only")
    node("e_todo", "data_entity", "Todo", "p", ownership_model="user_owned", contains_personal_data=True,
         **({} if broken else {"included_in_user_export": True, "erasure_on_account_deletion": "delete"}))  # BROKEN: XL-087/XL-088
    node("fd_title", "data_field", "title", "e_todo", type="string", personal_data="communication")
    node("fd_done", "data_field", "done", "e_todo", type="boolean", personal_data="none", default_value="false")
    node("fd_unused", "data_field", "legacy_flag", "e_todo", type="boolean", personal_data="none") if broken else None  # BROKEN: XL-082/083
    link("owned_by", "e_user", "r_user"); link("owned_by", "e_todo", "e_user")
    # actions
    node("a_signup", "action", "POST /signup", "f_signup", kind="http_endpoint", operation="create", authentication="none_public", public_reason="Creating an account needs no account.")
    node("a_signin", "action", "POST /signin", "f_signin", kind="http_endpoint", operation="command", authentication="none_public", public_reason="Signing in needs no session.")
    node("a_list", "action", "GET /todos", "f_todos", kind="http_endpoint", operation="list", authentication="session_cookie")
    node("a_save", "action", "PUT /todos/:id", "f_todos", kind="http_endpoint", operation="update", authentication="session_cookie")
    node("a_delete_acct", "action", "DELETE /account", "f_delete", kind="http_endpoint", operation="delete", authentication="session_cookie")
    node("a_export", "action", "GET /export", "f_export", kind="http_endpoint", operation="export", authentication="session_cookie")
    if not broken:
        node("a_reset", "action", "POST /password-reset", "f_reset", kind="http_endpoint", operation="command", authentication="none_public", public_reason="Users who forgot their password have no session.")
    link("calls", "s_signup", "a_signup"); link("calls", "s_signin", "a_signin"); link("calls", "s_list", "a_list")
    link("calls", "s_edit", "a_save"); link("calls", "s_settings", "a_delete_acct"); link("calls", "s_settings", "a_export")
    if not broken:
        link("calls", "s_reset", "a_reset")
    link("allowed_for", "a_list", "r_user"); link("allowed_for", "a_delete_acct", "r_user"); link("allowed_for", "a_export", "r_user")
    if not broken:
        link("allowed_for", "a_save", "r_user")   # BROKEN: a_save has no role -> XL-060, XL-046
    link("writes", "a_signup", "e_user"); link("writes", "a_save", "e_todo"); link("reads", "a_list", "e_todo")
    link("shows", "s_list", "e_todo"); link("shows", "s_settings", "e_user"); link("exports", "a_export", "e_user")
    link("reads", "a_signin", "e_user")
    if not broken:
        link("exports", "a_export", "e_todo"); link("erases", "a_delete_acct", "e_todo")
    link("erases", "a_delete_acct", "e_user")
    # notifications + integration
    node("i_email", "integration", "Email provider", "area_email_delivery")
    node("n_verify", "notification", "Verify your email", "f_verify", channel="email")
    link("sends", "a_signup", "n_verify"); link("delivered_by", "n_verify", "i_email"); link("addressed_to", "n_verify", "r_user")
    link("links_to", "n_verify", "s_list")
    if broken:
        node("n_digest", "notification", "Weekly digest", "f_todos", channel="email")   # BROKEN: sent by nothing, links nowhere -> XL-100, XL-101
        node("j_cleanup", "background_job", "Cleanup", "f_todos")                        # BROKEN: no trigger -> XL-113
    else:
        node("n_reset", "notification", "Reset your password", "f_reset", channel="email")
        link("sends", "a_reset", "n_reset"); link("delivered_by", "n_reset", "i_email"); link("links_to", "n_reset", "s_reset")
        link("addressed_to", "n_reset", "r_visitor")
        node("j_purge", "background_job", "Purge deleted accounts", "f_delete", trigger_type="cron_schedule")
        link("triggers", "a_delete_acct", "j_purge"); link("erases", "j_purge", "e_user")
    # journey
    node("jr_first", "journey", "First todo", "p")
    link("performed_by", "jr_first", "r_user")
    link("step", "jr_first", "s_land", 1); link("step", "jr_first", "s_signup", 2)
    if broken:
        link("step", "jr_first", "s_edit", 3)      # BROKEN: signup does not navigate to edit -> XL-172
    else:
        link("step", "jr_first", "s_list", 3); link("step", "jr_first", "s_edit", 4)
    # milestones + checks
    design = [n["id"] for n in N if n["type"] in ("screen", "data_entity", "action", "integration", "notification", "background_job")] + \
             [n["id"] for n in N if n["type"].startswith("area_")]
    node("m1", "milestone", "Accounts and todos", "p")
    node("m2", "milestone", "Export and deletion", "p")
    for d in design:
        link("delivers", "m2" if d in ("a_export", "a_delete_acct", "s_settings", "j_purge") else "m1", d)
    link("depends_on", "m2", "m1")
    if broken:
        link("depends_on", "m1", "m2")              # BROKEN: cycle -> XL-137
    node("c1", "check", "e2e: sign up and add a todo", "m1"); link("verifies", "c1", "m1"); link("verifies", "c1", "jr_first")
    if not broken:                                    # BROKEN: m2 has no check -> XL-133
        node("c2", "check", "e2e: export then delete account", "m2"); link("verifies", "c2", "m2")
    return {"nodes": [n for n in N], "links": L}
