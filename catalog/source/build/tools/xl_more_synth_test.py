"""Synthetic plan for build/tools/checks_more.sql: one deliberate defect per rule (EXPECT lists the rule ids that must fire).
Usage: python3 -I xl_more_synth_test.py [--pg 'psql connection args'] [-v]   (needs schema, seed, checks.sql, checks_more.sql loaded)"""
import json, subprocess, sys
PG = sys.argv[sys.argv.index("--pg") + 1] if "--pg" in sys.argv else "-h /tmp/xlpg -p 5434 -U postgres -d xl"
N, L = [], []
def node(nid, t, name, parent="p", kind=None, nn=False, **v):
    N.append(dict(id=nid, type=t, name=name, parent=parent, kind=kind, values=v, nn=nn))
def link(lt, a, b, seq=None): L.append((lt, a, b, seq))
OPEN = {"__status": "open"}; NN = {"__status": "not_needed"}; PEND = lambda v: {"__status": "default_pending", "v": v}
node("p", "product", "Synth", parent=None, platforms=["web", "ios"], has_accounts=False, paid=False, hosts_user_content=False,
     has_ai_features=False, sends_push=False, realtime=False, child_directed="mixed_audience", min_user_age=16, handles_health_data=False,
     account_required_for_core="required_for_everything", offline_support="none", standards_compliance=["dsa"],
     glossary=[{"term": "Task", "definition": "x", "avoid_synonyms": ["Todo"]}], public_web_pages=True)
node("as", "area_security", "Sec", session_absolute_timeout="PT1H")
node("ar", "area_reliability", "Rel", backup_retention="P30D", critical_journeys=["Crit"], availability_slos=[{"journey": "Checkout"}],
     dependency_failure_behavior=[{"integration": "Other"}], provider_quotas=[])
node("ao", "area_observability", "Obs", alert_rules=[{"name": "a1", "owner": "", "severity": "page", "runbook": "x"}], job_monitoring=OPEN)
node("aa", "area_analytics", "Ana", consent_gating="opt_in_everywhere", tool="mixpanel", events=[{"name": "signup", "properties": {"email": "x"}}])
node("ap", "area_privacy_legal", "Priv", cookie_consent_mechanism="none_strictly_necessary_only", processors=[{"vendor": "Stripe"}])
node("ad", "area_admin", "Adm", kill_switches=["Comments"], operators=["Admin"])
node("aw", "area_web_presence", "Web", legal_pages=["privacy"])
node("ab", "area_billing", "Bill", prior_price_display="Lowest price in 30 days shown")
node("aperf", "area_performance", "Perf", key_pages=["Nowhere"], lcp_target="PT2S")
node("ah", "area_hosting", "Host")
node("aacc", "area_accessibility", "Acc")
node("fd_bad", "data_field", "stray", "f_crit", type="string")
node("r_admin", "user_role", "Admin", kind="tenant_admin", mfa_required="offered_optional", separation_of_duties=[{"pair": "Admin vs Member"}], can_hold_with=["Member"])
node("r_member", "user_role", "Member", kind="end_user", authenticated=True, home_screen="Screen B", assigned_by=["Admin"], session_idle_timeout="PT2H")
node("r_vis", "user_role", "Visitor", kind="anonymous_visitor")
node("r_bot", "user_role", "Bot", kind="service_account")
node("f_sub", "feature", "Subscriptions", kind="subscriptions")
node("f_comments", "feature", "Comments", kind="comments")
node("f_rt", "feature", "Live", kind="realtime_updates")
node("f_off", "feature", "Offline", kind="offline_sync", offline_sync_entities=["Note"], offline_sync_max_offline_period="P7D")
node("f_signup", "feature", "Signup", kind="sign_up", signup_methods=["passkey"], acceptance_criteria=["users can sign up quickly"])
node("f_must", "feature", "Must thing", kind="profile", priority="must")
node("f_wont", "feature", "Wont thing", kind="profile", priority="wont_this_time")
node("f_dep1", "feature", "Dep one", kind="profile"); node("f_dep2", "feature", "Dep two", kind="profile")
node("f_crit", "feature", "Crit", kind="profile")
node("f_custom", "feature", "Custom", kind="custom")
node("f_empty", "feature", "Empty", kind="profile")
node("f_mod", "feature", "Moderation", kind="content_moderation")
node("f_mcp", "feature", "MCP", kind="mcp_server", mcp_tools_exposed=["frobnicate"])
node("f_book", "feature", "Booking", kind="scheduling_booking", booking_slot_hold=OPEN)
node("f_sched", "feature", "Scheduled", kind="scheduled_send")
node("f_mfa", "feature", "MFA", kind="mfa")
node("f_signin", "feature", "Signin", kind="sign_in_password")
node("f_promo", "feature", "Promo", kind="promotions")
node("f_roles", "feature", "Roles feature", kind="profile", roles=["Admin"], platforms=["android"])
node("f_admin", "feature", "Admin console feature", kind="admin_console")
# screens
node("s_list", "screen", "Todo list", "f_must", kind="list", auth_requirement="public", platforms=["web"], page_title="Home")
node("s_home", "screen", "Home", "f_crit", kind="dashboard", auth_requirement="public", page_title="home", is_entry=True)
node("s_admin", "screen", "Admin console", "f_admin", kind="dashboard", auth_requirement="signed_in")
node("s_auth", "screen", "Login", "f_signin", kind="auth", auth_requirement="public", no_paste_blocking=False)
node("s_a", "screen", "Screen A", "f_crit", kind="detail", auth_requirement="signed_in")
node("s_b", "screen", "Screen B", "f_crit", kind="detail", auth_requirement="signed_in")
node("s_x", "screen", "Screen X", "f_crit", kind="detail", auth_requirement="signed_in")
node("s_show", "screen", "Show", "f_crit", kind="detail", auth_requirement="signed_in")
node("s_form", "screen", "Form", "f_crit", kind="form", auth_requirement="signed_in", error_state=OPEN)
node("s_roles", "screen", "Roles screen", "f_roles", kind="detail", auth_requirement="signed_in")
node("s_top", "screen", "Top level", "p", kind="detail", auth_requirement="signed_in")
node("s_dup1", "screen", "Dup", "f_crit", kind="detail", auth_requirement="signed_in")
node("s_dup2", "screen", "dup ", "f_crit", kind="detail", auth_requirement="signed_in")
for s in ["s_admin"]: link("allowed_for", s, "r_admin")
link("allowed_for", "s_admin", "r_member")
link("allowed_for", "s_a", "r_member"); link("allowed_for", "s_b", "r_admin"); link("navigates_to", "s_a", "s_b")
link("allowed_for", "s_x", "r_member"); link("allowed_for", "s_show", "r_member"); link("allowed_for", "s_form", "r_member")
link("allowed_for", "s_roles", "r_member"); link("allowed_for", "s_list", "r_member")
link("navigates_to", "s_home", "s_home")
# data
node("e_secret", "data_entity", "Secret", "f_crit", classification="restricted")
node("fd_rr", "data_field", "rr", "e_secret", type="string", read_roles=["Admin"])
node("fd_never", "data_field", "never", "e_secret", type="string", output_exposure="never_returned")
node("e_x", "data_entity", "Xthing", "f_crit"); node("fd_x", "data_field", "title", "e_x", type="string")
node("fd_sh", "data_field", "secret_hash", "e_x", type="string", write_mode="server_only")
node("fd_comp", "data_field", "total", "e_x", type="computed")
node("fd_enum", "data_field", "state", "e_x", type="enum")
node("fd_health", "data_field", "diagnosis", "e_x", type="string", special_category="health")
node("e_owned", "data_entity", "Owned", "f_crit", ownership_model="user_owned"); node("fd_o", "data_field", "o", "e_owned", type="string")
link("owned_by", "e_owned", "r_member")
node("e_a", "data_entity", "EA", "f_crit"); node("fd_a", "data_field", "a", "e_a", type="string")
node("e_b", "data_entity", "EB", "f_crit"); node("fd_b", "data_field", "b", "e_b", type="string")
link("owned_by", "e_a", "e_b"); link("owned_by", "e_b", "e_a")
node("e_nofields", "data_entity", "Nofields", "f_crit")
node("e_del", "data_entity", "Deleted", "f_crit", erasure_on_account_deletion="delete"); node("fd_d", "data_field", "d", "e_del", type="string")
node("fd_ref", "data_field", "del_id", "e_x", type="reference", on_delete="restrict"); link("references", "fd_ref", "e_del")
node("e_pd", "data_entity", "Personal", "f_crit", contains_personal_data=True, retention_period=OPEN, backup_expiry="P7D")
node("fd_email", "data_field", "email", "e_pd", type="email", personal_data="contact")
node("e_ret", "data_entity", "Retained", "f_crit", retention_period="P30D"); node("fd_r", "data_field", "r", "e_ret", type="string")
node("e_exp", "data_entity", "Exported", "f_crit", contains_personal_data=True, included_in_user_export=True); node("fd_e", "data_field", "e", "e_exp", type="string")
node("e_note", "data_entity", "Note", "f_off"); node("fd_n", "data_field", "n", "e_note", type="string")
node("e_booking", "data_entity", "Booking", "f_book"); node("fd_bk", "data_field", "bk", "e_booking", type="string")
node("e_budget", "data_entity", "Budget", "f_promo"); node("fd_bu", "data_field", "bu", "e_budget", type="money")
node("e_dev", "data_entity", "Device only", "f_crit", storage_location="client_device_only"); node("fd_dv", "data_field", "dv", "e_dev", type="string")
node("e_thumb", "data_entity", "Thumb", "f_crit", ownership_model="system_owned"); node("fd_t", "data_field", "t", "e_thumb", type="string")
link("derived_from", "e_thumb", "e_owned")
# actions
def act(nid, name, parent="f_crit", **v): node(nid, "action", name, parent, **v)
act("a_read", "GET /read", operation="read_one"); link("allowed_for", "a_read", "r_admin"); link("calls", "s_x", "a_read"); link("reads", "a_read", "e_dev"); link("returns", "a_read", "fd_never")
link("shows", "s_show", "e_secret"); link("shows", "s_show", "fd_rr")
act("a_write", "POST /write", operation="create", writable_fields="title, secret_hash", side_effects="none", failure_cases="it may fail")
link("allowed_for", "a_write", "r_member"); link("calls", "s_form", "a_write"); link("writes", "a_write", "e_x")
act("a_ui", "UI only", exposure="internal_ui_only"); link("allowed_for", "a_ui", "r_member"); link("reads", "a_ui", "e_x")
act("a_get", "GET /bad", http_method="GET", path="/things/:id"); link("allowed_for", "a_get", "r_member"); link("writes", "a_get", "e_x")
act("a_get2", "GET /bad2", http_method="GET", path="/things/{thingId}/"); link("allowed_for", "a_get2", "r_member"); link("reads", "a_get2", "e_x")
act("a_list2", "GET /list", operation="list", pagination=OPEN); link("allowed_for", "a_list2", "r_member"); link("reads", "a_list2", "e_x")
act("a_upd", "PUT /owned", operation="update"); link("allowed_for", "a_upd", "r_member"); link("writes", "a_upd", "e_owned"); link("reads", "a_upd", "e_owned")
act("a_e", "GET /owned", operation="read_one", object_authz_rule="owner = user"); link("allowed_for", "a_e", "r_member"); link("reads", "a_e", "e_owned"); link("enforces", "a_e", "e_owned")
act("a_hook", "POST /hook", kind="inbound_webhook", authentication="webhook_signature", public_reason="provider"); link("writes", "a_hook", "e_x")
act("a_noop", "Noop"); link("allowed_for", "a_noop", "r_member")
act("a_adm", "Admin action", exposure="admin_only"); link("allowed_for", "a_adm", "r_member"); link("reads", "a_adm", "e_x")
act("a_api", "API action", exposure="public_api"); link("allowed_for", "a_api", "r_member"); link("reads", "a_api", "e_x")
act("a_remove", "Remove post", "f_mod", operation="delete"); link("allowed_for", "a_remove", "r_admin"); link("writes", "a_remove", "e_x")
act("a_book", "Book", "f_book", operation="create"); link("allowed_for", "a_book", "r_member"); link("writes", "a_book", "e_booking")
act("a_sched", "Schedule", "f_sched", operation="create"); link("allowed_for", "a_sched", "r_member")
act("a_login", "Login", "f_signin", operation="command", authentication="none_public", public_reason="sign in"); link("reads", "a_login", "e_x")
act("a_redeem", "Redeem", "f_promo", operation="command"); link("allowed_for", "a_redeem", "r_member"); link("writes", "a_redeem", "e_budget")
act("a_signup2", "Sign up", "f_signup", operation="create", authentication="none_public", public_reason="no account yet"); link("writes", "a_signup2", "e_x")
act("a_local", "Local cmd", execution_side="client_local"); link("allowed_for", "a_local", "r_member"); link("writes", "a_local", "e_x")
act("a_comp", "Undo write"); link("allowed_for", "a_comp", "r_member"); link("compensates", "a_comp", "a_write")
act("a_paid", "Paid thing"); link("allowed_for", "a_paid", "r_member"); link("gated_by", "a_paid", "f_sub"); link("writes", "a_paid", "e_x")
# integrations, notifications, jobs, ai
node("i_pay", "integration", "Payments provider", "f_sub", category="payments", provider_webhooks=True)
node("i_crm", "integration", "CRM", "f_crit", data_sent="email, name", personal_data_sent="none")
node("n_push", "notification", "Push it", "f_rt", channel="push_mobile"); link("delivered_by", "n_push", "i_pay")
node("n_sec", "notification", "Password changed", "f_crit", security_event="password_changed_or_reset", user_control="user_can_turn_off", channel="in_app")
node("n_mkt", "notification", "Promo mail", "f_crit", purpose_class="marketing", consent_basis="none_needed", channel="in_app")
node("n_mkt2", "notification", "Promo email", "f_crit", purpose_class="marketing", channel="email", consent_basis="opt_in")
node("n_rem", "notification", "Reminder", "f_crit", purpose_class="user_requested_reminder", user_control="always_sent", channel="in_app")
node("n_verify", "notification", "Verify", "f_signup", channel="in_app"); link("sends", "a_signup2", "n_verify")
node("n_x", "notification", "Write note", "f_crit", channel="in_app", links_to="Admin console"); link("sends", "a_write", "n_x")
node("j_q", "background_job", "Queue job", "f_crit", trigger_type="queue_event", dead_letter=OPEN); link("writes", "j_q", "e_x")
node("j_idle", "background_job", "Idle job", "f_crit", trigger_type="cron_schedule")
node("j_w", "background_job", "Write job", "f_crit", trigger_type="cron_schedule", retry_policy=OPEN); link("writes", "j_w", "e_x")
node("j_sched", "background_job", "Send later", "f_sched", trigger_type="delayed_one_time"); link("triggers", "a_sched", "j_sched"); link("sends", "j_sched", "n_x")
node("ai1", "ai_feature", "Assistant", "f_crit", spend_cap=OPEN, inference_hosting="hosted_provider_api")
node("ev1", "event_type", "Thing written", "f_crit"); link("emits", "a_write", "ev1")
node("cs1", "config_setting", "Unused setting", "f_crit")
node("cs2", "config_setting", "Gate setting", "f_crit", security_impact=["loosens_access"]); link("gated_by", "a_e", "cs2")
node("sc1", "service_component", "Worker box", "f_crit"); node("sc2", "service_component", "Web box", "f_crit")
node("ca1", "client_app", "iOS app", "f_crit", kind="ios_app")
node("ds1", "data_source", "Warehouse", "f_crit")
# milestones / checks / journeys
node("m1", "milestone", "M1", order=1, phase="story", story_priority="P1", status="done", env_vars_added="STRIPE_KEY",
     acceptance_scenarios="S1: Given a user, when x, then y", files_expected="src/a.ts")
node("m2", "milestone", "M2", order=1)
node("m3", "milestone", "M3", phase="story", story_priority="P2", open_questions="NEEDS CLARIFICATION a NEEDS CLARIFICATION b NEEDS CLARIFICATION c NEEDS CLARIFICATION d")
node("m4", "milestone", "M4", phase="foundational")
node("m5", "milestone", "M5", unattended=True, allowed_branch="main")
node("m6", "milestone", "M6", status="blocked", blocked_by=OPEN)
node("m7", "milestone", "M7", parallel_safe=True, files_expected="src/a.ts"); node("m8", "milestone", "M8", parallel_safe=True, files_expected="src/*.ts")
node("m9", "milestone", "M9", change_type="security_fix", variant_sweep=["Screen A", "ghost"])
link("depends_on", "m1", "m3"); link("depends_on", "m2", "m1")
link("depends_on", "f_dep1", "f_dep2"); link("depends_on", "f_dep2", "f_dep1")
link("delivers", "m1", "f_wont"); link("delivers", "m1", "s_a"); link("delivers", "m2", "s_a"); link("delivers", "m1", "e_x"); link("delivers", "m3", "s_admin")
node("c_man", "check", "Manual check", "m1", kind="manual", manual_steps=OPEN)
node("c_authz", "check", "Authz matrix", "m1", security_scope=["authz_matrix"], scenario_ids="nothing")
node("c_tf", "check", "File check", "m1", test_file="tests/x.spec.ts"); link("verifies", "c_tf", "m1")
node("c_ahead", "check", "Ahead check", "m4"); link("verifies", "c_ahead", "m4"); link("verifies", "c_ahead", "s_a")
node("jr2", "journey", "Admin trip", priority="p1"); link("performed_by", "jr2", "r_member")
link("step", "jr2", "s_admin", 1); link("step", "jr2", "s_b", 2)
node("pend", "user_role", "Pending", kind="end_user", priority=PEND("key"))

EXPECT = """XL-G1-003 XL-G1-006 XL-G1-007 XL-G1-008 XL-G1-009 XL-G1-010 XL-G1-011 XL-G1-012 XL-G1-013 XL-G1-014 XL-G1-017 XL-G1-018 XL-G1-019
XL-G1-020 XL-G1-021 XL-G1-022 XL-G1-023 XL-DATA-013 XL-080 XL-081 XL-084 XL-086 XL-089 XL-090 XL-092 XL-122 XL-123 R2-A-010 R2-A-002
R2-C-XL-002 XL-047 XL-054 XL-062 XL-063 XL-065 XL-067 XL-068 XL-069 XL-070 XL-071 XL-072 XL-073 XL-074 R1-G2-XL-010 R1-G3-107
XL-JOB-003 XL-114 XL-115 R1-G3-105 XL-INT-002 XL-INT-004 XL-103 XL-104 XL-105 R2-B-XL-011 XL-G5-005 XL-G5-004 XL-116 XL-118
R1-G3-101 R1-G6-114 R1-G3-102 R1-G3-103 R1-G6-116 R1-G6-117 R1-G6-121 R1-G6-125 R1-G6-101 R1-G6-102 R1-G6-104 R1-G6-107 R1-G6-110
R1-G6-111 R1-G6-119 R1-G6-120 R1-G6-124 R1-G2-XL-011 XL-R1-G1-011 XL-R1-G4-002 XL-R1-G5-001 XL-R1-G5-002 XL-045 XL-049 XL-050 XL-052
XL-150 XL-R1-G1-003 XL-008 XL-009 XL-010 XL-012 XL-022 XL-024 XL-025 XL-029 XL-OPS-001 XL-OPS-002 XL-OPS-003 XL-OPS-004 XL-OPS-005
XL-OPS-006 XL-OPS-008 XL-OPS-009 XL-OPS-010 XL-OPS-011 XL-G5-003 XL-G5-006 XL-G5-008 XL-G5-009 XL-154 R2-A-001 R2-C-XL-003
R2-B-XL-001 R2-B-XL-002 R2-B-XL-003 R2-B-XL-004 R2-B-XL-005 R2-B-XL-006 R2-B-XL-007 R2-B-XL-008 R2-B-XL-009 R2-B-XL-010 R2-C-XL-001
XL-110 XL-111 XL-131 XL-134 XL-136 XL-139 XL-140 XL-141 XL-142 XL-143 XL-145 XL-147 XL-148 XL-151 XL-152 XL-155 XL-156 XL-157
R2-A-004 XL-171 XL-173 XL-174 XL-176 XL-177 XL-179 XL-181 XL-DATA-001 XL-DATA-002 XL-093""".split()

q = lambda v: "NULL" if v is None else "'" + str(v).replace("'", "''") + "'"
import os
m = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out", "merged.json")))
lines = ["SET search_path TO onplan_catalog;", "BEGIN;", "DELETE FROM plan WHERE name = 'synth';",
         f"INSERT INTO plan(name, catalog_version) VALUES ('synth', {q(m['catalog_version'])});", "CREATE TEMP TABLE idmap(k text PRIMARY KEY, id bigint);"]
PID = "(SELECT max(id) FROM plan WHERE name = 'synth')"
for n in N:
    parent = f"(SELECT id FROM idmap WHERE k = {q(n['parent'])})" if n["parent"] else "NULL"
    lines.append(f"WITH ins AS (INSERT INTO plan_node(plan_id,node_type_id,kind,name,parent_id) VALUES ({PID},{q(n['type'])},{q(n['kind'] if n['type']=='feature' else None)},{q(n['name'])},{parent}) RETURNING id) INSERT INTO idmap SELECT {q(n['id'])}, id FROM ins;")
    vals = dict(n["values"])
    if n["type"] != "feature" and n["kind"]: vals["kind"] = n["kind"]
    for k, v in vals.items():
        sid = f"{n['type']}.{k}"
        assert sid in m["slots"], sid
        st, val = "filled", v
        if isinstance(v, dict) and "__status" in v:
            st = v["__status"]; val = v.get("v")
        reason = "'r'" if st == "not_needed" else "NULL"
        lines.append(f"INSERT INTO plan_slot_value(plan_node_id,slot_id,status,value,reason,decided_by) VALUES ((SELECT id FROM idmap WHERE k = {q(n['id'])}),{q(sid)},'{st}',{q(json.dumps(val)) + '::jsonb' if val is not None else 'NULL'},{reason},'user');")
for lt, a, b, seq in L:
    lines.append(f"INSERT INTO plan_link(plan_id,link_type_id,from_node,to_node,seq) VALUES ({PID},{q(lt)},(SELECT id FROM idmap WHERE k = {q(a)}),(SELECT id FROM idmap WHERE k = {q(b)}),{q(seq)});")
lines.append("COMMIT;")
r = subprocess.run(f"psql {PG} -v ON_ERROR_STOP=1 -q", shell=True, input="\n".join(lines), capture_output=True, text=True)
if r.returncode: sys.exit(r.stderr)
r = subprocess.run(f"psql {PG} -At -F '\t'", shell=True, capture_output=True, text=True,
                   input="SET search_path TO onplan_catalog; SELECT rule_id, message FROM v_xl_more_all v JOIN plan p ON p.id = v.plan_id WHERE p.name = 'synth' ORDER BY 1, 2;")
if r.returncode: sys.exit(r.stderr)
rows = [l.split("\t") for l in r.stdout.strip().splitlines() if "\t" in l]
got = {x[0] for x in rows}
print("rows", len(rows), "rules fired", len(got))
print("MISSING expected:", sorted(set(EXPECT) - got))
print("fired, not in EXPECT:", sorted(got - set(EXPECT)))
if "-v" in sys.argv:
    for x in rows: print("  ", x[0], "|", x[1])
