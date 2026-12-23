#!/usr/bin/env python3
"""Engine checks + Postgres load for a sample plan (round 2 engine).
Usage: python3 -I check_plan.py <build_dir> <good|broken> [--pg 'psql args']

Round 2 changes (review findings 1, 6, 78):
- fills defaults (default_value, `defaults` selectors) and derive_rules before checking, like a real plan;
- companion rules are tied to the node that triggered them: a required slot is checked on that node
  (or the singleton area/product); a required node must be linked to the trigger (requires.link +
  direction), or sit under it in the tree, or be linked to it; plan-wide feature kinds may be anywhere.
  Satisfactions that only found an unrelated node anywhere are reported as `weak`;
- every firing is counted, not one per rule."""
import sys, os, json, subprocess, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cond, sample_plans

B, which = sys.argv[1], sys.argv[2]
PG = sys.argv[sys.argv.index("--pg") + 1] if "--pg" in sys.argv else None
m = json.load(open(os.path.join(B, "out", "merged.json")))
S, R = m["slots"], m["companion_rules"]
plan = sample_plans.todo_plan(broken=(which == "broken"))
by_type = collections.defaultdict(list)
for s in S.values(): by_type[s["node_type"]].append(s)
nodes = {n["id"]: n for n in plan["nodes"]}
user_set = {(n["id"], k) for n in plan["nodes"] for k in n["values"]}
unknown = sorted({f"{n['type']}.{k}" for n in plan["nodes"] for k in n["values"] if f"{n['type']}.{k}" not in S})

def applies(s, n):
    try: return cond.evaluate(s.get("applies_when_ast") or {"always": True}, plan, n)
    except Exception: return False

# ---- fill defaults, derived and inherited values (three passes so later fills can see earlier ones) ----
first_of = {}
for n in plan["nodes"]: first_of.setdefault(n["type"], n)
def parent_chain(n):
    while n.get("parent"):
        n = nodes[n["parent"]]; yield n
def inherited(s, n):
    """inherits_from: same node type -> same node; singleton type (product/area_*) -> that node;
    otherwise the nearest ancestor of that type. Only copies when value types match."""
    src = S.get(s.get("inherits_from") or "")
    if not src or src["value_type"] != s["value_type"]: return None
    t, key = src["id"].split(".", 1)
    if t == n["type"]: holder = n
    elif t == "product" or t.startswith("area_"): holder = first_of.get(t)
    else: holder = next((a for a in parent_chain(n) if a["type"] == t), None)
    v = (holder or {}).get("values", {}).get(key)
    return None if v in (None, cond.NOT_NEEDED) else v
def first_default(s, n):
    for d in s.get("defaults") or []:
        if cond.evaluate(d.get("when_ast") or {"always": True}, plan, n): return d.get("value")
    return None
filled_by = {}
pre_picked = {}
def recommended(s, n):
    for e in s.get("recommended") or []:
        if cond.evaluate(e.get("when_ast") or {"always": True}, plan, n): return e
    return None
for _ in range(3):
    for n in plan["nodes"]:
        for s in by_type[n["type"]]:
            key = s["id"].split(".", 1)[1]
            if (n["id"], key) in user_set or not applies(s, n): continue
            val, how = None, None
            if s["default_policy"] == "derive" and s.get("derive_rules"):
                hits = [r["value"] for r in s["derive_rules"] if cond.evaluate(r.get("when_ast") or {"always": True}, plan, n)]
                if s["value_type"] == "enum_list": val = sorted(set(hits)) if hits else None
                elif hits: val = hits[0]
                how = "derive"
            if val is None: val, how = inherited(s, n), "inherit"
            if val is None and s["default_policy"] in ("default_accept", "derive", "draft"):
                val, how = first_default(s, n), "defaults"
                if val is None and s["default_policy"] == "default_accept": val, how = s.get("default_value"), "default_value"
            if val is None and s["default_policy"] == "derive" and s.get("derive_fallback") not in (None, "ask"):
                val, how = s["derive_fallback"], "derive_fallback"
            if val is None and s.get("recommended") and (s["default_policy"] == "ask" or (s["default_policy"] == "derive" and s.get("derive_fallback") == "ask")):
                rec = recommended(s, n)
                if rec is not None:
                    val, how = (rec["value"] if "value" in rec else "draft: " + rec["draft"]), "recommended"
                    pre_picked[(n["id"], key)] = {"slot": s["id"], "node": n["id"], "pick": rec.get("value", "draft: " + str(rec.get("draft"))), "reason": rec.get("reason")}
            if val is not None: n["values"][key] = val; filled_by[(n["id"], key)] = how
fill_stats = dict(collections.Counter(filled_by.values()))

# ---- 'not needed' only where the catalog allows it ----
not_needed_refused = []
for n in plan["nodes"]:
    for s in by_type[n["type"]]:
        key = s["id"].split(".", 1)[1]
        if n["values"].get(key) != cond.NOT_NEEDED: continue
        if not s.get("not_needed_allowed", True):
            not_needed_refused.append(f"{s['id']} on {n['id']}: never allowed"); continue
        ast = s.get("not_needed_allowed_when_ast")
        if ast and not cond.evaluate(ast, plan, n):
            not_needed_refused.append(f"{s['id']} on {n['id']}: not allowed when '{s['not_needed_allowed_when']}' is false")

# ---- applicability and question count ----
counts = collections.Counter(); per_type = collections.defaultdict(collections.Counter); open_ask = []
for n in plan["nodes"]:
    for s in by_type[n["type"]]:
        if not applies(s, n): continue
        key = s["id"].split(".", 1)[1]; pol = s["default_policy"]
        counts[pol] += 1; per_type[n["type"]][pol] += 1
        if pol in ("ask", "draft") and key not in n["values"] and s.get("inherits_from") and inherited(s, n) is not None: continue
        if (n["id"], key) in pre_picked: continue
        if pol == "ask" and key not in n["values"]: open_ask.append(s["id"])
        if pol == "derive" and key not in n["values"] and s.get("derive_fallback") == "ask": open_ask.append(s["id"] + " (derive fallback)")

# ---- companion rules, tied to the trigger node ----
links_from = collections.defaultdict(list); links_to = collections.defaultdict(list)
for l in plan["links"]:
    links_from[l["from"]].append(l); links_to[l["to"]].append(l)
children = collections.defaultdict(list)
for n in plan["nodes"]:
    if n.get("parent"): children[n["parent"]].append(n["id"])
def subtree(nid):
    out, stack = [], list(children[nid])
    while stack:
        x = stack.pop(); out.append(x); stack += children[x]
    return out
def matches(n, rq, ast):
    if n["type"] != rq.get("node_type"): return False
    if rq.get("kind") and n.get("kind") != rq["kind"]: return False
    return cond.evaluate(ast, plan, n) if ast else True
def neighbours(nid):
    return [nodes[c] for c in subtree(nid)] + [nodes[l["to"]] for l in links_from[nid]] + [nodes[l["from"]] for l in links_to[nid]]
def satisfied(r, trig):
    rq, ast = r["requires"], r.get("requires_ast")
    if rq.get("slot"):
        t, key = rq["slot"].split(".", 1)
        if trig["type"] == t: return "strong" if key in trig["values"] else None
        if t == "product" or t.startswith("area_"):
            tgt = next((x for x in plan["nodes"] if x["type"] == t), None)
            return "strong" if tgt and key in tgt["values"] else None
        cands = [c for c in neighbours(trig["id"]) if c["type"] == t]
        if cands: return "strong" if any(key in c["values"] for c in cands) else None
        return "weak" if any(key in x["values"] for x in plan["nodes"] if x["type"] == t) else None
    if rq.get("link"):
        d = rq.get("direction", "outgoing")
        ls = links_from[trig["id"]] if d != "incoming" else links_to[trig["id"]]
        ends = [nodes[l["to"] if d != "incoming" else l["from"]] for l in ls if l["type"] == rq["link"]]
        return "strong" if any(matches(e, rq, ast) for e in ends) else None
    nt = rq.get("node_type", "")
    if nt in ("feature", "product") or nt.startswith("area_"):
        return "strong" if any(matches(x, rq, ast) for x in plan["nodes"]) else None
    if any(matches(x, rq, ast) for x in neighbours(trig["id"])): return "strong"
    return "weak" if any(matches(x, rq, ast) for x in plan["nodes"]) else None

fired, unmet, weak = 0, [], []
for r in R.values():
    w = r["when"]
    for n in plan["nodes"]:
        if n["type"] != w["node_type"] or (w.get("kind") and n.get("kind") != w["kind"]): continue
        try:
            if not cond.evaluate(r.get("when_ast") or {"always": True}, plan, n): continue
        except Exception: continue
        fired += 1
        res = satisfied(r, n)
        if res is None: unmet.append((r["id"], r["severity"], n["id"], r["name"]))
        elif res == "weak": weak.append((r["id"], n["id"], r["name"]))

rule_questions, build_gaps = [], []
for rid, sev, nid, name in unmet:
    rq = R[rid]["requires"]
    if rq.get("slot") and S[rq["slot"]]["default_policy"] in ("default_accept", "derive", "draft"): continue
    if rq.get("node_type") in ("milestone", "check") or (rq.get("slot") or "").split(".")[0] in ("milestone", "check"):
        build_gaps.append(f"{rid} on {nid}: {name}")   # work the planner adds to the build plan, not a user question
    else:
        rule_questions.append(f"{rid} on {nid}: {name}")

result = {"plan": which, "nodes": len(plan["nodes"]), "links": len(plan["links"]),
          "applicable_slots": dict(counts), "per_type": {k: dict(v) for k, v in per_type.items()},
          "ask_questions": sorted(set(open_ask)), "rule_questions": rule_questions, "build_gaps": build_gaps,
          "questions_total": len(set(open_ask)),   # questions with no pre-picked answer
          "rule_picks": [f"add what it requires ({q})" for q in rule_questions],   # a missing companion item is pre-picked as "add it"
          "to_review_pre_picked": len(pre_picked) + len(rule_questions),
          "filled_by": fill_stats, "pre_picked": sorted(pre_picked.values(), key=lambda x: x["slot"]),
          "pre_picked_count": len(pre_picked), "open_questions_without_pick": sorted(set(open_ask)), "not_needed_refused": not_needed_refused,
          "companion_firings": fired, "companion_unmet": unmet, "companion_weak": weak,
          "unknown_slot_keys_in_sample": unknown}

if PG:
    def sql(s):
        r = subprocess.run(f"psql {PG} -v ON_ERROR_STOP=1 -At -F '\t'", shell=True, input=s, capture_output=True, text=True)
        if r.returncode: raise SystemExit(r.stderr)
        return r.stdout
    q = lambda v: "NULL" if v is None else "'" + str(v).replace("'", "''") + "'"
    name = q("todo-" + which)
    raw = sample_plans.todo_plan(broken=(which == "broken"))
    lines = ["SET search_path TO onplan_catalog;", "BEGIN;", f"DELETE FROM plan WHERE name = {name};",
             f"INSERT INTO plan(name, catalog_version) VALUES ({name}, {q(m['catalog_version'])});",
             "CREATE TEMP TABLE idmap(k text PRIMARY KEY, id bigint);"]
    for n in raw["nodes"]:
        parent = f"(SELECT id FROM idmap WHERE k = {q(n['parent'])})" if n["parent"] else "NULL"
        lines.append(f"WITH ins AS (INSERT INTO plan_node(plan_id,node_type_id,kind,name,parent_id) VALUES ((SELECT max(id) FROM plan WHERE name = {name}),{q(n['type'])},{q(n['kind'])},{q(n['name'])},{parent}) RETURNING id) INSERT INTO idmap SELECT {q(n['id'])}, id FROM ins;")
        for k, v in n["values"].items():
            sid = f"{n['type']}.{k}"
            if sid in S and v == cond.NOT_NEEDED:
                lines.append(f"INSERT INTO plan_slot_value(plan_node_id,slot_id,status,value,reason,decided_by) VALUES ((SELECT id FROM idmap WHERE k = {q(n['id'])}),{q(sid)},'not_needed',NULL,'marked not needed in sample','user');")
            elif sid in S:
                lines.append(f"INSERT INTO plan_slot_value(plan_node_id,slot_id,status,value,decided_by) VALUES ((SELECT id FROM idmap WHERE k = {q(n['id'])}),{q(sid)},'filled',{q(json.dumps(v))}::jsonb,'user');")
    for l in raw["links"]:
        lines.append(f"INSERT INTO plan_link(plan_id,link_type_id,from_node,to_node,seq) VALUES ((SELECT max(id) FROM plan WHERE name = {name}),{q(l['type'])},(SELECT id FROM idmap WHERE k = {q(l['from'])}),(SELECT id FROM idmap WHERE k = {q(l['to'])}),{q(l['seq'])});")
    lines.append("COMMIT;")
    sql("\n".join(lines))
    has_more = sql("SELECT to_regclass('onplan_catalog.v_xl_more_all') IS NOT NULL;").strip() == "t"
    views = "SELECT plan_id, rule_id, message FROM v_xl_all" + (" UNION ALL SELECT plan_id, rule_id, message FROM v_xl_more_all" if has_more else "")
    out = sql(f"SET search_path TO onplan_catalog; SET jit = off; SELECT DISTINCT rule_id, message FROM ({views}) v JOIN plan p ON p.id = v.plan_id WHERE p.name = {name} ORDER BY rule_id;")
    result["sql_violations"] = [line.split("\t") for line in out.strip().splitlines() if line and line not in ("SET",)]
    def refused(stmt):
        r = subprocess.run(f"psql {PG} -At -v ON_ERROR_STOP=1", shell=True, capture_output=True, text=True, input="SET search_path TO onplan_catalog; BEGIN; " + stmt + " ROLLBACK;")
        return r.returncode != 0
    sel = f"FROM plan p JOIN plan_node n ON n.plan_id=p.id WHERE p.name={name}"
    result["db_refuses"] = {
        "reversed_link_action_calls_screen": refused(f"INSERT INTO plan_link(plan_id,link_type_id,from_node,to_node) SELECT p.id,'calls',a.id,b.id FROM plan p JOIN plan_node a ON a.plan_id=p.id AND a.node_type_id='action' JOIN plan_node b ON b.plan_id=p.id AND b.node_type_id='screen' WHERE p.name={name} LIMIT 1;"),
        "entity_navigates_to_screen": refused(f"INSERT INTO plan_link(plan_id,link_type_id,from_node,to_node) SELECT p.id,'navigates_to',a.id,b.id FROM plan p JOIN plan_node a ON a.plan_id=p.id AND a.node_type_id='data_entity' JOIN plan_node b ON b.plan_id=p.id AND b.node_type_id='screen' WHERE p.name={name} LIMIT 1;"),
        "enum_value_not_in_catalog": refused(f"UPDATE plan_slot_value SET value='\"banana\"'::jsonb WHERE slot_id='screen.kind' AND plan_node_id IN (SELECT n.id {sel});"),
        "bool_slot_given_text": refused(f"UPDATE plan_slot_value SET value='\"yes\"'::jsonb WHERE slot_id='screen.is_entry' AND plan_node_id IN (SELECT n.id {sel});"),
        "duplicate_link": refused(f"INSERT INTO plan_link(plan_id,link_type_id,from_node,to_node) SELECT l.plan_id,l.link_type_id,l.from_node,l.to_node FROM plan_link l JOIN plan p ON p.id=l.plan_id WHERE p.name={name} AND l.seq IS NULL LIMIT 1;"),
        "slot_on_wrong_node_type": refused(f"INSERT INTO plan_slot_value(plan_node_id,slot_id,status,value) SELECT n.id,'action.kind','filled','\"http_endpoint\"'::jsonb {sel} AND n.node_type_id='screen' LIMIT 1;"),
    }
print(json.dumps(result, indent=1))
