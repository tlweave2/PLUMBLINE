-- onplan requirements database: schema (PostgreSQL 14+)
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

CREATE FUNCTION check_slot_value(p_slot text, p_value jsonb) RETURNS void LANGUAGE plpgsql STABLE SET search_path = onplan_catalog, public AS $$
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
CREATE FUNCTION trg_slot_value_type() RETURNS trigger LANGUAGE plpgsql SET search_path = onplan_catalog, public AS $$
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
CREATE FUNCTION trg_slot_value_history() RETURNS trigger LANGUAGE plpgsql SET search_path = onplan_catalog, public AS $$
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
CREATE FUNCTION endpoint_ok(p_lt text, p_side text, p_nt text) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM link_type_endpoint e LEFT JOIN node_type n ON n.id = p_nt
    WHERE e.link_type_id = p_lt AND e.side = p_side
      AND (e.node_type_id = p_nt OR e.wildcard = '*any'
           OR (e.wildcard = '*design' AND n.layer IN ('requirement','design'))))
$$;
CREATE FUNCTION trg_link_types() RETURNS trigger LANGUAGE plpgsql SET search_path = onplan_catalog, public AS $$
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
CREATE FUNCTION trg_catalog_frozen() RETURNS trigger LANGUAGE plpgsql SET search_path = onplan_catalog, public AS $$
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
