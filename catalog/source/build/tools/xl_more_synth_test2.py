"""Second synthetic plan (synth2) for build/tools/checks_more.sql: covers the rules the first fixture does not. Needs a superuser connection (it disables triggers briefly to plant an invalid link for XL-005 and XL-021).
Usage: python3 -I xl_more_synth_test2.py [--pg 'psql connection args'] [-v]   (needs schema, seed, checks.sql, checks_more.sql loaded)"""
import json, subprocess, sys
PG = sys.argv[sys.argv.index("--pg") + 1] if "--pg" in sys.argv else "-h /tmp/xlpg -p 5434 -U postgres -d xl"
N, L = [], []
def node(nid, t, name, parent="p", kind=None, nn=False, **v):
    N.append(dict(id=nid, type=t, name=name, parent=parent, kind=kind, values=v, nn=nn))
def link(lt, a, b, seq=None): L.append((lt, a, b, seq))
OPEN = {"__status": "open"}; NN = {"__status": "not_needed"}
node("p", "product", "Synth2", parent=None, platforms=["web"])
node("amr", "area_mobile_release", "Mobile", sdk_inventory=[])
node("r_admin", "user_role", "Admin", kind="tenant_admin"); node("r_member", "user_role", "Member", kind="end_user"); node("r_vis", "user_role", "Visitor", kind="anonymous_visitor")
node("f", "feature", "Core", kind="profile"); node("f_teams", "feature", "Teams", kind="teams_orgs")
node("f_block", "feature", "Blocking", kind="blocking_users"); node("f_cmt", "feature", "Comments", kind="comments"); node("f_share", "feature", "Share links", kind="public_share_links")
node("e_owned", "data_entity", "Owned", "f", ownership_model="user_owned"); node("fd_o", "data_field", "o", "e_owned", type="string", personal_data="contact"); link("owned_by", "e_owned", "r_member")
node("e_x", "data_entity", "Xthing", "f"); node("fd_x", "data_field", "title", "e_x", type="string")
node("fd_cnt", "data_field", "seats_left", "e_x", type="integer", limited_counter=True); node("fd_pwh", "data_field", "pw", "e_x", type="password_hash")
node("e_vis", "data_entity", "Vis", "f"); node("fd_vf", "data_field", "visibility", "e_vis", type="enum", controls_visibility=True)
node("fd_file", "data_field", "photo", "e_vis", type="file", file_serving="public_cdn_url")
node("e_att", "data_entity", "Attachment", "f", access_inherited_from="Owned"); node("fd_af", "data_field", "blob", "e_att", type="image", file_serving="public_cdn_url")
node("e_sec", "data_entity", "Secret", "f"); node("fd_rr", "data_field", "rr", "e_sec", type="string", read_roles=["Admin"])
node("fd_never", "data_field", "never", "e_sec", type="string", output_exposure="never_returned", filterable=True)
node("e_child", "data_entity", "Child", "f"); node("fd_ref", "data_field", "owner_ref", "e_child", type="reference"); link("references", "fd_ref", "e_owned")
node("e_del", "data_entity", "Deleted", "f", erasure_on_account_deletion="delete"); node("fd_d", "data_field", "d", "e_del", type="string")
node("e_copy", "data_entity", "Copy", "f", erasure_on_account_deletion="retain_for_legal_obligation"); node("fd_c", "data_field", "c", "e_copy", type="string"); link("derived_from", "e_copy", "e_del")
node("e_pd", "data_entity", "Personal", "f"); node("fd_email", "data_field", "email", "e_pd", type="email", personal_data="contact")
node("fd_emb", "data_field", "email_vec", "e_pd", type="vector_embedding", personal_data="none"); link("derived_from", "fd_emb", "fd_email")
node("e_part", "data_entity", "Part", "f"); node("fd_p", "data_field", "p", "e_part", type="string"); link("scoped_by", "e_part", "e_owned")
node("e_assoc", "data_entity", "Assoc", "f", kind="association"); node("fd_a1", "data_field", "a1", "e_assoc", type="reference"); node("fd_a2", "data_field", "a2", "e_assoc", type="reference")
link("references", "fd_a1", "e_owned"); link("references", "fd_a2", "e_owned")
node("e_nowrite", "data_entity", "Nowrite", "f"); node("fd_ed", "data_field", "ed", "e_nowrite", type="string", write_mode="editable")
node("e_cmt", "data_entity", "Comment", "f_cmt"); node("fd_cm", "data_field", "body", "e_cmt", type="string")
def act(nid, name, parent="f", roles=(), **v):
    node(nid, "action", name, parent, **v)
    for r in roles: link("allowed_for", nid, r)
act("a_read2", "Read att", roles=["r_member"], operation="read_one"); link("reads", "a_read2", "e_att")
act("a_filter", "Filter", roles=["r_member"], operation="list", filter_sort_fields=["never"]); link("reads", "a_filter", "e_sec")
act("a_mk", "Make child", roles=["r_member"], operation="create", writable_fields="owner_ref"); link("writes", "a_mk", "e_child")
act("a_cnt", "Take seat", roles=["r_member"], operation="command"); link("writes", "a_cnt", "fd_cnt")
act("a_write", "Write", roles=["r_member"], operation="create"); link("writes", "a_write", "e_x")
act("a_chain", "Chain", roles=["r_member"], operation="command"); link("writes", "a_chain", "e_x"); link("calls", "a_chain", "a_write")
act("a_i1", "Invoke one", roles=["r_admin"], operation="command"); act("a_i2", "Invoke two", roles=["r_admin"], operation="command")
act("a_adm", "Admin tool", roles=["r_member"], operation="command"); link("writes", "a_adm", "e_x")
act("a_upd", "Update owned", roles=["r_member"], operation="update", object_authz_rule="owner"); link("reads", "a_upd", "e_owned"); link("writes", "a_upd", "e_owned")
act("a_ro", "Read secret", roles=["r_admin"], operation="read_one"); link("reads", "a_ro", "e_sec")
act("a_pub", "Public thing", operation="command", authentication="none_public"); link("reads", "a_pub", "e_x")
act("a_ds1", "DS one", roles=["r_member"]); act("a_ds2", "DS two", roles=["r_admin"])
act("a_pread", "Read part", roles=["r_member"], operation="list"); link("reads", "a_pread", "e_part")
act("a_pw", "Set pw", roles=["r_member"], operation="update"); link("writes", "a_pw", "fd_pwh")
act("a_c1", "Create one", roles=["r_member"], operation="create"); act("a_c2", "Create two", roles=["r_member"], operation="create")
link("writes", "a_c1", "e_child"); link("writes", "a_c2", "e_child")
act("a_send", "Send crm", roles=["r_member"]); link("reads", "a_send", "fd_email")
act("a_cmt", "Post comment", "f_cmt", roles=["r_member"], operation="create"); link("writes", "a_cmt", "e_cmt")
act("a_shared", "Shared view", "f_share", roles=["r_vis"]); link("reads", "a_shared", "e_x")
node("cs2", "config_setting", "Gate", "f"); link("gated_by", "a_i1", "cs2"); link("gated_by", "a_c1", "cs2"); link("gated_by", "a_shared", "f_share")
node("i_crm", "integration", "CRM", "f", auth_method="api_key", credential_audience=OPEN, personal_data_sent="none"); link("uses", "a_send", "i_crm")
node("i_ai", "integration", "Model API", "f", category="ai_model", monthly_budget="USD 50")
node("i_sdk", "integration", "Crash SDK", "f", client_side_sdk=True)
node("ai2", "ai_feature", "Helper", "f", model_access_control="only admins", disclosure=OPEN, uses_retrieval=True, spend_cap="USD 80 per month")
link("invokes", "a_i1", "ai2"); link("invokes", "a_i2", "ai2"); link("writes", "ai2", "fd_x"); link("reads", "ai2", "e_owned"); link("reads", "ai2", "fd_email")
link("reads", "ai2", "e_x"); link("uses", "ai2", "i_ai"); link("exposes_tool", "ai2", "a_adm")
node("n_pd", "notification", "Owned changed", "f", channel="in_app", personal_data_in_content="includes o"); link("sends", "a_upd", "n_pd"); link("addressed_to", "n_pd", "r_admin")
node("ev2", "event_type", "Secret ev", "f", payload_entities=["Secret"]); link("emits", "a_write", "ev2"); link("delivered_to", "ev2", "r_member")
node("ev3", "event_type", "X ev", "f", payload_entities=["Xthing"]); link("emits", "a_write", "ev3"); link("delivered_to", "ev3", "r_admin")
node("sc2", "service_component", "Edge", "f", network_exposure="public_internet", caller_auth="none"); link("runs_on", "a_pub", "sc2")
node("ds1", "data_source", "Warehouse", "f"); link("connects_to", "a_ds1", "ds1"); link("connects_to", "a_ds2", "ds1")
node("j_p1", "background_job", "Pipe one", "f", pipeline_upstream=["Pipe two"]); node("j_p2", "background_job", "Pipe two", "f", pipeline_upstream=["Pipe one"])
node("j_w", "background_job", "Job w", "f", external_calls=["CRM"]); link("writes", "j_w", "e_x")
node("s_live", "screen", "Live", "f", kind="detail", auth_requirement="signed_in"); link("allowed_for", "s_live", "r_member"); link("listens_to", "s_live", "ev3")
node("s_ent", "screen", "Entry", "f", kind="detail", auth_requirement="signed_in", is_entry=True); link("allowed_for", "s_ent", "r_member")
node("s_staff", "screen", "Staff view", "f", kind="detail", auth_requirement="signed_in"); link("allowed_for", "s_staff", "r_admin"); link("shows", "s_staff", "e_owned")
node("s_show2", "screen", "Show x", "f", kind="detail", auth_requirement="signed_in"); link("allowed_for", "s_show2", "r_member"); link("shows", "s_show2", "e_x")
node("s_feed", "screen", "Feed", "f_cmt", kind="feed", auth_requirement="signed_in"); link("allowed_for", "s_feed", "r_member"); link("shows", "s_feed", "e_cmt")
node("m1", "milestone", "M1"); node("m4", "milestone", "M4", phase="foundational"); node("m10", "milestone", "M10", release_target="production")
link("delivers", "m1", "s_live")
node("jr3", "journey", "Trip"); link("performed_by", "jr3", "r_member"); link("step", "jr3", "s_live", 1)
node("c_walk", "check", "Walk", "m4"); link("verifies", "c_walk", "jr3"); link("verifies", "c_walk", "m4")
link("allowed_for", "s_ent", "r_member", 2)   # duplicate allowed_for with a seq -> XL-007
RAW = ["INSERT INTO plan_link(plan_id,link_type_id,from_node,to_node) VALUES ({PID},'navigates_to',(SELECT id FROM idmap WHERE k='e_x'),(SELECT id FROM idmap WHERE k='s_ent'));",
       "INSERT INTO plan_slot_value(plan_node_id,slot_id,status,reason) VALUES ((SELECT id FROM idmap WHERE k='p'),'product.name','not_needed','x');"]

EXPECT = """R1-G2-XL-004 R1-G2-XL-005 R1-G2-XL-006 R1-G2-XL-007 R1-G2-XL-009 R1-G2-XL-012 R1-G3-104 R1-G3-106 R1-G6-103 R1-G6-105 R1-G6-106 R1-G6-108
R1-G6-112 R1-G6-113 R1-G6-115 R1-G6-118 R1-G6-122 R1-G6-123 R1-G6-126 R1-G6-127 R2-A-005 R2-C-XL-004 XL-005 XL-007 XL-021 XL-041 XL-051 XL-094 XL-096
XL-117 XL-119 XL-120 XL-121 XL-124 XL-125 XL-127 XL-153 XL-180 XL-DATA-003 XL-G5-007 XL-R1-G1-010 XL-R1-G1-012""".split()

q = lambda v: "NULL" if v is None else "'" + str(v).replace("'", "''") + "'"
import os
m = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out", "merged.json")))
lines = ["SET search_path TO onplan_catalog;", "BEGIN;", "DELETE FROM plan WHERE name = 'synth2';",
         f"INSERT INTO plan(name, catalog_version) VALUES ('synth2', {q(m['catalog_version'])});", "CREATE TEMP TABLE idmap(k text PRIMARY KEY, id bigint);"]
PID = "(SELECT max(id) FROM plan WHERE name = 'synth2')"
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
lines.append("SET session_replication_role = replica;"); lines += [x.replace("{PID}", PID) for x in RAW]; lines.append("SET session_replication_role = origin;"); lines.append("COMMIT;")
r = subprocess.run(f"psql {PG} -v ON_ERROR_STOP=1 -q", shell=True, input="\n".join(lines), capture_output=True, text=True)
if r.returncode: sys.exit(r.stderr)
r = subprocess.run(f"psql {PG} -At -F '\t'", shell=True, capture_output=True, text=True,
                   input="SET search_path TO onplan_catalog; SELECT rule_id, message FROM v_xl_more_all v JOIN plan p ON p.id = v.plan_id WHERE p.name = 'synth2' ORDER BY 1, 2;")
if r.returncode: sys.exit(r.stderr)
rows = [l.split("\t") for l in r.stdout.strip().splitlines() if "\t" in l]
got = {x[0] for x in rows}
print("rows", len(rows), "rules fired", len(got))
print("MISSING expected:", sorted(set(EXPECT) - got))
print("fired, not in EXPECT:", sorted(got - set(EXPECT)))
if "-v" in sys.argv:
    for x in rows: print("  ", x[0], "|", x[1])
