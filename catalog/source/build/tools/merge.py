#!/usr/bin/env python3
"""Merge catalog fragments, validate every reference, write build/out/merged.json and problems.txt.
Usage: python3 -I merge.py <build_dir>"""
STRICT_REC = __import__('os').environ.get('ONPLAN_STRICT_REC', '1') != '0'   # every question must carry a recommended answer
import sys, os, json, glob, collections, re
import yaml
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cond

B = sys.argv[1]
core = yaml.safe_load(open(os.path.join(B, "core.yaml")))
SEED_KINDS = """sign_up sign_in_password sign_in_magic_link sign_in_oauth sign_in_passkey mfa password_reset
email_verification sign_out session_management account_settings email_change account_deletion data_export profile
teams_orgs invitations roles_permissions user_generated_content comments content_moderation reporting_abuse
blocking_users search file_upload media_processing notifications_center messaging_chat realtime_updates
payments_one_time subscriptions refunds invoicing marketplace_payouts checkout_cart inventory shipping
scheduling_booking calendar_sync maps_location public_api api_keys outbound_webhooks inbound_webhooks import_csv
export_reports dashboard_analytics audit_log admin_console feature_flags onboarding help_support email_campaigns
sms_messaging push_notifications ai_chat_assistant ai_generation ai_agent_tools federation offline_sync cli_tool custom""".split()

problems = collections.defaultdict(list)
def P(cat, msg): problems[cat].append(msg)

node_types = {n["id"]: n for n in core["node_types"]}
link_types = {l["id"]: l for l in core["link_types"]}
aliases = core.get("source_aliases", {})

sources, kinds, slots, crs, xls, arules, proposals = {}, {}, {}, {}, {}, [], []
for k in SEED_KINDS:
    kinds[k] = {"id": k, "name": k.replace("_", " ").capitalize(), "origin": "seed", "basis": "practice", "citations": []}

frag_files = sorted(glob.glob(os.path.join(B, "fragments", "*.yaml")))
for f in frag_files:
    g = os.path.basename(f)[:-5]
    d = yaml.safe_load(open(f))
    for s in d.get("sources") or []:
        sid = aliases.get(s["id"], s["id"])
        s = dict(s, id=sid)
        if sid in sources:
            if (sources[sid].get("url") or "").rstrip("/") != (s.get("url") or "").rstrip("/"):
                sources[sid].setdefault("alt_urls", [])
                if s.get("url") and s["url"] not in sources[sid]["alt_urls"]:
                    sources[sid]["alt_urls"].append(s["url"])
            sources[sid].setdefault("groups", []).append(g)
        else:
            s["groups"] = [g]; sources[sid] = s
    for k in d.get("feature_kinds") or []:
        if k["id"] in kinds and kinds[k["id"]].get("origin") != "seed":
            kinds[k["id"]].setdefault("groups", []).append(g)
            kinds[k["id"]]["citations"] = (kinds[k["id"]].get("citations") or []) + (k.get("citations") or [])
        else:
            kinds[k["id"]] = dict(k, origin=g, groups=[g])
    for s in d.get("slots") or []:
        if s["id"] in slots:
            P("duplicate_slot", f"{s['id']} in {g} and {slots[s['id']]['group']}")
            continue
        s["group"] = g; slots[s["id"]] = s
    for r in d.get("companion_rules") or []:
        if r["id"] in crs:
            P("duplicate_rule_id", f"{r['id']} in {g}"); continue
        r["group"] = g; crs[r["id"]] = r
    for x in d.get("crosslink_rules") or []:
        if x["id"] in xls:
            P("duplicate_xl_id", f"{x['id']} in {g}"); continue
        x["group"] = g; xls[x["id"]] = x
    for a in d.get("authoring_rules") or []:
        a["group"] = g; arules.append(a)
    for p in d.get("proposals") or []:
        p["group"] = g; proposals.append(p)

# ---- apply fixes overlay ----
fx = {"fixes": [], "distinct_pairs": []}
for ff in sorted(glob.glob(os.path.join(B, "fixes*.yaml"))):
    y = yaml.safe_load(open(ff)) or {}
    for f_ in y.get("fixes") or []:
        f_["file"] = os.path.basename(ff); fx["fixes"].append(f_)
    fx["distinct_pairs"] += y.get("distinct_pairs") or []
    for sf in y.get("source_fixes") or []:
        sf["file"] = os.path.basename(ff); fx.setdefault("source_fixes", []).append(sf)
TARGETS = {"rule": crs, "slot": slots, "xl": xls, "kind": kinds}
applied = []
aliases_out = {}
set_log = {}
def _set(obj, path, value):
    parts = path.split(".")
    if parts[0] == "derive_rules_append":      # appended to derive_rules after all fixes (round 3)
        obj.setdefault("_derive_append", []).extend(value if isinstance(value, list) else [value]); return
    for q in parts[:-1]: obj = obj.setdefault(q, {})
    if parts[-1] == "enum_values" and isinstance(obj.get("enum_values"), list) and isinstance(value, list):
        merged_vals = list(obj["enum_values"])
        for v in value:
            if v not in merged_vals: merged_vals.append(v)
        value = merged_vals   # enum lists are unioned across fix files, never shrunk
    if parts[-1] == "default_value" and value is None:
        obj.pop("default_value", None); return
    obj[parts[-1]] = value
for f_ in fx.get("fixes") or []:
    if f_["op"] == "replace_in_conditions":
        rx = re.compile(f_["pattern"]); n = 0
        for s_ in slots.values():
            if isinstance(s_.get("applies_when"), str):
                new = rx.sub(f_["replace"], s_["applies_when"]); n += new != s_["applies_when"]; s_["applies_when"] = new
        for r_ in crs.values():
            for part in ("when", "requires"):
                c_ = r_[part].get("condition")
                if isinstance(c_, str):
                    new = rx.sub(f_["replace"], c_); n += new != c_; r_[part]["condition"] = new
        applied.append(f"{f_['pattern']} -> {n} conditions")
        continue
    coll = TARGETS[f_["target"]]
    if f_["id"] not in coll:
        P("fix_target_missing", f"{f_['target']} {f_['id']}"); continue
    if f_["op"] == "drop":
        coll.pop(f_["id"]); applied.append(f"drop {f_['id']}")
        if f_.get("alias_of"): aliases_out[f_["id"]] = {"alias_of": f_["alias_of"], "target": f_["target"], "reason": f_.get("reason"), "file": f_.get("file")}
    elif f_["op"] == "set":
        key = (f_["target"], f_["id"], f_["path"])
        rnd = lambda fn: (fn or "").split("_")[1] if (fn or "").count("_") >= 2 else "r0"
        if key in set_log and set_log[key][0] != f_.get("file") and rnd(set_log[key][0]) == rnd(f_.get("file")) and f_["path"] != "enum_values" \
           and json.dumps(set_log[key][1], sort_keys=True, default=str) != json.dumps(f_["value"], sort_keys=True, default=str):
            P("fix_conflict", f"{key} set by {set_log[key][0]} and {f_.get('file')} (later wins)")
        set_log[key] = (f_.get("file"), f_["value"])
        _set(coll[f_["id"]], f_["path"], f_["value"]); applied.append(f"set {f_['id']}.{f_['path']}")
    elif f_["op"] == "add":
        coll[f_["id"]] = f_["value"]; applied.append(f"add {f_['id']}")
distinct = {frozenset(p) for p in fx.get("distinct_pairs") or []}
for sf in fx.get("source_fixes") or []:
    sid = aliases.get(sf["id"], sf["id"])
    if sid not in sources: P("fix_target_missing", f"source {sid}"); continue
    for k_, v_ in (sf.get("set") or {}).items():
        if k_ == "url" and sources[sid].get("url") and sources[sid]["url"] != v_:
            sources[sid].setdefault("alt_urls", [])
            if sources[sid]["url"] not in sources[sid]["alt_urls"]: sources[sid]["alt_urls"].append(sources[sid]["url"])
        sources[sid][k_] = v_
    applied.append(f"source {sid}")

for s_ in slots.values():
    if s_.get("_derive_append"):
        have = {json.dumps(r_, sort_keys=True, default=str) for r_ in s_.get("derive_rules") or []}
        s_["derive_rules"] = (s_.get("derive_rules") or []) + [r_ for r_ in s_.pop("_derive_append") if json.dumps(r_, sort_keys=True, default=str) not in have]

# fix citation source aliases
def cits(obj):
    out = []
    for c in obj.get("citations") or []:
        c = dict(c); c["source"] = aliases.get(c.get("source"), c.get("source")); out.append(c)
    obj["citations"] = out
    return out

def check_cits(obj, where):
    for c in cits(obj):
        if c["source"] not in sources:
            P("unknown_source", f"{where}: {c['source']}")
        if not c.get("section"):
            P("citation_no_section", f"{where}: {c['source']}")
    if obj.get("basis") == "source" and not obj.get("citations"):
        P("source_basis_without_citation", where)

def _mixed_precedence(expr):
    toks = cond.tokenize(expr); depth = 0; seen = [set()]
    for k, v in toks:
        if k == "(": depth += 1; seen.append(set())
        elif k == ")":
            depth -= 1; seen.pop()
        elif k in ("and", "or"): seen[-1].add(k)
        if seen and len(seen[-1]) == 2: return True
    return False
def check_cond(expr, where, ctx_type=None):
    if expr in (None, "always"):
        return {"always": True}
    try:
        if _mixed_precedence(expr): P("cond_mixed_and_or_without_parens", f"{where}: {expr}")
    except cond.CondError:
        pass
    try:
        ast = cond.parse(expr)
    except cond.CondError as e:
        P("cond_parse", f"{where}: {e} :: {expr}"); return None
    for p in cond.paths(ast):
        if p == "node_type":
            continue
        t, key = p.split(".", 1)
        if t not in node_types:
            P("cond_unknown_type", f"{where}: {p}")
        elif key not in ("kind", "not_needed") and p not in slots:
            P("cond_unknown_slot", f"{where}: {p}")
    for p, op, lit in cond.literals(ast):
        if p == "node_type":
            if lit not in node_types: P("cond_bad_node_type", f"{where}: {lit}")
            continue
        if p.endswith(".kind") and p.split(".")[0] == "feature":
            if lit not in kinds: P("cond_unknown_kind", f"{where}: {lit}")
            continue
        s = slots.get(p)
        if s and s.get("enum_values") and isinstance(lit, str) and lit not in [str(v) for v in s["enum_values"]]:
            P("cond_value_not_in_enum", f"{where}: {p} {op} {lit!r} (allowed {s['enum_values'][:12]})")
        if s and s.get("value_type") == "bool" and op in ("=", "!=") and not isinstance(lit, bool):
            P("cond_bool_compare", f"{where}: {p} {op} {lit!r}")
    return ast

# feature.kind enum from feature_kinds (keeps them in step)
if "feature.kind" in slots:
    slots["feature.kind"]["enum_values"] = sorted(kinds)

# slots
for sid, s in slots.items():
    w = f"slot {sid}"
    if s["node_type"] not in node_types: P("slot_bad_node_type", w)
    if not sid.startswith(s["node_type"] + "."): P("slot_id_prefix", w)
    if s.get("value_type") not in core["value_types"]: P("slot_bad_value_type", f"{w}: {s.get('value_type')}")
    if s.get("default_policy") not in core["default_policies"]: P("slot_bad_default_policy", f"{w}: {s.get('default_policy')}")
    if s.get("default_value", "x") is None: s.pop("default_value")
    if s.get("default_policy") == "default_accept" and "default_value" not in s and not s.get("defaults") and not s.get("inherits_from"): P("default_accept_no_value", w)
    if s.get("value_type") in ("enum", "enum_list") and not s.get("enum_values"): P("enum_no_values", w)
    if s.get("value_type") in ("ref", "ref_list"):
        rt = s.get("ref_type")
        rts = rt if isinstance(rt, list) else [rt]
        for r in rts:
            if r not in node_types and r not in ("any_design_node", "any_node"): P("bad_ref_type", f"{w}: {r}")
    if s.get("value_type") == "enum" and "default_value" in s and s.get("enum_values") and s["default_value"] not in s["enum_values"]:
        P("default_not_in_enum", f"{w}: {s['default_value']!r}")
    if s.get("value_type") == "enum_list" and isinstance(s.get("default_value"), list) and s.get("enum_values"):
        bad = [v for v in s["default_value"] if v not in s["enum_values"]]
        if bad: P("default_not_in_enum", f"{w}: {bad}")
    check_cits(s, w)
    s["applies_when_ast"] = check_cond(s.get("applies_when"), w)
    for i_, d_ in enumerate(s.get("defaults") or []):
        if isinstance(d_, dict) and d_.get("when"): d_["when_ast"] = check_cond(d_["when"], f"{w} defaults[{i_}]")
    for i_, d_ in enumerate(s.get("derive_rules") or []):
        if isinstance(d_, dict) and (d_.get("when") or d_.get("condition")): d_["when_ast"] = check_cond(d_.get("when") or d_.get("condition"), f"{w} derive_rules[{i_}]")
    if s.get("not_needed_allowed_when"): s["not_needed_allowed_when_ast"] = check_cond(s["not_needed_allowed_when"], f"{w} not_needed_allowed_when")
    # round 4: every question carries a recommended (pre-picked) answer
    rec_ = s.get("recommended")
    is_q = s.get("default_policy") == "ask" or (s.get("default_policy") == "derive" and s.get("derive_fallback") == "ask")
    if is_q and not rec_ and STRICT_REC: P("question_without_recommendation", w)
    if rec_ is not None:
        if not isinstance(rec_, list) or not rec_: P("recommended_not_list", w); rec_ = []
        for i_, e_ in enumerate(rec_):
            wi = f"{w} recommended[{i_}]"
            if not isinstance(e_, dict): P("recommended_bad_entry", wi); continue
            if ("value" in e_) == ("draft" in e_): P("recommended_needs_value_or_draft", wi)
            if not str(e_.get("reason") or "").strip(): P("recommended_without_reason", wi)
            elif len(str(e_["reason"]).split()) > 25: P("recommended_reason_too_long", wi)
            if e_.get("when"): e_["when_ast"] = check_cond(e_["when"], wi)
            elif i_ != len(rec_) - 1: P("recommended_unconditional_not_last", wi)
            if i_ == len(rec_) - 1 and e_.get("when"): P("recommended_no_fallback", wi)
            if "value" in e_:
                v_, vt_, ev_ = e_["value"], s.get("value_type"), s.get("enum_values")
                if vt_ == "enum" and ev_ and v_ not in ev_: P("recommended_not_in_enum", f"{wi}: {v_!r}")
                if vt_ == "enum_list":
                    if not isinstance(v_, list): P("recommended_enum_list_not_list", f"{wi}: {v_!r}")
                    elif ev_ and [x for x in v_ if x not in ev_]: P("recommended_not_in_enum", f"{wi}: {[x for x in v_ if x not in ev_]}")
                if vt_ == "bool" and not isinstance(v_, bool): P("recommended_bool_not_bool", f"{wi}: {v_!r}")
                if vt_ == "number" and not isinstance(v_, (int, float)): P("recommended_number_not_number", f"{wi}: {v_!r}")
    if s.get("inherits_from") and isinstance(s["inherits_from"], str) and s["inherits_from"] not in slots and "." in s["inherits_from"]:
        P("inherits_unknown_slot", f"{w}: {s['inherits_from']}")
    if s.get("basis") == "source" and s.get("citations") and all(sources.get(c["source"], {}).get("kind") == "internal" for c in s["citations"]):
        P("source_basis_internal_only", w)

for kid, k in kinds.items():
    check_cits(k, f"kind {kid}")

# companion rules
def ckey(r):
    w, q = r["when"], r["requires"]
    return (w.get("node_type"), w.get("kind"), re.sub(r"\s+", " ", str(w.get("condition") or "")),
            q.get("node_type"), q.get("kind"), q.get("slot"))
seen = {}
for rid, r in crs.items():
    w = f"rule {rid}"
    wh, rq = r["when"], r["requires"]
    if wh.get("node_type") not in node_types: P("rule_bad_when_type", f"{w}: {wh.get('node_type')}")
    if wh.get("kind") and wh["kind"] not in kinds: P("rule_unknown_kind", f"{w}: when kind {wh['kind']}")
    if rq.get("node_type") and rq["node_type"] not in node_types: P("rule_bad_requires_type", f"{w}: {rq.get('node_type')}")
    if rq.get("kind") and rq["kind"] not in kinds: P("rule_unknown_kind", f"{w}: requires kind {rq['kind']}")
    if rq.get("slot") and rq["slot"] not in slots: P("rule_unknown_slot", f"{w}: requires slot {rq['slot']}")
    if rq.get("link") and rq["link"] not in link_types: P("rule_unknown_link", f"{w}: {rq['link']}")
    if not (rq.get("node_type") or rq.get("slot")): P("rule_requires_empty", w)
    if r.get("chain_from") and r["chain_from"] not in crs: P("rule_bad_chain", f"{w}: {r['chain_from']}")
    if r.get("severity") not in core["severities"]["companion"]: P("rule_bad_severity", f"{w}: {r.get('severity')}")
    check_cits(r, w)
    r["when_ast"] = check_cond(wh.get("condition"), w + " when")
    if rq.get("condition"): r["requires_ast"] = check_cond(rq.get("condition"), w + " requires")
    k = ckey(r)
    if k in seen and frozenset((rid, seen[k])) not in distinct: P("rule_duplicate_trigger_target", f"{rid} == {seen[k]} {k}")
    else: seen[k] = rid

# crosslink rules
for xid, x in xls.items():
    w = f"xl {xid}"
    at = x.get("applies_to")
    for a in (at if isinstance(at, list) else [at]):
        if a not in node_types and a not in ("graph", "plan", "any", "*any", "link", "links"):
            P("xl_bad_applies_to", f"{w}: {a}")
    for u in x.get("uses_slots") or []:
        if u not in slots and not u.endswith(".kind"): P("xl_unknown_slot", f"{w}: {u}")
    if x.get("severity") not in core["severities"]["crosslink"]: P("xl_bad_severity", f"{w}: {x.get('severity')}")
    check_cits(x, w)

# unused sources
used = collections.Counter()
for coll in (slots.values(), crs.values(), xls.values(), kinds.values(), arules):
    for o in coll:
        for c in o.get("citations") or []: used[c["source"]] += 1
for sid in sources:
    if not used[sid]: P("unused_source", sid)

out = {"catalog_version": core["catalog_version"], "node_types": core["node_types"], "link_types": core["link_types"],
       "sources": sources, "feature_kinds": kinds, "slots": slots, "companion_rules": crs, "crosslink_rules": xls,
       "authoring_rules": arules, "proposals": proposals, "fixes_applied": applied, "aliases": aliases_out, "source_use": dict(used)}
os.makedirs(os.path.join(B, "out"), exist_ok=True)
json.dump(out, open(os.path.join(B, "out", "merged.json"), "w"), indent=1, default=str)
with open(os.path.join(B, "out", "problems.txt"), "w") as fh:
    for cat in sorted(problems):
        fh.write(f"## {cat} ({len(problems[cat])})\n")
        for m in problems[cat]: fh.write(f"- {m}\n")
print("fragments:", len(frag_files), "sources:", len(sources), "kinds:", len(kinds), "slots:", len(slots),
      "companion:", len(crs), "crosslink:", len(xls), "authoring:", len(arules), "proposals:", len(proposals))
for cat in sorted(problems): print(f"{cat}: {len(problems[cat])}")
