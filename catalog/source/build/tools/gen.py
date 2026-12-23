#!/usr/bin/env python3
"""Generate catalog.yaml, catalog.md, db/schema.sql, db/seed.sql from build/out/merged.json.
Usage: python3 -I gen.py <build_dir> <deliver_dir>"""
import re as _re_sp
import sys, os, json, collections, datetime
import yaml

B, D = sys.argv[1], sys.argv[2]
m = json.load(open(os.path.join(B, "out", "merged.json")))
VER = m["catalog_version"]
os.makedirs(os.path.join(D, "db"), exist_ok=True)

def q(v):
    if v is None: return "NULL"
    if isinstance(v, bool): return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"
def qj(v):
    return "NULL" if v is None else q(json.dumps(v, ensure_ascii=False)) + "::jsonb"
def qa(lst):
    if not lst: return "'{}'::text[]"
    return "ARRAY[" + ",".join(q(x) for x in lst) + "]::text[]"

# ---------------- catalog.yaml (normalized, machine-readable) ----------------
def strip(o, drop=("group",)):
    return {k: v for k, v in o.items() if k not in drop}
cat = {
    "catalog_version": VER,
    "generated": datetime.date.today().isoformat(),
    "layout": "typed graph with containment tree (requirements traceability pattern: typed nodes with required slots, typed links, requirement -> design -> build -> check)",
    "node_types": m["node_types"], "link_types": m["link_types"],
    "feature_kinds": [strip(k, ("groups",)) for k in m["feature_kinds"].values()],
    "slots": [strip(s) for s in m["slots"].values()],
    "companion_rules": [strip(r) for r in m["companion_rules"].values()],
    "crosslink_rules": [strip(x) for x in m["crosslink_rules"].values()],
    "authoring_rules": [strip(a) for a in m["authoring_rules"]],
    "sources": [strip(s, ("groups",)) for s in m["sources"].values()],
}
with open(os.path.join(D, "catalog.yaml"), "w") as fh:
    fh.write("# onplan requirements catalog, machine-readable. Generated from build/fragments by build/tools/gen.py. Do not hand-edit; edit fragments or fixes.yaml.\n")
    yaml.safe_dump(cat, fh, sort_keys=False, allow_unicode=True, width=120)

# ---------------- SQL schema ----------------
schema = r"""-- onplan requirements database: schema (PostgreSQL 14+)
-- Layout: typed graph with a containment tree, the pattern used by requirements traceability tools
-- (DOORS, Jama, Polarion): typed nodes with required slots, typed links, requirement -> design -> build -> check.
-- Two parts: the CATALOG (frozen, versioned, hand-reviewed) and the PLAN (one row set per user project).
BEGIN;
CREATE SCHEMA IF NOT EXISTS onplan_catalog;
SET search_path TO onplan_catalog, public;

-- ================= CATALOG =================
CREATE TABLE catalog_version (
  version     text PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  frozen      boolean NOT NULL DEFAULT false,
  notes       text
);

CREATE TABLE source (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  version     text,
  publisher   text,
  kind        text NOT NULL,          -- standard | law | regulation | platform_policy | vendor_doc | practice_guide | dataset | spec | internal
  url         text,
  alt_urls    text[] NOT NULL DEFAULT '{}',
  license     text,
  retrieved   date
);

CREATE TABLE node_type (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  scope         text NOT NULL CHECK (scope IN ('singleton','per_item')),
  layer         text NOT NULL CHECK (layer IN ('requirement','design','build','verify')),
  description   text,
  applies_when  text,
  applies_when_ast jsonb
);

CREATE TABLE link_type (
  id          text PRIMARY KEY,
  description text,
  ordered     boolean NOT NULL DEFAULT false
);

-- allowed endpoint types per link type; node_type_id NULL with wildcard set means any / any design node
CREATE TABLE link_type_endpoint (
  link_type_id  text NOT NULL REFERENCES link_type(id),
  side          text NOT NULL CHECK (side IN ('from','to')),
  node_type_id  text REFERENCES node_type(id),
  wildcard      text CHECK (wildcard IN ('*any','*design')),
  CHECK ((node_type_id IS NULL) <> (wildcard IS NULL))
);
CREATE INDEX ON link_type_endpoint(link_type_id, side);

CREATE TABLE feature_kind (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  description text,
  basis       text NOT NULL DEFAULT 'practice' CHECK (basis IN ('source','practice')),
  origin      text
);

CREATE TABLE slot (
  id                 text PRIMARY KEY,                 -- <node_type>.<key>
  catalog_version    text NOT NULL REFERENCES catalog_version(version),
  node_type_id       text NOT NULL REFERENCES node_type(id),
  key                text NOT NULL,
  name               text NOT NULL,
  question           text NOT NULL,
  guidance           text,
  value_type         text NOT NULL CHECK (value_type IN ('text','enum','enum_list','bool','number','duration','ref','ref_list','url','json')),
  enum_values        jsonb,
  ref_types          text[] NOT NULL DEFAULT '{}',
  applies_when       text NOT NULL DEFAULT 'always',
  applies_when_ast   jsonb NOT NULL,
  not_needed_allowed boolean NOT NULL DEFAULT true,
  default_policy     text NOT NULL CHECK (default_policy IN ('ask','draft','default_accept','derive')),
  default_value      jsonb,
  check_hint         text,
  basis              text NOT NULL CHECK (basis IN ('source','practice')),
  author_group       text,
  review_group       text,
  inherits_from      text,                 -- app-wide slot this per-item slot overrides
  extra              jsonb NOT NULL DEFAULT '{}'::jsonb,  -- defaults selectors, derive_rules, derive_fallback, recommended (pre-picked answer for questions), enum_labels, not_needed_allowed_when, duty_holder, tags
  introduced_in      text NOT NULL,
  deprecated_in      text,
  replaced_by        text,
  UNIQUE (node_type_id, key),
  CHECK (id = node_type_id || '.' || key),
  CHECK (default_policy <> 'default_accept' OR default_value IS NOT NULL)
);

CREATE TABLE companion_rule (
  id                 text PRIMARY KEY,
  catalog_version    text NOT NULL REFERENCES catalog_version(version),
  name               text NOT NULL,
  when_node_type     text NOT NULL REFERENCES node_type(id),
  when_kind          text REFERENCES feature_kind(id),
  when_condition     text,
  when_ast           jsonb NOT NULL,
  requires_node_type text REFERENCES node_type(id),
  requires_kind      text REFERENCES feature_kind(id),
  requires_slot      text REFERENCES slot(id),
  requires_link      text REFERENCES link_type(id),
  requires_direction text,
  requires_condition text,
  requires_ast       jsonb,
  question           text NOT NULL,
  severity           text NOT NULL CHECK (severity IN ('must','should','legal_conditional')),
  chain_from         text REFERENCES companion_rule(id) DEFERRABLE INITIALLY DEFERRED,
  basis              text NOT NULL CHECK (basis IN ('source','practice')),
  author_group       text,
  extra              jsonb NOT NULL DEFAULT '{}'::jsonb,
  introduced_in      text NOT NULL,
  deprecated_in      text,
  replaced_by        text,
  CHECK (requires_node_type IS NOT NULL OR requires_slot IS NOT NULL)
);

CREATE TABLE crosslink_rule (
  id              text PRIMARY KEY,
  catalog_version text NOT NULL REFERENCES catalog_version(version),
  name            text NOT NULL,
  description     text NOT NULL,
  applies_to      text NOT NULL,
  query_hint      text,
  severity        text NOT NULL CHECK (severity IN ('error','warning')),
  uses_slots      text[] NOT NULL DEFAULT '{}',
  implemented_in  text,          -- 'sql:<view>' or 'engine:<file>' (needs the condition evaluator) or NULL (not yet)
  basis           text NOT NULL CHECK (basis IN ('source','practice')),
  author_group    text,
  extra           jsonb NOT NULL DEFAULT '{}'::jsonb,
  introduced_in   text NOT NULL,
  deprecated_in   text,
  replaced_by     text
);

-- ids retired by merges or renames, so old references and plans can be mapped (review finding 5)
CREATE TABLE catalog_alias (
  old_id      text PRIMARY KEY,
  target      text NOT NULL,        -- slot | rule | xl | kind
  alias_of    text NOT NULL,        -- the id that now holds the requirement
  retired_in  text NOT NULL REFERENCES catalog_version(version),
  reason      text
);

-- how to move a plan from one catalog version to the next
CREATE TABLE catalog_migration (
  from_version text NOT NULL REFERENCES catalog_version(version),
  to_version   text NOT NULL REFERENCES catalog_version(version),
  op           text NOT NULL CHECK (op IN ('rename_slot','retire_slot','add_slot','change_enum','change_policy','retire_rule','add_rule')),
  old_id       text,
  new_id       text,
  note         text
);

CREATE TABLE authoring_rule (
  id    text PRIMARY KEY,
  rule  text NOT NULL,
  check_hint text
);

-- one citation row per (thing, source, section); exactly one target
CREATE TABLE citation (
  id                 bigserial PRIMARY KEY,
  source_id          text NOT NULL REFERENCES source(id),
  section            text NOT NULL,
  note               text,
  slot_id            text REFERENCES slot(id) ON DELETE CASCADE,
  companion_rule_id  text REFERENCES companion_rule(id) ON DELETE CASCADE,
  crosslink_rule_id  text REFERENCES crosslink_rule(id) ON DELETE CASCADE,
  feature_kind_id    text REFERENCES feature_kind(id) ON DELETE CASCADE,
  authoring_rule_id  text REFERENCES authoring_rule(id) ON DELETE CASCADE,
  CHECK (num_nonnulls(slot_id, companion_rule_id, crosslink_rule_id, feature_kind_id, authoring_rule_id) = 1)
);
CREATE INDEX ON citation(source_id);
CREATE INDEX ON citation(slot_id);
CREATE INDEX ON citation(companion_rule_id);

-- ================= PLAN (per user project) =================
CREATE TABLE plan (
  id               bigserial PRIMARY KEY,
  name             text NOT NULL,
  catalog_version  text NOT NULL REFERENCES catalog_version(version),
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE plan_node (
  id                bigserial PRIMARY KEY,
  plan_id           bigint NOT NULL REFERENCES plan(id) ON DELETE CASCADE,
  node_type_id      text NOT NULL REFERENCES node_type(id),
  kind              text REFERENCES feature_kind(id),
  name              text NOT NULL,
  parent_id         bigint REFERENCES plan_node(id) ON DELETE CASCADE,
  not_needed        boolean NOT NULL DEFAULT false,   -- whole node/area marked not needed (with a decision)
  not_needed_reason text,
  CHECK (kind IS NULL OR node_type_id = 'feature'),
  CHECK (NOT not_needed OR not_needed_reason IS NOT NULL)
);
CREATE INDEX ON plan_node(plan_id, node_type_id);

CREATE TABLE plan_slot_value (
  plan_node_id  bigint NOT NULL REFERENCES plan_node(id) ON DELETE CASCADE,
  slot_id       text NOT NULL REFERENCES slot(id),
  status        text NOT NULL CHECK (status IN ('open','filled','not_needed','default_pending')),
  value         jsonb,
  reason        text,              -- required when not_needed: the recorded decision
  decided_by    text,              -- 'user' | 'default' | 'derived' | 'model:<id>'
  decided_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_node_id, slot_id),
  CHECK (status <> 'filled' OR value IS NOT NULL),
  CHECK (status <> 'not_needed' OR reason IS NOT NULL)
);

CREATE TABLE plan_link (
  id            bigserial PRIMARY KEY,
  plan_id       bigint NOT NULL REFERENCES plan(id) ON DELETE CASCADE,
  link_type_id  text NOT NULL REFERENCES link_type(id),
  from_node     bigint NOT NULL REFERENCES plan_node(id) ON DELETE CASCADE,
  to_node       bigint NOT NULL REFERENCES plan_node(id) ON DELETE CASCADE,
  seq           int,                                    -- for ordered links (journey steps)
  rule_id       text REFERENCES companion_rule(id),     -- for implies links
  UNIQUE (link_type_id, from_node, to_node, seq)
);
CREATE INDEX ON plan_link(plan_id, link_type_id);
CREATE UNIQUE INDEX plan_link_no_dupes ON plan_link(link_type_id, from_node, to_node, coalesce(seq, -1));
CREATE INDEX ON plan_link(from_node, link_type_id);
CREATE INDEX ON plan_link(to_node, link_type_id);
CREATE INDEX ON plan_node(parent_id);

CREATE FUNCTION check_slot_value(p_slot text, p_value jsonb) RETURNS void LANGUAGE plpgsql STABLE AS $$
DECLARE vt text; ev jsonb; elem jsonb;
BEGIN
  SELECT value_type, enum_values INTO vt, ev FROM slot WHERE id = p_slot;
  IF vt = 'bool' AND jsonb_typeof(p_value) <> 'boolean' THEN
    RAISE EXCEPTION 'slot % expects true/false, got %', p_slot, p_value;
  ELSIF vt = 'number' AND jsonb_typeof(p_value) <> 'number' THEN
    RAISE EXCEPTION 'slot % expects a number, got %', p_slot, p_value;
  ELSIF vt = 'enum' AND ev IS NOT NULL AND NOT (ev @> jsonb_build_array(p_value)) THEN
    RAISE EXCEPTION 'slot % value % is not one of its choices', p_slot, p_value;
  ELSIF vt IN ('enum_list','ref_list') AND jsonb_typeof(p_value) <> 'array' THEN
    RAISE EXCEPTION 'slot % expects a list, got %', p_slot, p_value;
  ELSIF vt = 'enum_list' AND ev IS NOT NULL THEN
    FOR elem IN SELECT * FROM jsonb_array_elements(p_value) LOOP
      IF NOT (ev @> jsonb_build_array(elem)) THEN
        RAISE EXCEPTION 'slot % value % is not one of its choices', p_slot, elem;
      END IF;
    END LOOP;
  END IF;
END $$;

-- a slot value may only be set on a node of the slot's type
CREATE FUNCTION trg_slot_value_type() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT node_type_id FROM plan_node WHERE id = NEW.plan_node_id) <>
     (SELECT node_type_id FROM slot WHERE id = NEW.slot_id) THEN
    RAISE EXCEPTION 'slot % does not belong to node type of node %', NEW.slot_id, NEW.plan_node_id;
  END IF;
  IF NEW.status = 'not_needed' AND NOT (SELECT not_needed_allowed FROM slot WHERE id = NEW.slot_id) THEN
    RAISE EXCEPTION 'slot % may not be marked not needed', NEW.slot_id;
  END IF;
  -- value must match the slot's type and enum (review finding 22)
  IF NEW.status = 'filled' THEN
    PERFORM check_slot_value(NEW.slot_id, NEW.value);
  END IF;
  RETURN NEW;
END $$;

CREATE TABLE plan_slot_value_history (
  id            bigserial PRIMARY KEY,
  plan_node_id  bigint NOT NULL,
  slot_id       text NOT NULL,
  status        text NOT NULL,
  value         jsonb,
  reason        text,
  decided_by    text,
  changed_at    timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION trg_slot_value_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO plan_slot_value_history(plan_node_id, slot_id, status, value, reason, decided_by)
  VALUES (NEW.plan_node_id, NEW.slot_id, NEW.status, NEW.value, NEW.reason, NEW.decided_by);
  RETURN NEW;
END $$;
CREATE TRIGGER slot_value_history AFTER INSERT OR UPDATE ON plan_slot_value
  FOR EACH ROW EXECUTE FUNCTION trg_slot_value_history();
CREATE TRIGGER slot_value_type BEFORE INSERT OR UPDATE ON plan_slot_value
  FOR EACH ROW EXECUTE FUNCTION trg_slot_value_type();

-- link endpoints must match the link type (XL-005); both nodes in the same plan (XL-006)
-- parameters are prefixed so they never shadow the columns (review finding 4)
CREATE FUNCTION endpoint_ok(p_lt text, p_side text, p_nt text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM link_type_endpoint e LEFT JOIN node_type n ON n.id = p_nt
    WHERE e.link_type_id = p_lt AND e.side = p_side
      AND (e.node_type_id = p_nt OR e.wildcard = '*any'
           OR (e.wildcard = '*design' AND n.layer IN ('requirement','design'))))
$$;
CREATE FUNCTION trg_link_types() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ft text; tt text; fp bigint; tp bigint;
BEGIN
  SELECT node_type_id, plan_id INTO ft, fp FROM plan_node WHERE id = NEW.from_node;
  SELECT node_type_id, plan_id INTO tt, tp FROM plan_node WHERE id = NEW.to_node;
  IF fp <> NEW.plan_id OR tp <> NEW.plan_id THEN
    RAISE EXCEPTION 'link % crosses plans', NEW.id;
  END IF;
  IF NOT endpoint_ok(NEW.link_type_id, 'from', ft) OR NOT endpoint_ok(NEW.link_type_id, 'to', tt) THEN
    RAISE EXCEPTION 'link type % cannot go from % to %', NEW.link_type_id, ft, tt;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER link_types BEFORE INSERT OR UPDATE ON plan_link
  FOR EACH ROW EXECUTE FUNCTION trg_link_types();

-- a frozen catalog version cannot be edited in place; changes go into a new version (review finding 5)
CREATE FUNCTION trg_catalog_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT frozen FROM catalog_version WHERE version = OLD.introduced_in) THEN
    RAISE EXCEPTION 'catalog version % is frozen; add a new version instead of editing %', OLD.introduced_in, OLD.id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER slot_frozen BEFORE UPDATE OR DELETE ON slot FOR EACH ROW EXECUTE FUNCTION trg_catalog_frozen();
CREATE TRIGGER rule_frozen BEFORE UPDATE OR DELETE ON companion_rule FOR EACH ROW EXECUTE FUNCTION trg_catalog_frozen();
CREATE TRIGGER xl_frozen BEFORE UPDATE OR DELETE ON crosslink_rule FOR EACH ROW EXECUTE FUNCTION trg_catalog_frozen();
COMMIT;
"""
open(os.path.join(D, "db", "schema.sql"), "w").write(schema)

# ---------------- seed ----------------
L = ["-- onplan requirements database: seed data, catalog version " + VER,
     "-- Generated by build/tools/gen.py from build/fragments + build/fixes.yaml. Do not hand-edit.",
     "BEGIN;", "SET search_path TO onplan_catalog, public;", "SET CONSTRAINTS ALL DEFERRED;",
     f"INSERT INTO catalog_version(version, frozen, notes) VALUES ({q(VER)}, false, 'Draft for review');"]
for s in m["sources"].values():
    L.append("INSERT INTO source(id,name,version,publisher,kind,url,alt_urls,license,retrieved) VALUES (" + ",".join([
        q(s["id"]), q(s.get("name")), q(s.get("version")), q(s.get("publisher")), q(s.get("kind") or "practice_guide"),
        q(s.get("url")), qa(s.get("alt_urls")), q(s.get("license")), q(str(s["retrieved"]) if s.get("retrieved") else None)]) + ");")
for n in m["node_types"]:
    import importlib.util
    L.append("INSERT INTO node_type(id,name,scope,layer,description,applies_when) VALUES (" + ",".join([
        q(n["id"]), q(n["name"]), q(n["scope"]), q(n["layer"]), q(n.get("description")), q(n.get("applies_when"))]) + ");")
for l in m["link_types"]:
    L.append(f"INSERT INTO link_type(id,description,ordered) VALUES ({q(l['id'])},{q(l.get('description'))},{q(bool(l.get('ordered')))});")
    for side in ("from", "to"):
        for t in l[side]:
            if t.startswith("*"):
                L.append(f"INSERT INTO link_type_endpoint(link_type_id,side,wildcard) VALUES ({q(l['id'])},{q(side)},{q(t)});")
            else:
                L.append(f"INSERT INTO link_type_endpoint(link_type_id,side,node_type_id) VALUES ({q(l['id'])},{q(side)},{q(t)});")
for k in m["feature_kinds"].values():
    L.append(f"INSERT INTO feature_kind(id,name,description,basis,origin) VALUES ({q(k['id'])},{q(k.get('name') or k['id'])},{q(k.get('description'))},{q(k.get('basis') or 'practice')},{q(k.get('origin'))});")
cit = []
def addcit(obj, col, oid):
    for c in obj.get("citations") or []:
        cit.append(f"INSERT INTO citation(source_id,section,note,{col}) VALUES ({q(c['source'])},{q(c.get('section') or '-')},{q(c.get('note'))},{q(oid)});")
for k in m["feature_kinds"].values(): addcit(k, "feature_kind_id", k["id"])
for s in m["slots"].values():
    rt = s.get("ref_type"); rts = rt if isinstance(rt, list) else ([rt] if rt else [])
    EXTRA_KEYS = ("defaults", "derive_rules", "derive_fallback", "enum_labels", "not_needed_allowed_when", "duty_holder", "tags", "bulk_review", "default_is_template", "recommended")
    ex = {k: s[k] for k in EXTRA_KEYS if k in s}
    for k in ("defaults", "derive_rules", "recommended"):
        if k in ex: ex[k] = [{a: b for a, b in d.items() if a != "when_ast"} if isinstance(d, dict) else d for d in ex[k]]
    L.append("INSERT INTO slot(review_group,inherits_from,extra,introduced_in,id,catalog_version,node_type_id,key,name,question,guidance,value_type,enum_values,ref_types,applies_when,applies_when_ast,not_needed_allowed,default_policy,default_value,check_hint,basis,author_group) VALUES (" + ",".join([
        q(s.get("review_group")), q(s.get("inherits_from") if isinstance(s.get("inherits_from"), str) else (json.dumps(s["inherits_from"]) if s.get("inherits_from") else None)), qj(ex), q(VER),
        q(s["id"]), q(VER), q(s["node_type"]), q(s["id"].split(".", 1)[1]), q(s["name"]), q(s["question"]), q(s.get("guidance")),
        q(s["value_type"]), qj(s.get("enum_values")), qa(rts), q(s.get("applies_when") or "always"), qj(s.get("applies_when_ast") or {"always": True}),
        q(bool(s.get("not_needed_allowed", True))), q(s["default_policy"]), qj(s.get("default_value")) if "default_value" in s else "NULL",
        q(s.get("check_hint")), q(s.get("basis") or "practice"), q(s.get("group"))]) + ");")
    addcit(s, "slot_id", s["id"])
for r in m["companion_rules"].values():
    w, rq = r["when"], r["requires"]
    rex = {k: r[k] for k in ("duty_holder", "severity_reason", "note") if k in r}
    L.append("INSERT INTO companion_rule(extra,introduced_in,id,catalog_version,name,when_node_type,when_kind,when_condition,when_ast,requires_node_type,requires_kind,requires_slot,requires_link,requires_direction,requires_condition,requires_ast,question,severity,chain_from,basis,author_group) VALUES (" + ",".join([qj(rex), q(VER),
        q(r["id"]), q(VER), q(r["name"]), q(w["node_type"]), q(w.get("kind")), q(w.get("condition")), qj(r.get("when_ast") or {"always": True}),
        q(rq.get("node_type")), q(rq.get("kind")), q(rq.get("slot")), q(rq.get("link")), q(rq.get("direction")), q(rq.get("condition")), qj(r.get("requires_ast")),
        q(r["question"]), q(r["severity"]), q(r.get("chain_from")), q(r.get("basis") or "practice"), q(r.get("group"))]) + ");")
    addcit(r, "companion_rule_id", r["id"])
IMPL = json.load(open(os.path.join(B, "out", "xl_impl.json"))) if os.path.exists(os.path.join(B, "out", "xl_impl.json")) else {}
for x in m["crosslink_rules"].values():
    at = x.get("applies_to"); at = ",".join(at) if isinstance(at, list) else at
    xex = {k: x[k] for k in ("severity_reason", "duty_holder") if k in x}
    L.append("INSERT INTO crosslink_rule(extra,introduced_in,id,catalog_version,name,description,applies_to,query_hint,severity,uses_slots,implemented_in,basis,author_group) VALUES (" + ",".join([qj(xex), q(VER),
        q(x["id"]), q(VER), q(x["name"]), q(x["description"]), q(at), q(x.get("query_hint")), q(x["severity"]),
        qa(x.get("uses_slots")), q(IMPL.get(x["id"])), q(x.get("basis") or "practice"), q(x.get("group"))]) + ");")
    addcit(x, "crosslink_rule_id", x["id"])
for a in m["authoring_rules"]:
    L.append(f"INSERT INTO authoring_rule(id,rule,check_hint) VALUES ({q(a['id'])},{q(a.get('rule'))},{q(a.get('check') or a.get('check_hint'))});")
    addcit(a, "authoring_rule_id", a["id"])
for old, a in (m.get("aliases") or {}).items():
    L.append(f"INSERT INTO catalog_alias(old_id,target,alias_of,retired_in,reason) VALUES ({q(old)},{q(a['target'])},{q(a['alias_of'] if isinstance(a['alias_of'], str) else json.dumps(a['alias_of']))},{q(VER)},{q(a.get('reason'))});")
L += cit
L.append("COMMIT;")
open(os.path.join(D, "db", "seed.sql"), "w").write("\n".join(L) + "\n")

# ---------------- catalog.md ----------------
S = m["slots"]; R = m["companion_rules"]; X = m["crosslink_rules"]; SRC = m["sources"]
by_type = collections.defaultdict(list)
for s in S.values(): by_type[s["node_type"]].append(s)
def citestr(o, n=3):
    cs = o.get("citations") or []
    if not cs: return "practice" if o.get("basis") == "practice" else "-"
    out = [f"{c['source']} {c.get('section','')}".strip() for c in cs[:n]]
    return "; ".join(out) + (f" (+{len(cs)-n})" if len(cs) > n else "")
def md(s): return str(s).replace("|", "\\|").replace("\n", " ")
def dv(s):
    if s.get("default_policy") == "default_accept":
        v = s.get("default_value"); v = json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v
        return "default: " + (v[:60] + "…" if len(v) > 60 else v)
    rec = s.get("recommended") or []
    if rec:
        e = rec[-1] if len(rec) == 1 else next((r for r in rec if not r.get("when")), rec[-1])
        v = ("draft: " + e["draft"]) if "draft" in e else (e["value"] if isinstance(e["value"], str) else json.dumps(e["value"], ensure_ascii=False))
        more = f" (+{len(rec) - 1} by condition)" if len(rec) > 1 else ""
        return f"{s.get('default_policy')}, pre-picked: " + (v[:60] + "…" if len(v) > 60 else v) + more
    return s.get("default_policy")

pol = collections.Counter(s["default_policy"] for s in S.values())
basis = collections.Counter(s.get("basis") for s in S.values())
rb = collections.Counter(r["severity"] for r in R.values())
H = []
H.append(f"# onplan requirements catalog v{VER}\n")
H.append("Hand-reviewed slot lists for onplan's plan tree. At plan time the AI only fills slots; it never adds or removes them. "
         "Every slot and rule cites its source and section, or is marked **practice** for Tim to judge. "
         "This file is generated from `build/fragments/*.yaml` plus `build/fixes.yaml`; the same content is in `catalog.yaml` and `db/seed.sql`. Legal items are conditional and are not legal advice.\n")
H.append("## Summary\n")
H.append(f"- **Node types:** {len(m['node_types'])} ({sum(1 for n in m['node_types'] if n['scope']=='per_item')} per item, {sum(1 for n in m['node_types'] if n['scope']=='singleton')} app-wide)")
H.append(f"- **Link types:** {len(m['link_types'])}")
H.append(f"- **Feature kinds:** {len(m['feature_kinds'])}")
H.append(f"- **Slots:** {len(S)} ({pol['ask']} ask, {pol['default_accept']} default-accept, {pol['derive']} derived; {basis['source']} sourced, {basis['practice']} practice)")
H.append(f"- **Companion rules:** {len(R)} ({rb['must']} must, {rb['should']} should, {rb['legal_conditional']} legal-conditional), {sum(1 for r in R.values() if r.get('chain_from'))} of them in chains")
H.append(f"- **Cross-link rules:** {len(X)} ({sum(1 for x in X.values() if x['severity']=='error')} errors, {sum(1 for x in X.values() if x['severity']=='warning')} warnings)")
H.append(f"- **Sources:** {len(SRC)}\n")
H.append("## How to read it\n")
H.append("- **Slot id** is `<node type>.<key>`. **Applies when** is a condition in the catalog's small language (`always`, `=`, `!=`, `has`, `in [...]`, `<`, `>`, `exists`, `filled(...)`, `and`, `or`, `not`).")
H.append("- **Policy:** `ask` means the user answers; `default` means a pre-filled answer the user confirms in bulk; `derive` means computed from other slots or links.")
H.append("- **Companion rules** say: if the plan has X, it needs Y. `must` = a cited standard requires it; `should` = strong practice; `legal_conditional` = only when that law applies to this plan.")
H.append("- **Cross-link rules** are checks a program runs on the plan graph with no AI.\n")
H.append("## Node types\n")
H.append("| Id | Name | Scope | Layer | Slots | Applies when |\n|---|---|---|---|---|---|")
for n in m["node_types"]:
    H.append(f"| `{n['id']}` | {n['name']} | {n['scope']} | {n['layer']} | {len(by_type[n['id']])} | {md(n.get('applies_when') or 'always')} |")
H.append("\n## Link types\n")
H.append("| Id | From | To | Notes |\n|---|---|---|---|")
for l in m["link_types"]:
    H.append(f"| `{l['id']}` | {', '.join(l['from'])} | {', '.join(l['to'])} | {md(l.get('description',''))} |")
H.append("\n## Feature kinds\n")
H.append(", ".join(f"`{k}`" for k in sorted(m["feature_kinds"])) + "\n")
H.append("## Slots by node type\n")
for n in m["node_types"]:
    sl = by_type[n["id"]]
    if not sl: continue
    H.append(f"### {n['name']} (`{n['id']}`), {len(sl)} slots\n")
    H.append("| Slot | Question | Type | Policy | Applies when | Sources |\n|---|---|---|---|---|---|")
    for s in sl:
        aw = s.get("applies_when") or "always"
        H.append(f"| `{s['id'].split('.',1)[1]}` | {md(s['question'])} | {s['value_type']} | {md(dv(s))} | {md(aw if len(aw) < 90 else aw[:87]+'…')} | {md(citestr(s))} |")
    H.append("")
H.append("## Companion rules\n")
by_trig = collections.defaultdict(list)
for r in R.values():
    w = r["when"]; key = w["node_type"] + (f" / {w['kind']}" if w.get("kind") else "")
    by_trig[key].append(r)
for key in sorted(by_trig):
    H.append(f"### When: {key}\n")
    H.append("| Id | Rule | Requires | Severity | Chain from | Sources |\n|---|---|---|---|---|---|")
    for r in by_trig[key]:
        rq = r["requires"]; req = rq.get("slot") or (rq.get("node_type", "") + (f" / {rq['kind']}" if rq.get("kind") else ""))
        cond_ = r["when"].get("condition")
        name = r["name"] + (f" (if {cond_})" if cond_ else "")
        H.append(f"| {r['id']} | {md(name)} | `{req}` | {r['severity']} | {r.get('chain_from') or ''} | {md(citestr(r, 2))} |")
    H.append("")
H.append("## Cross-link rules\n")
H.append("| Id | Rule | Applies to | Severity | Implemented | Sources |\n|---|---|---|---|---|---|")
for x in X.values():
    at = x.get("applies_to"); at = ", ".join(at) if isinstance(at, list) else at
    H.append(f"| {x['id']} | {md(x['name'])}: {md(x['description'])} | {at} | {x['severity']} | {IMPL.get(x['id'], '')} | {md(citestr(x, 2))} |")
H.append("\n## Authoring rules (how slot values are worded)\n")
for a in m["authoring_rules"]:
    H.append(f"- **{a['id']}:** {md(a.get('rule'))} ({md(citestr(a, 2))})")
H.append("\n## Sources\n")
H.append("| Id | Name | Kind | Version | Cited | URL |\n|---|---|---|---|---|---|")
for s in sorted(SRC.values(), key=lambda s: -m["source_use"].get(s["id"], 0)):
    H.append(f"| {s['id']} | {md(s.get('name'))} | {s.get('kind')} | {md(s.get('version') or '')} | {m['source_use'].get(s['id'],0)} | {s.get('url') or ''} |")
open(os.path.join(D, "catalog.md"), "w").write("\n".join(H) + "\n")
print("wrote catalog.yaml, catalog.md, db/schema.sql, db/seed.sql;", len(L), "seed statements")


def _pin_search_path(path):
    """Pin search_path on every function so triggers and checks work from any session (round 3)."""
    pat = _re_sp.compile(r'(CREATE (?:OR REPLACE )?FUNCTION [^$]*?)(\s+AS \$\$)', _re_sp.S)
    s = open(path).read()
    s = pat.sub(lambda m: m.group(0) if 'search_path' in m.group(1) else m.group(1) + ' SET search_path = onplan_catalog, public' + m.group(2), s)
    open(path, 'w').write(s)
_pin_search_path(os.path.join(D, "db", "schema.sql"))
