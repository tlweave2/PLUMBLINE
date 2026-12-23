-- onplan cross-link checks, second batch: rules that can be decided from nodes, links and stored slot values alone.
-- Load after db/schema.sql, db/seed.sql and build/tools/checks.sql (uses sv, sv_text, has_link, has_in_link).
-- Each view returns (plan_id, node_id, rule_id, message); v_xl_more_all unions them.
--
-- Conventions used by every view here:
--  * Trigger conditions ("if slot X = v") read STORED values only (sv / sv_text), so a rule never fires on a
--    slot the plan has not answered.
--  * Requirement sides ("X must be filled") accept an answer: a stored value, a not_needed decision, a
--    default_pending value, or, when the plan holds no row for the slot, the catalog default_value
--    (xm_answered / xm_eff). A real plan stores its defaults; this keeps sample plans that do not from
--    producing findings the defaults already settle.
--  * ref / ref_list values resolve by node id or by node name (case-insensitive) within the plan (xm_refs).
--  * Durations are ISO 8601 (PT30M, P30D) or "<n> <unit>" (xm_dur); unparseable values are skipped.
--  * Rules whose catalog text has a part that needs the condition evaluator or judgement are implemented
--    for the deterministic part only; build/out/xl_impl_more.json and the report name them as partial.
--  * Recursive and set-valued helpers are SQL functions that the planner does not inline (SET search_path),
--    so the estimated cost of v_xl_more_all stays under jit_above_cost. If plans grow large and the
--    estimate passes it again, run the checker with SET jit = off (JIT compile time dwarfs the query).
--  * Test fixture: build/tools/xl_more_synth_test.py loads a plan with one defect per rule and lists any
--    expected rule that did not fire.
BEGIN;
SET search_path TO onplan_catalog, public;

-- ======================= helpers =======================
CREATE OR REPLACE FUNCTION xm_eff(n bigint, s text) RETURNS jsonb LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT CASE WHEN v.status IN ('filled','default_pending') THEN v.value
              WHEN v.status IS NULL THEN (SELECT default_value FROM slot WHERE id = s) END
  FROM (SELECT 1) d LEFT JOIN plan_slot_value v ON v.plan_node_id = n AND v.slot_id = s
$$;
CREATE OR REPLACE FUNCTION xm_efft(n bigint, s text) RETURNS text LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT xm_eff(n, s) #>> '{}'
$$;
CREATE OR REPLACE FUNCTION xm_answered(n bigint, s text) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT CASE WHEN v.status IN ('filled','not_needed','default_pending') THEN true
              WHEN v.status IS NULL THEN (SELECT default_value IS NOT NULL AND default_value <> '[]'::jsonb AND default_value <> '""'::jsonb FROM slot WHERE id = s)
              ELSE false END
  FROM (SELECT 1) d LEFT JOIN plan_slot_value v ON v.plan_node_id = n AND v.slot_id = s
$$;
CREATE OR REPLACE FUNCTION xm_is_nn(n bigint, s text) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM plan_slot_value WHERE plan_node_id = n AND slot_id = s AND status = 'not_needed')
$$;
-- singleton node of a type in a plan (product or an area), ignoring nodes marked not needed
CREATE OR REPLACE FUNCTION xm_single(p bigint, t text) RETURNS bigint LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT id FROM plan_node WHERE plan_id = p AND node_type_id = t AND NOT not_needed ORDER BY id LIMIT 1
$$;
CREATE OR REPLACE FUNCTION xm_pv(p bigint, s text) RETURNS jsonb LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT sv(xm_single(p, split_part(s, '.', 1)), s)
$$;
CREATE OR REPLACE FUNCTION xm_ps(p bigint, s text) RETURNS text LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT xm_pv(p, s) #>> '{}'
$$;
CREATE OR REPLACE FUNCTION xm_pe(p bigint, s text) RETURNS jsonb LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT CASE WHEN xm_single(p, split_part(s, '.', 1)) IS NULL THEN NULL ELSE xm_eff(xm_single(p, split_part(s, '.', 1)), s) END
$$;
CREATE OR REPLACE FUNCTION xm_pans(p bigint, s text) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT xm_single(p, split_part(s, '.', 1)) IS NOT NULL AND xm_answered(xm_single(p, split_part(s, '.', 1)), s)
       AND NOT xm_is_nn(xm_single(p, split_part(s, '.', 1)), s)
$$;
-- list elements as text (scalar counts as a one-element list)
CREATE OR REPLACE FUNCTION xm_list(v jsonb) RETURNS SETOF text LANGUAGE sql IMMUTABLE ROWS 4 SET search_path = onplan_catalog, public AS $$
  SELECT CASE WHEN jsonb_typeof(e) = 'object' THEN coalesce(e->>'id', e->>'ref', e->>'name', e::text) ELSE e #>> '{}' END
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v) = 'array' THEN v WHEN v IS NULL OR v = 'null'::jsonb THEN '[]'::jsonb ELSE jsonb_build_array(v) END) e
$$;
CREATE OR REPLACE FUNCTION xm_has(v jsonb, t text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(t IN (SELECT xm_list(v)), false)
$$;
-- array rows of a json slot (a non-array value counts as one row)
CREATE OR REPLACE FUNCTION xm_rows(v jsonb) RETURNS SETOF jsonb LANGUAGE sql IMMUTABLE ROWS 4 SET search_path = onplan_catalog, public AS $$
  SELECT e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v) = 'array' THEN v WHEN v IS NULL OR v = 'null'::jsonb THEN '[]'::jsonb ELSE jsonb_build_array(v) END) e
$$;
-- text items of a list-like value: strings, or the text/criterion/statement of objects; a string splits on lines
CREATE OR REPLACE FUNCTION xm_items(v jsonb) RETURNS SETOF text LANGUAGE sql IMMUTABLE ROWS 4 SET search_path = onplan_catalog, public AS $$
  SELECT btrim(x) FROM (
    SELECT CASE jsonb_typeof(e) WHEN 'string' THEN e #>> '{}'
           WHEN 'object' THEN coalesce(e->>'text', e->>'criterion', e->>'statement', e->>'ears', e->>'description', e::text)
           ELSE e::text END x
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v) = 'array' THEN v ELSE '[]'::jsonb END) e
    UNION ALL
    SELECT regexp_split_to_table(v #>> '{}', '\n') FROM (SELECT 1) d WHERE jsonb_typeof(v) = 'string'
  ) t WHERE btrim(x) <> ''
$$;
-- resolve ref values to node ids by id or name within the plan
CREATE OR REPLACE FUNCTION xm_refs(p bigint, v jsonb) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 2 SET search_path = onplan_catalog, public AS $$
  SELECT n.id FROM xm_list(v) r JOIN plan_node n ON n.plan_id = p AND (n.id::text = btrim(r) OR lower(btrim(n.name)) = lower(btrim(r)))
$$;
CREATE OR REPLACE FUNCTION xm_esc(t text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = onplan_catalog, public AS $$
  SELECT regexp_replace(t, '([.^$*+?()\[\]{}|\\-])', '\\\1', 'g')
$$;
-- does hay mention needle as a whole word (case-insensitive)?
CREATE OR REPLACE FUNCTION xm_mentions(hay text, needle text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = onplan_catalog, public AS $$
  SELECT CASE WHEN hay IS NULL OR needle IS NULL OR length(btrim(needle)) < 2 THEN false
         ELSE hay ~* ('(^|[^A-Za-z0-9_])' || xm_esc(btrim(needle)) || '($|[^A-Za-z0-9_])') END
$$;
-- duration in seconds: ISO 8601 or "<n> <unit>"
CREATE OR REPLACE FUNCTION xm_dur(t text) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = onplan_catalog, public AS $$
DECLARE m text[];
BEGIN
  IF t IS NULL THEN RETURN NULL; END IF;
  m := regexp_match(upper(btrim(t)), '^P(?:([0-9.]+)Y)?(?:([0-9.]+)M)?(?:([0-9.]+)W)?(?:([0-9.]+)D)?(?:T(?:([0-9.]+)H)?(?:([0-9.]+)M)?(?:([0-9.]+)S)?)?$');
  IF m IS NOT NULL AND upper(btrim(t)) NOT IN ('P', 'PT') THEN
    RETURN coalesce(m[1]::numeric, 0) * 31536000 + coalesce(m[2]::numeric, 0) * 2592000 + coalesce(m[3]::numeric, 0) * 604800
         + coalesce(m[4]::numeric, 0) * 86400 + coalesce(m[5]::numeric, 0) * 3600 + coalesce(m[6]::numeric, 0) * 60 + coalesce(m[7]::numeric, 0);
  END IF;
  m := regexp_match(lower(btrim(t)), '^([0-9.]+)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?|d|days?|w|weeks?|mo|months?|y|yr|years?)$');
  IF m IS NULL THEN RETURN NULL; END IF;
  RETURN m[1]::numeric * CASE
    WHEN m[2] ~ '^s' THEN 1 WHEN m[2] ~ '^(m|min)' AND m[2] !~ '^mo' THEN 60 WHEN m[2] ~ '^h' THEN 3600
    WHEN m[2] ~ '^d' THEN 86400 WHEN m[2] ~ '^w' THEN 604800 WHEN m[2] ~ '^mo' THEN 2592000 ELSE 31536000 END;
EXCEPTION WHEN others THEN RETURN NULL;
END $$;
-- first number in a text (amounts like "USD 50/month")
CREATE OR REPLACE FUNCTION xm_num(t text) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = onplan_catalog, public AS $$
  SELECT replace((regexp_match(t, '([0-9][0-9,]*(\.[0-9]+)?)'))[1], ',', '')::numeric
$$;
-- tree helpers
DROP FUNCTION IF EXISTS xm_anc(bigint) CASCADE;   -- dependent views are recreated below
CREATE OR REPLACE FUNCTION xm_anc(n bigint) RETURNS TABLE(id bigint, node_type_id text, kind text, depth int) LANGUAGE sql STABLE ROWS 4 SET search_path = onplan_catalog, public AS $$
  WITH RECURSIVE a(id, depth) AS (
    SELECT parent_id, 1 FROM plan_node WHERE plan_node.id = n AND parent_id IS NOT NULL
    UNION SELECT p.parent_id, a.depth + 1 FROM a JOIN plan_node p ON p.id = a.id WHERE p.parent_id IS NOT NULL AND a.depth < 200)
  SELECT x.id, x.node_type_id, coalesce(x.kind, sv_text(x.id, 'feature.kind')), a.depth FROM a JOIN plan_node x ON x.id = a.id ORDER BY a.depth
$$;
CREATE OR REPLACE FUNCTION xm_desc(n bigint) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 10 SET search_path = onplan_catalog, public AS $$
  WITH RECURSIVE d(id, depth) AS (
    SELECT id, 1 FROM plan_node WHERE parent_id = n
    UNION SELECT c.id, d.depth + 1 FROM d JOIN plan_node c ON c.parent_id = d.id WHERE d.depth < 200)
  SELECT id FROM d
$$;
CREATE OR REPLACE FUNCTION xm_fkind(n bigint) RETURNS text LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(kind, sv_text(id, 'feature.kind')) FROM plan_node WHERE id = n AND node_type_id = 'feature'
$$;
-- nearest feature at or above a node
CREATE OR REPLACE FUNCTION xm_feat(n bigint) RETURNS bigint LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  WITH RECURSIVE a(id, depth) AS (
    SELECT id, 0 FROM plan_node WHERE id = n
    UNION SELECT p.parent_id, a.depth + 1 FROM a JOIN plan_node p ON p.id = a.id WHERE p.parent_id IS NOT NULL AND a.depth < 200)
  SELECT a.id FROM a JOIN plan_node x ON x.id = a.id WHERE x.node_type_id = 'feature' ORDER BY a.depth LIMIT 1
$$;
CREATE OR REPLACE FUNCTION xm_in_kind(n bigint, kinds text[]) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM plan_node x WHERE x.id = n AND x.node_type_id = 'feature' AND coalesce(x.kind, sv_text(x.id, 'feature.kind')) = ANY(kinds))
      OR EXISTS (SELECT 1 FROM xm_anc(n) a WHERE a.node_type_id = 'feature' AND a.kind = ANY(kinds))
$$;
CREATE OR REPLACE FUNCTION xm_kind_exists(p bigint, kinds text[]) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM plan_node f WHERE f.plan_id = p AND f.node_type_id = 'feature' AND NOT f.not_needed
                 AND coalesce(f.kind, sv_text(f.id, 'feature.kind')) = ANY(kinds))
$$;
-- entity of a data node (itself, or the nearest data_entity above a field)
CREATE OR REPLACE FUNCTION xm_ent(n bigint) RETURNS bigint LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT CASE WHEN (SELECT node_type_id FROM plan_node WHERE id = n) = 'data_entity' THEN n
         ELSE (SELECT a.id FROM xm_anc(n) a WHERE a.node_type_id = 'data_entity' ORDER BY a.depth LIMIT 1) END
$$;
CREATE OR REPLACE FUNCTION xm_fields(e bigint) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 6 SET search_path = onplan_catalog, public AS $$
  SELECT d FROM xm_desc(e) d JOIN plan_node x ON x.id = d WHERE x.node_type_id = 'data_field'
$$;
-- does node x touch entity e (or one of its fields) through any of the link types?
CREATE OR REPLACE FUNCTION xm_touches(x bigint, lts text[], e bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM plan_link l WHERE l.from_node = x AND l.link_type_id = ANY(lts) AND (l.to_node = e OR l.to_node IN (SELECT xm_fields(e))))
$$;
-- nodes that touch e (or its fields) through the link types
CREATE OR REPLACE FUNCTION xm_touchers(e bigint, lts text[]) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 3 SET search_path = onplan_catalog, public AS $$
  SELECT DISTINCT l.from_node FROM plan_link l WHERE l.link_type_id = ANY(lts) AND (l.to_node = e OR l.to_node IN (SELECT xm_fields(e)))
$$;
CREATE OR REPLACE FUNCTION xm_roles(n bigint) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 2 SET search_path = onplan_catalog, public AS $$
  SELECT to_node FROM plan_link WHERE from_node = n AND link_type_id = 'allowed_for'
$$;
CREATE OR REPLACE FUNCTION xm_screen_public(n bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(n, 'screen.auth_requirement') = 'public', false) OR coalesce(sv_text(n, 'screen.public') = 'true', false)
$$;
CREATE OR REPLACE FUNCTION xm_action_public(n bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(n, 'action.authentication') = 'none_public', false)
$$;
CREATE OR REPLACE FUNCTION xm_open(n bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT xm_screen_public(n) OR xm_action_public(n)
$$;
CREATE OR REPLACE FUNCTION xm_privileged(r bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(r, 'user_role.privileged') = 'true', false)
      OR coalesce(sv_text(r, 'user_role.kind') IN ('platform_operator_admin','tenant_owner','tenant_admin','support_agent','moderator'), false)
$$;
CREATE OR REPLACE FUNCTION xm_unauth_role(r bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(r, 'user_role.is_unauthenticated') = 'true', false) OR coalesce(sv_text(r, 'user_role.authenticated') = 'false', false)
      OR coalesce(sv_text(r, 'user_role.kind') = 'anonymous_visitor', false)
$$;
CREATE OR REPLACE FUNCTION xm_entry(s bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(s, 'screen.is_entry') = 'true', false) OR coalesce(sv_text(s, 'screen.entry_kind'), 'not_entry') <> 'not_entry'
      OR has_in_link('entry_point', s)
$$;
CREATE OR REPLACE FUNCTION xm_personal_entity(e bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(e, 'data_entity.contains_personal_data') = 'true', false)
      OR EXISTS (SELECT 1 FROM xm_fields(e) f WHERE coalesce(sv_text(f, 'data_field.personal_data'), 'none') <> 'none')
$$;
CREATE OR REPLACE FUNCTION xm_personal_field(f bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(f, 'data_field.personal_data'), 'none') <> 'none'
$$;
-- restricted record (R1-G6-101 definition)
CREATE OR REPLACE FUNCTION xm_restricted(e bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(sv_text(e, 'data_entity.ownership_model') IN ('user_owned','tenant_owned','shared_between_users'), false)
      OR (sv_text(e, 'data_entity.read_rule') IS NOT NULL AND sv_text(e, 'data_entity.read_rule') !~* '^\s*public')
      OR has_link('scoped_by', e)
      OR EXISTS (SELECT 1 FROM xm_fields(e) f WHERE coalesce(sv_text(f, 'data_field.output_exposure'), 'all_readers') <> 'all_readers')
$$;
-- milestone / dependency helpers
CREATE OR REPLACE FUNCTION xm_dep(a bigint, b bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  WITH RECURSIVE w(cur, depth) AS (
    SELECT to_node, 1 FROM plan_link WHERE from_node = a AND link_type_id = 'depends_on'
    UNION SELECT l.to_node, w.depth + 1 FROM w JOIN plan_link l ON l.from_node = w.cur AND l.link_type_id = 'depends_on' WHERE w.depth < 500)
  SELECT EXISTS (SELECT 1 FROM w WHERE cur = b)
$$;
CREATE OR REPLACE FUNCTION xm_dep_eq(a bigint, b bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT a = b OR xm_dep(a, b)
$$;
CREATE OR REPLACE FUNCTION xm_delivering(n bigint) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 1 SET search_path = onplan_catalog, public AS $$
  SELECT from_node FROM plan_link WHERE to_node = n AND link_type_id = 'delivers'
$$;
CREATE OR REPLACE FUNCTION xm_check_kind(c bigint) RETURNS text LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT sv_text(c, 'check.kind')
$$;
-- checks that verify n, or verify a milestone that delivers n
CREATE OR REPLACE FUNCTION xm_checks_for(n bigint) RETURNS SETOF bigint LANGUAGE sql STABLE ROWS 2 SET search_path = onplan_catalog, public AS $$
  SELECT from_node FROM plan_link WHERE to_node = n AND link_type_id = 'verifies'
  UNION SELECT l.from_node FROM plan_link l WHERE l.link_type_id = 'verifies' AND l.to_node IN (SELECT xm_delivering(n))
$$;
CREATE OR REPLACE FUNCTION xm_split(t text) RETURNS SETOF text LANGUAGE sql IMMUTABLE ROWS 3 SET search_path = onplan_catalog, public AS $$
  SELECT x FROM (SELECT btrim(regexp_replace(s, '^\s*[-*]\s+', '')) x FROM regexp_split_to_table(coalesce(t, ''), '[\n,;]+') s) q WHERE x <> ''
$$;
CREATE OR REPLACE FUNCTION xm_glob_like(g text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = onplan_catalog, public AS $$
  SELECT replace(replace(replace(replace(replace(g, '%', '\%'), '_', '\_'), '**', '*'), '*', '%'), '?', '_')
$$;

-- graph helpers kept inside functions so the planner's cost estimate for the union view stays small
-- (a large estimate switches on JIT compilation, which costs far more than the checks themselves)
CREATE OR REPLACE FUNCTION xm_feat_cycle(f bigint) RETURNS boolean LANGUAGE sql STABLE COST 50 SET search_path = onplan_catalog, public AS $$
  WITH RECURSIVE e(a, b) AS (
    SELECT l.from_node, l.to_node FROM plan_link l JOIN plan_node x ON x.id = l.from_node AND x.node_type_id = 'feature'
    JOIN plan_node y ON y.id = l.to_node AND y.node_type_id = 'feature' WHERE l.link_type_id = 'depends_on' AND l.plan_id = (SELECT plan_id FROM plan_node WHERE id = f)
    UNION SELECT g.id, r FROM plan_node g CROSS JOIN LATERAL xm_refs(g.plan_id, sv(g.id, 'feature.depends_on_features')) r
    WHERE g.node_type_id = 'feature' AND g.plan_id = (SELECT plan_id FROM plan_node WHERE id = f)),
  w(cur) AS (SELECT b FROM e WHERE a = f UNION SELECT e.b FROM w JOIN e ON e.a = w.cur)
  SELECT EXISTS (SELECT 1 FROM w WHERE cur = f)
$$;
CREATE OR REPLACE FUNCTION xm_pipe_cycle(j bigint) RETURNS boolean LANGUAGE sql STABLE COST 50 SET search_path = onplan_catalog, public AS $$
  WITH RECURSIVE e(a, b) AS (
    SELECT g.id, r FROM plan_node g CROSS JOIN LATERAL xm_refs(g.plan_id, sv(g.id, 'background_job.pipeline_upstream')) r
    WHERE g.node_type_id = 'background_job' AND g.plan_id = (SELECT plan_id FROM plan_node WHERE id = j)),
  w(cur) AS (SELECT b FROM e WHERE a = j UNION SELECT e.b FROM w JOIN e ON e.a = w.cur)
  SELECT EXISTS (SELECT 1 FROM w WHERE cur = j)
$$;
-- (child entity, parent it inherits access from): access_inherited_from, and copies derived from such a child
CREATE OR REPLACE FUNCTION xm_inherit_pairs() RETURNS TABLE(plan_id bigint, a bigint, an text, p bigint, pn text) LANGUAGE sql STABLE ROWS 5 COST 200 SET search_path = onplan_catalog, public AS $$
  SELECT x.plan_id, x.id, x.name, par.id, par.name FROM plan_node x CROSS JOIN LATERAL xm_refs(x.plan_id, sv(x.id, 'data_entity.access_inherited_from')) r(id)
  JOIN plan_node par ON par.id = r.id AND par.node_type_id = 'data_entity' WHERE x.node_type_id = 'data_entity'
  UNION
  SELECT d.plan_id, d.id, d.name, par.id, par.name FROM plan_link l JOIN plan_node d ON d.id = l.from_node AND d.node_type_id = 'data_entity'
  JOIN plan_node a0 ON a0.id = l.to_node CROSS JOIN LATERAL xm_refs(a0.plan_id, sv(a0.id, 'data_entity.access_inherited_from')) ih0(p)
  JOIN plan_node par ON par.id = ih0.p WHERE l.link_type_id = 'derived_from'
$$;
-- first file entry two expected-file lists share (exact path or glob match)
CREATE OR REPLACE FUNCTION xm_files_overlap(x text, y text) RETURNS text LANGUAGE sql IMMUTABLE COST 20 SET search_path = onplan_catalog, public AS $$
  SELECT fa FROM xm_split(x) fa CROSS JOIN xm_split(y) fb
  WHERE fa = fb OR fa LIKE xm_glob_like(fb) OR fb LIKE xm_glob_like(fa) LIMIT 1
$$;
CREATE OR REPLACE FUNCTION xm_ref_set(p bigint, v jsonb) RETURNS bigint[] LANGUAGE sql STABLE COST 20 SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(array_agg(DISTINCT r ORDER BY r), '{}') FROM xm_refs(p, v) r
$$;
CREATE OR REPLACE FUNCTION xm_link_set(n bigint, lt text, dir text) RETURNS bigint[] LANGUAGE sql STABLE COST 20 SET search_path = onplan_catalog, public AS $$
  SELECT coalesce(array_agg(DISTINCT CASE dir WHEN 'out' THEN to_node ELSE from_node END ORDER BY CASE dir WHEN 'out' THEN to_node ELSE from_node END), '{}')
  FROM plan_link WHERE link_type_id = lt AND (CASE dir WHEN 'out' THEN from_node ELSE to_node END) = n
$$;
-- type problems of one stored value (durations, urls and refs beyond what the insert trigger checks)
CREATE OR REPLACE FUNCTION xm_value_problems(p bigint, sid text, v jsonb) RETURNS SETOF text LANGUAGE sql STABLE ROWS 1 COST 50 SET search_path = onplan_catalog, public AS $$
  SELECT 'duration ' || (v #>> '{}') || ' does not parse' FROM slot s WHERE s.id = sid AND s.value_type = 'duration' AND xm_dur(v #>> '{}') IS NULL
  UNION ALL SELECT 'url ' || (v #>> '{}') || ' is not http(s)' FROM slot s WHERE s.id = sid AND s.value_type = 'url' AND (v #>> '{}') !~* '^https?://\S+$'
  UNION ALL SELECT 'expects a number' FROM slot s WHERE s.id = sid AND s.value_type = 'number' AND jsonb_typeof(v) <> 'number'
  UNION ALL SELECT 'expects true/false' FROM slot s WHERE s.id = sid AND s.value_type = 'bool' AND jsonb_typeof(v) <> 'boolean'
  UNION ALL SELECT 'value ' || (v #>> '{}') || ' is not one of its choices' FROM slot s WHERE s.id = sid AND s.value_type = 'enum' AND s.enum_values IS NOT NULL AND NOT (s.enum_values @> jsonb_build_array(v))
  UNION ALL SELECT 'choice ' || e || ' is not allowed' FROM slot s CROSS JOIN LATERAL xm_list(v) e WHERE s.id = sid AND s.value_type = 'enum_list' AND s.enum_values IS NOT NULL AND NOT (s.enum_values ? e)
  UNION ALL SELECT 'reference "' || r || '" resolves to no node' || CASE WHEN cardinality(s.ref_types) > 0 THEN ' of type ' || array_to_string(s.ref_types, '/') ELSE '' END
    FROM slot s CROSS JOIN LATERAL xm_list(v) r WHERE s.id = sid AND s.value_type IN ('ref', 'ref_list')
      AND NOT EXISTS (SELECT 1 FROM plan_node t WHERE t.plan_id = p AND (t.id::text = btrim(r) OR lower(btrim(t.name)) = lower(btrim(r)))
                      AND (cardinality(s.ref_types) = 0 OR t.node_type_id = ANY(s.ref_types)))
$$;

-- ======================= product and UI (g1) =======================
-- XL-G1-003 screen roles within the containing feature's roles (when feature.roles is stated)
CREATE OR REPLACE VIEW v_r_xl_g1_003 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-G1-003'::text, format('screen "%s" is allowed for role "%s", which is not in feature "%s" roles', s.name, r.name, f.name)
FROM plan_node s JOIN plan_node f ON f.id = xm_feat(s.id)
JOIN plan_link l ON l.from_node = s.id AND l.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = l.to_node
WHERE s.node_type_id = 'screen' AND sv(f.id, 'feature.roles') IS NOT NULL
  AND r.id NOT IN (SELECT xm_refs(f.plan_id, sv(f.id, 'feature.roles')));

-- XL-G1-006 feature and screen platforms within product platforms
CREATE OR REPLACE VIEW v_r_xl_g1_006 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-G1-006'::text, format('%s "%s" targets platform %s, which product.platforms does not list', n.node_type_id, n.name, p.t)
FROM plan_node n CROSS JOIN LATERAL xm_list(sv(n.id, n.node_type_id || '.platforms')) p(t)
WHERE n.node_type_id IN ('feature', 'screen') AND xm_pv(n.plan_id, 'product.platforms') IS NOT NULL
  AND NOT xm_has(xm_pv(n.plan_id, 'product.platforms'), p.t);

-- XL-G1-007 acceptance criteria are EARS (regex lint; one WHEN trigger at most)
CREATE OR REPLACE VIEW v_r_xl_g1_007 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-G1-007'::text, format('feature "%s": acceptance criterion is not an EARS sentence: %s', f.name, left(i.t, 120))
FROM plan_node f CROSS JOIN LATERAL xm_items(sv(f.id, 'feature.acceptance_criteria')) i(t)
WHERE f.node_type_id = 'feature'
  AND (i.t !~* '^\s*(\[?[a-z]+-?[0-9]+\]?\s*[:.)-]?\s*)?(((while|when|where)\s[^,]+,\s*)*(if\s[^,]+,\s*then\s+)?)the\s.+\sshall\s'
       OR (SELECT count(*) FROM regexp_matches(i.t, '\mwhen\M', 'gi')) > 1);

-- XL-G1-008 must features are delivered; nothing delivers a wont_this_time feature
CREATE OR REPLACE VIEW v_r_xl_g1_008 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-G1-008'::text, format('must-have feature "%s" is delivered by no milestone (neither it nor anything inside it)', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND NOT f.not_needed AND sv_text(f.id, 'feature.priority') = 'must'
  AND NOT has_in_link('delivers', f.id)
  AND NOT EXISTS (SELECT 1 FROM xm_desc(f.id) d JOIN plan_link l ON l.to_node = d AND l.link_type_id = 'delivers')
UNION ALL
SELECT f.plan_id, f.id, 'XL-G1-008', format('milestone "%s" delivers feature "%s", which is marked wont_this_time', m.name, f.name)
FROM plan_link l JOIN plan_node f ON f.id = l.to_node JOIN plan_node m ON m.id = l.from_node
WHERE l.link_type_id = 'delivers' AND sv_text(f.id, 'feature.priority') = 'wont_this_time';

-- XL-G1-009 feature dependencies (depends_on links between features and feature.depends_on_features) are acyclic
CREATE OR REPLACE VIEW v_r_xl_g1_009 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-G1-009'::text, format('feature "%s" depends on itself through a cycle', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND (has_link('depends_on', f.id) OR sv(f.id, 'feature.depends_on_features') IS NOT NULL)
  AND xm_feat_cycle(f.id);

-- XL-G1-010 page titles unique among web screens
CREATE OR REPLACE VIEW v_r_xl_g1_010 (plan_id, node_id, rule_id, message) AS
WITH web AS (
  SELECT s.plan_id, s.id, s.name, lower(btrim(sv_text(s.id, 'screen.page_title'))) t FROM plan_node s
  WHERE s.node_type_id = 'screen' AND sv_text(s.id, 'screen.page_title') IS NOT NULL
    AND (xm_has(sv(s.id, 'screen.platforms'), 'web') OR (sv(s.id, 'screen.platforms') IS NULL AND xm_has(xm_pv(s.plan_id, 'product.platforms'), 'web'))))
SELECT a.plan_id, a.id, 'XL-G1-010'::text, format('screen "%s" shares its page title with screen "%s"', a.name, b.name)
FROM web a JOIN web b ON b.plan_id = a.plan_id AND b.t = a.t AND b.id <> a.id;

-- XL-G1-011 privileged roles require MFA
CREATE OR REPLACE VIEW v_r_xl_g1_011 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'XL-G1-011'::text, format('privileged role "%s" has mfa_required = %s, needs required', r.name, coalesce(xm_efft(r.id, 'user_role.mfa_required'), 'unset'))
FROM plan_node r WHERE r.node_type_id = 'user_role' AND xm_privileged(r.id)
  AND xm_efft(r.id, 'user_role.mfa_required') IS DISTINCT FROM 'required';

-- XL-G1-012 a role cannot grant a stronger role (permissions = the screens/actions allowed for the role)
CREATE OR REPLACE VIEW v_r_xl_g1_012 (plan_id, node_id, rule_id, message) AS
SELECT t.plan_id, t.id, 'XL-G1-012'::text, format('role "%s" is assigned by "%s" but may use "%s", which "%s" may not', t.name, a.name, x.name, a.name)
FROM plan_node t CROSS JOIN LATERAL xm_refs(t.plan_id, sv(t.id, 'user_role.assigned_by')) ar(id)
JOIN plan_node a ON a.id = ar.id AND a.node_type_id = 'user_role'
JOIN plan_link l ON l.to_node = t.id AND l.link_type_id = 'allowed_for' JOIN plan_node x ON x.id = l.from_node
WHERE t.node_type_id = 'user_role' AND NOT has_link('allowed_for', x.id, a.id);

-- XL-G1-013 separation-of-duties pairs are not combinable (roles named in the same SoD row)
CREATE OR REPLACE VIEW v_r_xl_g1_013 (plan_id, node_id, rule_id, message) AS
WITH rowroles AS (
  SELECT h.plan_id, h.id holder, ord, r.id role_id, r.name FROM plan_node h
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(sv(h.id, 'user_role.separation_of_duties')) = 'array' THEN sv(h.id, 'user_role.separation_of_duties') ELSE '[]'::jsonb END) WITH ORDINALITY x(rw, ord)
  JOIN plan_node r ON r.plan_id = h.plan_id AND r.node_type_id = 'user_role' AND xm_mentions(x.rw::text, r.name)
  WHERE h.node_type_id = 'user_role')
SELECT DISTINCT a.plan_id, a.role_id, 'XL-G1-013'::text, format('role "%s" may be held with "%s", but they form a separation-of-duties pair', a.name, b.name)
FROM rowroles a JOIN rowroles b ON b.holder = a.holder AND b.ord = a.ord AND b.role_id <> a.role_id
WHERE b.role_id IN (SELECT xm_refs(a.plan_id, sv(a.role_id, 'user_role.can_hold_with')));

-- XL-G1-014 every sign-up method has a matching sign-in feature
CREATE OR REPLACE VIEW v_r_xl_g1_014 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-G1-014'::text, format('sign-up method %s on "%s" has no %s feature', m.t, f.name, k.kind)
FROM plan_node f CROSS JOIN LATERAL xm_list(sv(f.id, 'feature.signup_methods')) m(t)
JOIN (VALUES ('email_password','sign_in_password'), ('email_magic_link','sign_in_magic_link'), ('oauth_google','sign_in_oauth'),
             ('oauth_apple','sign_in_oauth'), ('oauth_microsoft','sign_in_oauth'), ('oauth_github','sign_in_oauth'),
             ('passkey','sign_in_passkey'), ('enterprise_sso','sign_in_enterprise_sso')) k(method, kind) ON k.method = m.t
WHERE f.node_type_id = 'feature' AND NOT xm_kind_exists(f.plan_id, ARRAY[k.kind]);

-- XL-G1-017 node names avoid the glossary's avoided synonyms
CREATE OR REPLACE VIEW v_r_xl_g1_017 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-G1-017'::text, format('%s "%s" uses "%s"; the glossary term is "%s"', n.node_type_id, n.name, syn.t, g.rw->>'term')
FROM plan_node p CROSS JOIN LATERAL xm_rows(sv(p.id, 'product.glossary')) g(rw)
CROSS JOIN LATERAL xm_list(g.rw->'avoid_synonyms') syn(t)
JOIN plan_node n ON n.plan_id = p.plan_id AND xm_mentions(n.name, syn.t)
WHERE p.node_type_id = 'product' AND jsonb_typeof(g.rw) = 'object';

-- XL-G1-018 a role's home screen is allowed for the role (or public)
CREATE OR REPLACE VIEW v_r_xl_g1_018 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'XL-G1-018'::text, format('role "%s" has home screen "%s", which does not allow that role', r.name, s.name)
FROM plan_node r CROSS JOIN LATERAL xm_refs(r.plan_id, sv(r.id, 'user_role.home_screen')) h(id)
JOIN plan_node s ON s.id = h.id AND s.node_type_id = 'screen'
WHERE r.node_type_id = 'user_role' AND NOT xm_screen_public(s.id) AND NOT has_link('allowed_for', s.id, r.id);

-- XL-G1-019 navigation targets are reachable by someone who can see the link
-- (a public screen counts as open to every role; an auth screen changes the user's role, so its links are exempt)
CREATE OR REPLACE VIEW v_r_xl_g1_019 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-G1-019'::text, format('screen "%s" links to "%s" but no role allowed on the first may open the second', a.name, b.name)
FROM plan_link l JOIN plan_node a ON a.id = l.from_node JOIN plan_node b ON b.id = l.to_node
WHERE l.link_type_id = 'navigates_to' AND NOT xm_screen_public(a.id) AND NOT xm_screen_public(b.id)
  AND coalesce(sv_text(a.id, 'screen.kind'), '') <> 'auth'
  AND NOT EXISTS (SELECT 1 FROM xm_roles(a.id) x WHERE x IN (SELECT xm_roles(b.id)));

-- XL-G1-020 auth screens carry accessible-auth values
CREATE OR REPLACE VIEW v_r_xl_g1_020 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-G1-020'::text, format('auth screen "%s" needs a11y_auth filled and no_paste_blocking = true', s.name)
FROM plan_node s WHERE s.node_type_id = 'screen' AND sv_text(s.id, 'screen.kind') = 'auth'
  AND (NOT xm_answered(s.id, 'screen.a11y_auth') OR xm_efft(s.id, 'screen.no_paste_blocking') IS DISTINCT FROM 'true');

-- XL-G1-021 notifications sent from auth features link to a screen their recipients can open
CREATE OR REPLACE VIEW v_r_xl_g1_021 (plan_id, node_id, rule_id, message) AS
WITH authn AS (
  SELECT DISTINCT n.plan_id, n.id, n.name FROM plan_node n JOIN plan_link s ON s.to_node = n.id AND s.link_type_id = 'sends'
  WHERE n.node_type_id = 'notification'
    AND xm_in_kind(s.from_node, ARRAY['sign_up','sign_in_password','sign_in_magic_link','sign_in_oauth','sign_in_passkey','sign_in_enterprise_sso',
                                      'sign_in_ldap','sign_in_trusted_header','password_reset','password_change','email_verification','email_change',
                                      'invitations','mfa','mfa_recovery','phone_verification']))
SELECT plan_id, id, 'XL-G1-021'::text, format('auth notification "%s" links to no screen', name) FROM authn WHERE NOT has_link('links_to', id)
UNION ALL
SELECT a.plan_id, a.id, 'XL-G1-021', format('auth notification "%s" lands on "%s", which recipient role "%s" cannot open', a.name, s.name, r.name)
FROM authn a JOIN plan_link lt ON lt.from_node = a.id AND lt.link_type_id = 'links_to' JOIN plan_node s ON s.id = lt.to_node
JOIN plan_link ad ON ad.from_node = a.id AND ad.link_type_id = 'addressed_to' JOIN plan_node r ON r.id = ad.to_node
WHERE NOT xm_screen_public(s.id) AND NOT has_link('allowed_for', s.id, r.id);

-- XL-G1-022 no signed-in roles when the product has no accounts
CREATE OR REPLACE VIEW v_r_xl_g1_022 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'XL-G1-022'::text, format('product.has_accounts is false but role "%s" is a signed-in role', r.name)
FROM plan_node r WHERE r.node_type_id = 'user_role' AND xm_ps(r.plan_id, 'product.has_accounts') = 'false'
  AND (sv_text(r.id, 'user_role.authenticated') = 'true'
       OR coalesce(sv_text(r.id, 'user_role.kind'), 'anonymous_visitor') NOT IN ('anonymous_visitor', 'embedded_viewer', 'api_client', 'system_bot', 'service_account'));

-- XL-G1-023 must features with screens say how users find them
CREATE OR REPLACE VIEW v_r_xl_g1_023 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-G1-023'::text, format('must-have feature "%s" has screens but no discoverability entry', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND sv_text(f.id, 'feature.priority') = 'must'
  AND EXISTS (SELECT 1 FROM xm_desc(f.id) d JOIN plan_node s ON s.id = d AND s.node_type_id = 'screen')
  AND NOT xm_answered(f.id, 'feature.discoverability');

-- ======================= data (g2) =======================
-- XL-DATA-001 every action is guarded or justified (same test as XL-060)
CREATE OR REPLACE VIEW v_r_xl_data_001 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-DATA-001'::text, format('action "%s" has no allowed_for role and is not public with a reason', name)
FROM plan_node WHERE node_type_id = 'action' AND NOT has_link('allowed_for', id)
  AND NOT (coalesce(sv_text(id, 'action.authentication') = 'none_public', false) AND sv_text(id, 'action.public_reason') IS NOT NULL);

-- XL-DATA-002 no orphan entities (written by something and read or shown by something)
CREATE OR REPLACE VIEW v_r_xl_data_002 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-DATA-002'::text, format('entity "%s" is written by no action or job', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND NOT e.not_needed
  AND NOT EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['writes']) x JOIN plan_node w ON w.id = x WHERE w.node_type_id IN ('action', 'background_job'))
UNION ALL
SELECT e.plan_id, e.id, 'XL-DATA-002', format('entity "%s" is read or shown by nothing', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND NOT e.not_needed
  AND NOT EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['reads', 'shows']));

-- XL-DATA-003 every editable or create-only field is written by some action
CREATE OR REPLACE VIEW v_r_xl_data_003 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-DATA-003'::text, format('field "%s" is %s but no action writes it or its entity', f.name, sv_text(f.id, 'data_field.write_mode'))
FROM plan_node f WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.write_mode') IN ('editable', 'create_only')
  AND NOT EXISTS (SELECT 1 FROM plan_link w JOIN plan_node a ON a.id = w.from_node AND a.node_type_id = 'action'
                  WHERE w.link_type_id = 'writes' AND (w.to_node = f.id OR w.to_node = xm_ent(f.id)));

-- XL-DATA-013 the export path reads every exported personal-data entity
CREATE OR REPLACE VIEW v_r_xl_data_013 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-DATA-013'::text, format('entity "%s" is marked for the user export but nothing in a data_export feature reads or exports it', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.contains_personal_data') = 'true'
  AND sv_text(e.id, 'data_entity.included_in_user_export') = 'true'
  AND NOT EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['reads', 'exports']) x WHERE xm_in_kind(x, ARRAY['data_export']));

-- XL-DATA-014 the deletion path erases every personal-data entity (unless kept for a legal obligation)
CREATE OR REPLACE VIEW v_r_xl_data_014 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-DATA-014'::text, format('entity "%s" holds personal data but nothing in an account_deletion feature writes or erases it', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND xm_personal_entity(e.id)
  AND coalesce(sv_text(e.id, 'data_entity.erasure_on_account_deletion'), '') <> 'retain_for_legal_obligation'
  AND NOT EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['writes', 'erases']) x
                  WHERE xm_in_kind(x, ARRAY['account_deletion'])
                     OR EXISTS (SELECT 1 FROM plan_link t WHERE t.link_type_id = 'triggers' AND t.to_node = x AND xm_in_kind(t.from_node, ARRAY['account_deletion'])));

-- XL-080 every field belongs to an entity (nearest non-field ancestor is a data_entity)
CREATE OR REPLACE VIEW v_r_xl_080 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-080'::text, format('field "%s" is not inside a data_entity', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field'
  AND coalesce((SELECT a.node_type_id FROM xm_anc(f.id) a WHERE a.node_type_id <> 'data_field' ORDER BY a.depth LIMIT 1), '') <> 'data_entity';

-- XL-081 every entity has fields
CREATE OR REPLACE VIEW v_r_xl_081 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-081'::text, format('entity "%s" has no fields', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND NOT e.not_needed
  AND NOT EXISTS (SELECT 1 FROM plan_node f WHERE f.parent_id = e.id AND f.node_type_id = 'data_field');

-- XL-084 computed fields have a formula, are server-only and are not written by screen-called actions
CREATE OR REPLACE VIEW v_r_xl_084 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-084'::text, format('computed field "%s" needs a calculation and write_mode server_only', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.type') = 'computed'
  AND (NOT xm_answered(f.id, 'data_field.calculation') OR xm_efft(f.id, 'data_field.write_mode') IS DISTINCT FROM 'server_only')
UNION ALL
SELECT f.plan_id, f.id, 'XL-084', format('computed field "%s" is written by action "%s", which a screen calls', f.name, a.name)
FROM plan_node f JOIN plan_link w ON w.to_node = f.id AND w.link_type_id = 'writes' JOIN plan_node a ON a.id = w.from_node AND a.node_type_id = 'action'
WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.type') = 'computed'
  AND EXISTS (SELECT 1 FROM plan_link c JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen' WHERE c.link_type_id = 'calls' AND c.to_node = a.id);

-- XL-086 ownership chains end at a role without a cycle
CREATE OR REPLACE VIEW v_r_xl_086 (plan_id, node_id, rule_id, message) AS
WITH RECURSIVE ch(start_id, cur, path, cyc) AS (
  SELECT e.id, l.to_node, ARRAY[e.id], false FROM plan_node e JOIN plan_link l ON l.from_node = e.id AND l.link_type_id = 'owned_by' WHERE e.node_type_id = 'data_entity'
  UNION ALL
  SELECT ch.start_id, l.to_node, ch.path || ch.cur, ch.cur = ANY(ch.path)
  FROM ch JOIN plan_link l ON l.from_node = ch.cur AND l.link_type_id = 'owned_by' WHERE NOT ch.cyc AND array_length(ch.path, 1) < 100)
SELECT DISTINCT e.plan_id, e.id, 'XL-086'::text, format('entity "%s" ownership chain loops back on itself', e.name)
FROM ch JOIN plan_node e ON e.id = ch.start_id WHERE ch.cyc
UNION ALL
SELECT e.plan_id, e.id, 'XL-086', format('entity "%s" ownership chain never reaches a role', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND has_link('owned_by', e.id)
  AND NOT EXISTS (SELECT 1 FROM ch JOIN plan_node t ON t.id = ch.cur AND t.node_type_id = 'user_role' WHERE ch.start_id = e.id);

-- XL-089 personal data has a retention period
CREATE OR REPLACE VIEW v_r_xl_089 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-089'::text, format('entity "%s" holds personal data but has no retention period', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.contains_personal_data') = 'true'
  AND NOT xm_answered(e.id, 'data_entity.retention_period');

-- XL-090 foreign keys say what happens on delete, consistent with the target's erasure
CREATE OR REPLACE VIEW v_r_xl_090 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-090'::text, format('reference field "%s" has no on_delete rule', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field' AND has_link('references', f.id) AND NOT xm_answered(f.id, 'data_field.on_delete')
UNION ALL
SELECT f.plan_id, f.id, 'XL-090', format('field "%s" restricts deletes of "%s", which is deleted on account deletion', f.name, t.name)
FROM plan_node f JOIN plan_link l ON l.from_node = f.id AND l.link_type_id = 'references' JOIN plan_node t ON t.id = l.to_node
WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.on_delete') = 'restrict'
  AND sv_text(t.id, 'data_entity.erasure_on_account_deletion') = 'delete';

-- XL-092 enum fields have an initial value (or are required) and list their values
CREATE OR REPLACE VIEW v_r_xl_092 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-092'::text, format('enum field "%s" needs allowed values and a default (or required = true)', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.type') = 'enum'
  AND (NOT xm_answered(f.id, 'data_field.allowed_values')
       OR (coalesce(sv_text(f.id, 'data_field.default_value'), 'none') = 'none' AND sv_text(f.id, 'data_field.required') IS DISTINCT FROM 'true'));

-- XL-093 written entities are read somewhere
CREATE OR REPLACE VIEW v_r_xl_093 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-093'::text, format('entity "%s" is written but never read, shown or exported', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity'
  AND EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['writes']))
  AND NOT EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['reads', 'shows', 'exports', 'returns']))
  AND sv_text(e.id, 'data_entity.included_in_user_export') IS DISTINCT FROM 'true';

-- XL-094 integrations that receive personal data declare it and are listed as processors
CREATE OR REPLACE VIEW v_r_xl_094 (plan_id, node_id, rule_id, message) AS
WITH pairs AS (
  SELECT DISTINCT x.plan_id, x.id xid, x.name xname, i.id iid, i.name iname FROM plan_node x
  JOIN plan_link u ON u.from_node = x.id AND u.link_type_id = 'uses' JOIN plan_node i ON i.id = u.to_node
  WHERE x.node_type_id IN ('action', 'background_job', 'ai_feature')
    AND EXISTS (SELECT 1 FROM plan_link r JOIN plan_node t ON t.id = r.to_node WHERE r.from_node = x.id AND r.link_type_id = 'reads'
                AND ((t.node_type_id = 'data_field' AND xm_personal_field(t.id))
                     OR (t.node_type_id = 'data_entity' AND EXISTS (SELECT 1 FROM xm_fields(t.id) f WHERE xm_personal_field(f))))))
SELECT plan_id, iid, 'XL-094'::text, format('"%s" reads personal data and uses integration "%s", which does not declare personal data sent', xname, iname)
FROM pairs WHERE coalesce(sv_text(iid, 'integration.personal_data_sent'), 'none') = 'none'
UNION ALL
SELECT p.plan_id, p.iid, 'XL-094', format('integration "%s" receives personal data but is not in area_privacy_legal.processors', p.iname)
FROM (SELECT DISTINCT plan_id, iid, iname FROM pairs) p
WHERE xm_pv(p.plan_id, 'area_privacy_legal.processors') IS NOT NULL
  AND NOT xm_mentions(xm_pv(p.plan_id, 'area_privacy_legal.processors')::text, p.iname)
  AND NOT xm_mentions(xm_pv(p.plan_id, 'area_privacy_legal.processors')::text, sv_text(p.iid, 'integration.provider'));

-- XL-096 team apps confirm tenant scope on owned records
CREATE OR REPLACE VIEW v_r_xl_096 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-096'::text, format('entity "%s" is %s in a team app but its tenant_scope is not confirmed', e.name, sv_text(e.id, 'data_entity.ownership_model'))
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND xm_kind_exists(e.plan_id, ARRAY['teams_orgs'])
  AND sv_text(e.id, 'data_entity.ownership_model') IN ('user_owned', 'tenant_owned')
  AND NOT EXISTS (SELECT 1 FROM plan_slot_value v WHERE v.plan_node_id = e.id AND v.slot_id = 'data_entity.tenant_scope'
                  AND v.status = 'filled' AND coalesce(v.decided_by, '') <> 'default');

-- XL-122 retention periods are enforced by a retention job
CREATE OR REPLACE VIEW v_r_xl_122 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-122'::text, format('entity "%s" has retention %s but no retention_delete job writes or erases it', e.name, sv_text(e.id, 'data_entity.retention_period'))
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.retention_period') IS NOT NULL
  AND sv_text(e.id, 'data_entity.retention_period') !~* 'forever|indefinite|never'
  AND NOT EXISTS (SELECT 1 FROM xm_touchers(e.id, ARRAY['writes', 'erases']) x JOIN plan_node j ON j.id = x
                  WHERE j.node_type_id = 'background_job' AND sv_text(j.id, 'background_job.job_kind') = 'retention_delete');

-- XL-123 integration data_sent naming personal fields means personal data is sent
CREATE OR REPLACE VIEW v_r_xl_123 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT ON (i.id) i.plan_id, i.id, 'XL-123'::text, format('integration "%s" is sent personal field "%s" but personal_data_sent is none', i.name, f.name)
FROM plan_node i JOIN plan_node f ON f.plan_id = i.plan_id AND f.node_type_id = 'data_field' AND xm_personal_field(f.id)
WHERE i.node_type_id = 'integration' AND sv_text(i.id, 'integration.personal_data_sent') = 'none'
  AND xm_mentions(sv_text(i.id, 'integration.data_sent'), f.name)
ORDER BY i.id, f.id;

-- R2-A-010 restricted records protect their sensitive fields
CREATE OR REPLACE VIEW v_r_r2_a_010 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'R2-A-010'::text, format('restricted entity "%s" has no field encrypted, hashed or tokenized', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.classification') = 'restricted'
  AND NOT EXISTS (SELECT 1 FROM xm_fields(e.id) f WHERE sv_text(f, 'data_field.encryption') IN ('field_encrypted', 'hashed_one_way', 'tokenized_by_provider'));

-- R2-A-002 promised backup expiry covers the real backup retention
CREATE OR REPLACE VIEW v_r_r2_a_002 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'R2-A-002'::text, format('entity "%s" promises backup expiry %s, shorter than backup retention %s', e.name,
       sv_text(e.id, 'data_entity.backup_expiry'), xm_pe(e.plan_id, 'area_reliability.backup_retention') #>> '{}')
FROM plan_node e WHERE e.node_type_id = 'data_entity' AND xm_personal_entity(e.id)
  AND xm_dur(sv_text(e.id, 'data_entity.backup_expiry')) < xm_dur(xm_pe(e.plan_id, 'area_reliability.backup_retention') #>> '{}');

-- R2-A-005 association entities linking the same type twice declare relation rules
CREATE OR REPLACE VIEW v_r_r2_a_005 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT e.plan_id, e.id, 'R2-A-005'::text, format('association "%s" references "%s" twice but self_relation/relation_types are not set', e.name, t.name)
FROM plan_node e JOIN plan_node f ON f.parent_id = e.id AND f.node_type_id = 'data_field'
JOIN plan_link l ON l.from_node = f.id AND l.link_type_id = 'references' JOIN plan_node t ON t.id = l.to_node
WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.kind') = 'association'
  AND (SELECT count(*) FROM plan_node f2 JOIN plan_link l2 ON l2.from_node = f2.id AND l2.link_type_id = 'references' WHERE f2.parent_id = e.id AND l2.to_node = t.id) >= 2
  AND (sv_text(e.id, 'data_entity.self_relation') IS DISTINCT FROM 'true' OR NOT xm_answered(e.id, 'data_entity.relation_types'));

-- R2-C-XL-002 every synced entity has sync rules
CREATE OR REPLACE VIEW v_r_r2_c_xl_002 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT e.plan_id, e.id, 'R2-C-XL-002'::text, format('entity "%s" is synced offline but has no sync_direction (or no conflict rule for two_way)', e.name)
FROM plan_node f CROSS JOIN LATERAL xm_refs(f.plan_id, sv(f.id, 'feature.offline_sync_entities')) r(id)
JOIN plan_node e ON e.id = r.id AND e.node_type_id = 'data_entity'
WHERE f.node_type_id = 'feature'
  AND (NOT xm_answered(e.id, 'data_entity.sync_direction')
       OR (sv_text(e.id, 'data_entity.sync_direction') = 'two_way' AND NOT xm_answered(e.id, 'data_entity.sync_conflict_resolution')));

-- ======================= actions =======================
-- XL-047 screens calling a read action share its roles (public action counts as all roles)
CREATE OR REPLACE VIEW v_r_xl_047 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-047'::text, format('screen "%s" is open to role "%s" but read action "%s" is not', s.name, r.name, a.name)
FROM plan_link c JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen' JOIN plan_node a ON a.id = c.to_node
JOIN plan_link sr ON sr.from_node = s.id AND sr.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = sr.to_node
WHERE c.link_type_id = 'calls' AND NOT has_link('writes', a.id) AND NOT has_link('erases', a.id) AND NOT xm_action_public(a.id)
  AND NOT has_link('allowed_for', a.id, r.id);

-- XL-054 UI-only actions are called by a screen
CREATE OR REPLACE VIEW v_r_xl_054 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-054'::text, format('action "%s" is internal_ui_only but no screen calls it', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.exposure') = 'internal_ui_only'
  AND NOT EXISTS (SELECT 1 FROM plan_link c JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen' WHERE c.link_type_id = 'calls' AND c.to_node = a.id);

-- XL-062 externally exposed actions belong to an API feature and are under a contract check
CREATE OR REPLACE VIEW v_r_xl_062 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-062'::text, format('action "%s" is exposed as %s but is not inside a public_api feature', a.name, sv_text(a.id, 'action.exposure'))
FROM plan_node a WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.exposure') IN ('public_api', 'partner_api')
  AND NOT xm_in_kind(a.id, ARRAY['public_api'])
UNION ALL
SELECT a.plan_id, a.id, 'XL-062', format('webhook receiver "%s" is not inside an inbound_webhooks feature', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.exposure') = 'webhook_receiver'
  AND NOT xm_in_kind(a.id, ARRAY['inbound_webhooks', 'public_api'])
UNION ALL
SELECT a.plan_id, a.id, 'XL-062', format('API action "%s" is covered by no contract check', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.exposure') IN ('public_api', 'partner_api')
  AND NOT EXISTS (SELECT 1 FROM xm_checks_for(a.id) c WHERE xm_check_kind(c) = 'contract')
  AND NOT EXISTS (SELECT 1 FROM plan_node c WHERE c.plan_id = a.plan_id AND c.node_type_id = 'check' AND xm_check_kind(c.id) = 'contract'
                  AND xm_mentions(sv_text(c.id, 'check.scenario_ids'), a.name));

-- XL-063 writing actions state their failure behaviour as IF/THEN lines (and a dependency-down line when they use an integration)
CREATE OR REPLACE VIEW v_r_xl_063 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-063'::text,
  CASE WHEN NOT xm_answered(a.id, 'action.failure_cases') THEN format('writing action "%s" has no failure_cases', a.name)
       WHEN coalesce(sv_text(a.id, 'action.failure_cases'), '') !~* '\mif\M.*\mthen\M' THEN format('writing action "%s": failure_cases has no IF ... THEN statement', a.name)
       ELSE format('action "%s" uses an integration but failure_cases has no dependency-down / timeout case', a.name) END
FROM plan_node a WHERE a.node_type_id = 'action' AND has_link('writes', a.id) AND NOT xm_is_nn(a.id, 'action.failure_cases')
  AND (NOT xm_answered(a.id, 'action.failure_cases')
       OR coalesce(sv_text(a.id, 'action.failure_cases'), '') !~* '\mif\M.*\mthen\M'
       OR (has_link('uses', a.id) AND coalesce(sv_text(a.id, 'action.failure_cases'), '') !~* '(down|unavailable|outage|time[sd]? ?out|timeout|unreachable|fails|error from)'));

-- XL-065 actions on owned records by id state their object-level rule
CREATE OR REPLACE VIEW v_r_xl_065 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT ON (a.id) a.plan_id, a.id, 'XL-065'::text, format('action "%s" (%s) touches owned entity "%s" by id but has no object_authz_rule', a.name,
       coalesce(sv_text(a.id, 'action.operation'), sv_text(a.id, 'action.target_scope')), e.name)
FROM plan_node a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id IN ('reads', 'writes') JOIN plan_node e ON e.id = xm_ent(l.to_node)
WHERE a.node_type_id = 'action' AND has_link('owned_by', e.id)
  AND coalesce(sv_text(e.id, 'data_entity.ownership_model'), '') NOT IN ('role_shared', 'public_reference', 'system_owned')
  AND (sv_text(a.id, 'action.operation') IN ('read_one', 'update', 'delete', 'download') OR sv_text(a.id, 'action.target_scope') = 'single_record_by_id')
  AND coalesce(sv_text(a.id, 'action.target_scope'), '') <> 'caller_own'
  AND NOT xm_answered(a.id, 'action.object_authz_rule')
ORDER BY a.id, e.id;

-- XL-066 costly or public actions are rate limited (and sending / AI actions set their own limit)
CREATE OR REPLACE VIEW v_r_xl_066 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-066'::text, format('action "%s" is public, sends, uses an integration or invokes AI but has no rate limit (own or app-wide)', a.name)
FROM plan_node a WHERE a.node_type_id = 'action'
  AND (xm_action_public(a.id) OR has_link('sends', a.id) OR has_link('uses', a.id) OR has_link('invokes', a.id))
  AND coalesce(sv_text(a.id, 'action.execution_side'), 'server') <> 'client_local'
  AND NOT xm_answered(a.id, 'action.rate_limit') AND NOT xm_pans(a.plan_id, 'area_security.rate_limiting')
UNION ALL
SELECT a.plan_id, a.id, 'XL-066', format('warning: action "%s" sends messages or invokes AI and relies only on the app-wide rate limit', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND (has_link('sends', a.id) OR has_link('invokes', a.id))
  AND coalesce(sv_text(a.id, 'action.execution_side'), 'server') <> 'client_local'
  AND NOT xm_answered(a.id, 'action.rate_limit') AND xm_pans(a.plan_id, 'area_security.rate_limiting');

-- XL-067 inbound webhooks verify the sender and are wired to their provider
CREATE OR REPLACE VIEW v_r_xl_067 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-067'::text, format('webhook receiver "%s" needs a uses link to its provider plus webhook_signature and webhook_dedupe', a.name)
FROM plan_node a WHERE a.node_type_id = 'action'
  AND (sv_text(a.id, 'action.exposure') = 'webhook_receiver' OR sv_text(a.id, 'action.kind') = 'inbound_webhook')
  AND (NOT has_link('uses', a.id) OR NOT xm_answered(a.id, 'action.webhook_signature') OR NOT xm_answered(a.id, 'action.webhook_dedupe'))
UNION ALL
SELECT a.plan_id, a.id, 'XL-067', format('integration "%s" sends webhooks but does not name receiver "%s" as its inbound_webhook_action', i.name, a.name)
FROM plan_node a JOIN plan_link u ON u.from_node = a.id AND u.link_type_id = 'uses' JOIN plan_node i ON i.id = u.to_node
WHERE a.node_type_id = 'action' AND (sv_text(a.id, 'action.exposure') = 'webhook_receiver' OR sv_text(a.id, 'action.kind') = 'inbound_webhook')
  AND sv_text(i.id, 'integration.provider_webhooks') = 'true'
  AND a.id NOT IN (SELECT xm_refs(i.plan_id, sv(i.id, 'integration.inbound_webhook_action')));

-- XL-068 every action does something
CREATE OR REPLACE VIEW v_r_xl_068 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-068'::text, format('action "%s" reads, writes, sends, triggers and uses nothing', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND NOT a.not_needed
  AND NOT EXISTS (SELECT 1 FROM plan_link l WHERE l.from_node = a.id
                  AND l.link_type_id IN ('reads', 'writes', 'sends', 'triggers', 'uses', 'erases', 'exports', 'emits', 'invokes', 'calls', 'returns', 'connects_to'));

-- XL-069 admin-only actions are admin-only and are not reached from non-admin screens without role gating
CREATE OR REPLACE VIEW v_r_xl_069 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-069'::text, format('admin_only action "%s" is allowed for non-privileged role "%s"', a.name, r.name)
FROM plan_node a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = l.to_node
WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.exposure') = 'admin_only' AND NOT xm_privileged(r.id)
UNION ALL
SELECT s.plan_id, s.id, 'XL-069', format('screen "%s" is open to non-privileged roles and calls admin action "%s" without role_gated_controls', s.name, a.name)
FROM plan_link c JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen' JOIN plan_node a ON a.id = c.to_node
WHERE c.link_type_id = 'calls'
  AND (sv_text(a.id, 'action.exposure') = 'admin_only'
       OR (has_link('allowed_for', a.id) AND NOT EXISTS (SELECT 1 FROM xm_roles(a.id) r WHERE NOT xm_privileged(r))))
  AND (xm_screen_public(s.id) OR EXISTS (SELECT 1 FROM xm_roles(s.id) r WHERE NOT xm_privileged(r)))
  AND NOT (sv(s.id, 'screen.role_gated_controls') IS NOT NULL AND sv(s.id, 'screen.role_gated_controls') <> '[]'::jsonb);

-- XL-070 safe methods never write
CREATE OR REPLACE VIEW v_r_xl_070 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-070'::text, format('action "%s" uses %s but writes or erases data', a.name, sv_text(a.id, 'action.http_method'))
FROM plan_node a WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.http_method') IN ('GET', 'HEAD', 'OPTIONS')
  AND (has_link('writes', a.id) OR has_link('erases', a.id));

-- XL-071 routes and CLI commands are unique
CREATE OR REPLACE VIEW v_r_xl_071 (plan_id, node_id, rule_id, message) AS
WITH r AS (
  SELECT a.plan_id, a.id, a.name, sv_text(a.id, 'action.http_method') m,
         lower(regexp_replace(regexp_replace(btrim(sv_text(a.id, 'action.path')), '(:[A-Za-z_][A-Za-z0-9_]*|\{[^}]*\}|<[^>]*>)', '{}', 'g'), '/+$', '')) p
  FROM plan_node a WHERE a.node_type_id = 'action' AND coalesce(sv_text(a.id, 'action.kind'), 'http_endpoint') = 'http_endpoint'
    AND sv_text(a.id, 'action.http_method') IS NOT NULL AND sv_text(a.id, 'action.path') IS NOT NULL),
c AS (
  SELECT a.plan_id, a.id, a.name, lower(btrim(sv_text(a.id, 'action.cli_command'))) cmd FROM plan_node a
  WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.kind') = 'cli_command' AND sv_text(a.id, 'action.cli_command') IS NOT NULL)
SELECT x.plan_id, x.id, 'XL-071'::text, format('action "%s" has the same route %s %s as "%s"', x.name, x.m, x.p, y.name)
FROM r x JOIN r y ON y.plan_id = x.plan_id AND y.m = x.m AND y.p = x.p AND y.id <> x.id
UNION ALL
SELECT x.plan_id, x.id, 'XL-071', format('CLI action "%s" has the same command as "%s"', x.name, y.name)
FROM c x JOIN c y ON y.plan_id = x.plan_id AND y.cmd = x.cmd AND y.id <> x.id;

-- XL-072 (part) server_only fields are never in an action's writable_fields
CREATE OR REPLACE VIEW v_r_xl_072 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'XL-072'::text, format('action "%s" lists server_only field "%s" in writable_fields', a.name, f.name)
FROM plan_node a JOIN plan_link w ON w.from_node = a.id AND w.link_type_id = 'writes'
JOIN plan_node f ON f.node_type_id = 'data_field' AND (f.id = w.to_node OR f.id IN (SELECT xm_fields(w.to_node)))
WHERE a.node_type_id = 'action' AND sv_text(f.id, 'data_field.write_mode') = 'server_only'
  AND xm_mentions(sv_text(a.id, 'action.writable_fields'), f.name);

-- XL-073 lists are paginated
CREATE OR REPLACE VIEW v_r_xl_073 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-073'::text, format('%s action "%s" has no pagination', sv_text(a.id, 'action.operation'), a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.operation') IN ('list', 'search')
  AND NOT xm_answered(a.id, 'action.pagination');

-- XL-074 (part) every sends/triggers target is named in the action's side_effects
CREATE OR REPLACE VIEW v_r_xl_074 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-074'::text, format('action "%s" %s "%s" but side_effects does not mention it', a.name, l.link_type_id, t.name)
FROM plan_node a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id IN ('sends', 'triggers') JOIN plan_node t ON t.id = l.to_node
WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.side_effects') IS NOT NULL
  AND NOT xm_mentions(sv_text(a.id, 'action.side_effects'), t.name);

-- R1-G2-XL-006 hidden fields are not filter or sort oracles
CREATE OR REPLACE VIEW v_r_r1_g2_xl_006 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R1-G2-XL-006'::text, format('action "%s" filters/sorts on field "%s", which its roles may not read or which is hidden', a.name, f.name)
FROM plan_node a CROSS JOIN LATERAL xm_refs(a.plan_id, sv(a.id, 'action.filter_sort_fields')) r(id)
JOIN plan_node f ON f.id = r.id AND f.node_type_id = 'data_field'
WHERE a.node_type_id = 'action'
  AND (sv_text(f.id, 'data_field.output_exposure') IN ('never_returned', 'masked')
       OR sv_text(f.id, 'data_field.type') IN ('password_hash', 'secret_token')
       OR (sv(f.id, 'data_field.read_roles') IS NOT NULL
           AND EXISTS (SELECT 1 FROM xm_roles(a.id) x WHERE x NOT IN (SELECT xm_refs(a.plan_id, sv(f.id, 'data_field.read_roles'))))))
UNION ALL
SELECT f.plan_id, f.id, 'R1-G2-XL-006', format('field "%s" is filterable or sortable but never returned', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.output_exposure') = 'never_returned'
  AND (sv_text(f.id, 'data_field.filterable') = 'true' OR sv_text(f.id, 'data_field.sortable') = 'true');

-- R1-G2-XL-007 caller-supplied parent ids are authorized (reference fields named in writable_fields)
CREATE OR REPLACE VIEW v_r_r1_g2_xl_007 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'R1-G2-XL-007'::text, format('action "%s" takes reference "%s" to owned entity "%s" but %s', a.name, f.name, p.name,
  CASE WHEN NOT xm_answered(a.id, 'action.referenced_record_authz') THEN 'has no referenced_record_authz'
       WHEN NOT has_link('reads', a.id, p.id) THEN 'does not read it' ELSE 'does not enforce it' END)
FROM plan_node a JOIN plan_link w ON w.from_node = a.id AND w.link_type_id = 'writes'
JOIN plan_node f ON f.node_type_id = 'data_field' AND (f.id = w.to_node OR f.id IN (SELECT xm_fields(w.to_node)))
JOIN plan_link rf ON rf.from_node = f.id AND rf.link_type_id = 'references' JOIN plan_node p ON p.id = rf.to_node
WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.operation') IN ('create', 'update', 'command', 'import')
  AND sv_text(f.id, 'data_field.type') = 'reference' AND xm_mentions(sv_text(a.id, 'action.writable_fields'), f.name)
  AND sv_text(p.id, 'data_entity.ownership_model') IN ('user_owned', 'tenant_owned', 'shared_between_users', 'possession_token')
  AND (NOT xm_answered(a.id, 'action.referenced_record_authz') OR NOT has_link('reads', a.id, p.id) OR NOT has_link('enforces', a.id, p.id));

-- R1-G2-XL-009 every writer of a limited counter uses the same safe update
CREATE OR REPLACE VIEW v_r_r1_g2_xl_009 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R1-G2-XL-009'::text, format('action "%s" writes limited counter "%s" without an atomic concurrency rule', a.name, f.name)
FROM plan_node f JOIN plan_link w ON w.to_node = f.id AND w.link_type_id = 'writes' JOIN plan_node a ON a.id = w.from_node AND a.node_type_id = 'action'
WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.limited_counter') = 'true'
  AND xm_efft(a.id, 'action.concurrency') IS DISTINCT FROM 'row_lock_or_atomic_update'
  AND xm_efft(a.id, 'action.concurrency') IS DISTINCT FROM 'unique_constraint_or_exclusion'
  AND xm_efft(a.id, 'action.concurrency') IS DISTINCT FROM 'timed_hold_then_confirm'
UNION ALL
SELECT u.plan_id, u.id, 'R1-G2-XL-009', format('"%s" compensates "%s", which writes limited counter "%s", but does not write it', u.name, t.name, f.name)
FROM plan_link c JOIN plan_node u ON u.id = c.from_node JOIN plan_node t ON t.id = c.to_node
JOIN plan_link w ON w.from_node = t.id AND w.link_type_id = 'writes' JOIN plan_node f ON f.id = w.to_node
WHERE c.link_type_id = 'compensates' AND f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.limited_counter') = 'true'
  AND NOT has_link('writes', u.id, f.id);

-- R1-G2-XL-010 device-local commands reach server data only through server actions
CREATE OR REPLACE VIEW v_r_r1_g2_xl_010 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R1-G2-XL-010'::text, format('client-local action "%s" %s "%s", which is not device-only', a.name, l.link_type_id, e.name)
FROM plan_node a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id IN ('reads', 'writes') JOIN plan_node e ON e.id = xm_ent(l.to_node)
WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.execution_side') = 'client_local'
  AND coalesce(sv_text(e.id, 'data_entity.storage_location'), '') <> 'client_device_only'
UNION ALL
SELECT a.plan_id, a.id, 'R1-G2-XL-010', format('client-local action "%s" runs on service component "%s"', a.name, c.name)
FROM plan_node a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id = 'runs_on' JOIN plan_node c ON c.id = l.to_node AND c.node_type_id = 'service_component'
WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.execution_side') = 'client_local';

-- R1-G3-107 booking creation locks the slot
CREATE OR REPLACE VIEW v_r_r1_g3_107 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R1-G3-107'::text, format('booking action "%s" creates records without a concurrency rule or slot hold', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND xm_in_kind(a.id, ARRAY['scheduling_booking'])
  AND sv_text(a.id, 'action.operation') = 'create' AND has_link('writes', a.id)
  AND coalesce(xm_efft(a.id, 'action.concurrency'), 'not_applicable') = 'not_applicable'
  AND NOT EXISTS (SELECT 1 FROM xm_anc(a.id) f WHERE f.node_type_id = 'feature' AND f.kind = 'scheduling_booking' AND xm_answered(f.id, 'feature.booking_slot_hold'));

-- ======================= jobs, integrations, AI =======================
-- XL-JOB-003 queued jobs have a dead-letter path
CREATE OR REPLACE VIEW v_r_xl_job_003 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-JOB-003'::text, format('%s job "%s" needs dead_letter and dlq_alert', sv_text(j.id, 'background_job.trigger_type'), j.name)
FROM plan_node j WHERE j.node_type_id = 'background_job' AND sv_text(j.id, 'background_job.trigger_type') IN ('queue_event', 'delayed_one_time')
  AND (NOT xm_answered(j.id, 'background_job.dead_letter') OR NOT xm_answered(j.id, 'background_job.dlq_alert'));

-- XL-114 every job produces an effect
CREATE OR REPLACE VIEW v_r_xl_114 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-114'::text, format('job "%s" writes, sends and uses nothing', j.name)
FROM plan_node j WHERE j.node_type_id = 'background_job' AND NOT j.not_needed
  AND NOT EXISTS (SELECT 1 FROM plan_link l WHERE l.from_node = j.id AND l.link_type_id IN ('writes', 'sends', 'uses', 'erases', 'exports', 'emits', 'triggers', 'invokes', 'calls'));

-- XL-115 jobs with effects are safe to retry
CREATE OR REPLACE VIEW v_r_xl_115 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-115'::text, format('job "%s" writes or sends but lacks idempotency, retry_policy or (queue jobs) dead_letter', j.name)
FROM plan_node j WHERE j.node_type_id = 'background_job'
  AND (has_link('writes', j.id) OR has_link('sends', j.id) OR has_link('erases', j.id))
  AND (NOT xm_answered(j.id, 'background_job.idempotency') OR NOT xm_answered(j.id, 'background_job.retry_policy')
       OR (sv_text(j.id, 'background_job.trigger_type') = 'queue_event' AND NOT xm_answered(j.id, 'background_job.dead_letter')));

-- XL-121 a job's external_calls match its uses links
CREATE OR REPLACE VIEW v_r_xl_121 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-121'::text, format('job "%s": external_calls lists "%s" but has no uses link to it', j.name, i.name)
FROM plan_node j CROSS JOIN LATERAL xm_refs(j.plan_id, sv(j.id, 'background_job.external_calls')) r(id) JOIN plan_node i ON i.id = r.id
WHERE j.node_type_id = 'background_job' AND NOT has_link('uses', j.id, i.id)
UNION ALL
SELECT j.plan_id, j.id, 'XL-121', format('job "%s" uses "%s" but external_calls does not list it', j.name, i.name)
FROM plan_node j JOIN plan_link u ON u.from_node = j.id AND u.link_type_id = 'uses' JOIN plan_node i ON i.id = u.to_node
WHERE j.node_type_id = 'background_job' AND sv(j.id, 'background_job.external_calls') IS NOT NULL
  AND i.id NOT IN (SELECT xm_refs(j.plan_id, sv(j.id, 'background_job.external_calls')));

-- R1-G3-105 user-scheduled work re-checks the owner
CREATE OR REPLACE VIEW v_r_r1_g3_105 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT j.plan_id, j.id, 'R1-G3-105'::text, format('job "%s" runs user-scheduled work but created_by_users is not true', j.name)
FROM plan_node j JOIN plan_link t ON t.to_node = j.id AND t.link_type_id = 'triggers'
WHERE j.node_type_id = 'background_job' AND xm_in_kind(t.from_node, ARRAY['scheduled_send', 'user_automations'])
  AND sv_text(j.id, 'background_job.created_by_users') IS DISTINCT FROM 'true';

-- R2-C-XL-004 pipeline steps form a graph without cycles
CREATE OR REPLACE VIEW v_r_r2_c_xl_004 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'R2-C-XL-004'::text, format('pipeline step "%s" is its own upstream through a cycle', j.name)
FROM plan_node j WHERE j.node_type_id = 'background_job' AND sv(j.id, 'background_job.pipeline_upstream') IS NOT NULL AND xm_pipe_cycle(j.id);

-- XL-INT-002 webhook-sending integration names its receiver, and the receiver uses it
CREATE OR REPLACE VIEW v_r_xl_int_002 (plan_id, node_id, rule_id, message) AS
SELECT i.plan_id, i.id, 'XL-INT-002'::text, format('integration "%s" sends webhooks but names no inbound_webhook_action', i.name)
FROM plan_node i WHERE i.node_type_id = 'integration' AND sv_text(i.id, 'integration.provider_webhooks') = 'true'
  AND NOT EXISTS (SELECT 1 FROM xm_refs(i.plan_id, sv(i.id, 'integration.inbound_webhook_action')) r JOIN plan_node a ON a.id = r AND a.node_type_id = 'action')
UNION ALL
SELECT i.plan_id, i.id, 'XL-INT-002', format('webhook action "%s" of integration "%s" has no uses link to it', a.name, i.name)
FROM plan_node i CROSS JOIN LATERAL xm_refs(i.plan_id, sv(i.id, 'integration.inbound_webhook_action')) r(id) JOIN plan_node a ON a.id = r.id AND a.node_type_id = 'action'
WHERE i.node_type_id = 'integration' AND sv_text(i.id, 'integration.provider_webhooks') = 'true' AND NOT has_link('uses', a.id, i.id);

-- XL-INT-004 notification providers have a sending category
CREATE OR REPLACE VIEW v_r_xl_int_004 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT i.plan_id, i.id, 'XL-INT-004'::text, format('integration "%s" delivers notification "%s" but its category is %s', i.name, n.name, sv_text(i.id, 'integration.category'))
FROM plan_node n JOIN plan_node i ON i.plan_id = n.plan_id AND i.node_type_id = 'integration'
  AND (has_link('delivered_by', n.id, i.id) OR i.id IN (SELECT xm_refs(n.plan_id, sv(n.id, 'notification.delivery_integration'))))
WHERE n.node_type_id = 'notification' AND sv_text(i.id, 'integration.category') NOT IN ('email', 'sms_voice', 'push', 'chat_app');

-- XL-103 notification channel matches its delivery setup
CREATE OR REPLACE VIEW v_r_xl_103 (plan_id, node_id, rule_id, message) AS
WITH nd AS (
  SELECT n.plan_id, n.id, n.name, sv_text(n.id, 'notification.channel') ch,
         CASE sv_text(n.id, 'notification.channel') WHEN 'email' THEN 'email' WHEN 'sms' THEN 'sms_voice' WHEN 'voice_call' THEN 'sms_voice'
              WHEN 'whatsapp' THEN 'sms_voice' WHEN 'push_mobile' THEN 'push' WHEN 'push_web' THEN 'push' WHEN 'browser_notification' THEN 'push'
              WHEN 'chat_app' THEN 'chat_app' END cat
  FROM plan_node n WHERE n.node_type_id = 'notification' AND sv_text(n.id, 'notification.channel') IS NOT NULL)
SELECT d.plan_id, d.id, 'XL-103'::text, format('%s notification "%s" is delivered by "%s", whose category is %s', d.ch, d.name, i.name, sv_text(i.id, 'integration.category'))
FROM nd d JOIN plan_node i ON i.plan_id = d.plan_id AND i.node_type_id = 'integration'
  AND (has_link('delivered_by', d.id, i.id) OR i.id IN (SELECT xm_refs(d.plan_id, sv(d.id, 'notification.delivery_integration'))))
WHERE d.cat IS NOT NULL AND sv_text(i.id, 'integration.category') IS NOT NULL AND sv_text(i.id, 'integration.category') <> d.cat
UNION ALL
SELECT d.plan_id, d.id, 'XL-103', format('%s notification "%s" has no delivery integration', d.ch, d.name)
FROM nd d WHERE d.ch NOT IN ('in_app', 'webhook', 'postal_mail') AND NOT has_link('delivered_by', d.id)
  AND NOT EXISTS (SELECT 1 FROM xm_refs(d.plan_id, sv(d.id, 'notification.delivery_integration')))
UNION ALL
SELECT d.plan_id, d.id, 'XL-103', format('email notification "%s" but area_email_delivery is missing or not needed', d.name)
FROM nd d WHERE d.ch = 'email' AND xm_single(d.plan_id, 'area_email_delivery') IS NULL
UNION ALL
SELECT d.plan_id, d.id, 'XL-103', format('push notification "%s" but there is no push_notifications feature', d.name)
FROM nd d WHERE d.ch IN ('push_mobile', 'push_web') AND NOT xm_kind_exists(d.plan_id, ARRAY['push_notifications']);

-- XL-104 security notices cannot be turned off
CREATE OR REPLACE VIEW v_r_xl_104 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-104'::text, format('security notification "%s" has user_control %s, needs always_sent', n.name, coalesce(xm_efft(n.id, 'notification.user_control'), 'unset'))
FROM plan_node n WHERE n.node_type_id = 'notification'
  AND (coalesce(sv_text(n.id, 'notification.security_event'), 'none') <> 'none' OR sv_text(n.id, 'notification.purpose_class') = 'security')
  AND xm_efft(n.id, 'notification.user_control') IS DISTINCT FROM 'always_sent';

-- XL-105 marketing messages need consent and an off switch
CREATE OR REPLACE VIEW v_r_xl_105 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-105'::text, format('marketing notification "%s" needs a consent basis other than none_needed and must not be always_sent', n.name)
FROM plan_node n WHERE n.node_type_id = 'notification' AND sv_text(n.id, 'notification.purpose_class') = 'marketing'
  AND (coalesce(xm_efft(n.id, 'notification.consent_basis'), 'none_needed') = 'none_needed' OR xm_efft(n.id, 'notification.user_control') = 'always_sent');

-- R2-B-XL-011 user-scheduled reminders can be turned off
CREATE OR REPLACE VIEW v_r_r2_b_xl_011 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'R2-B-XL-011'::text, format('reminder "%s" the user scheduled has user_control %s, should be user_can_turn_off', n.name, coalesce(xm_efft(n.id, 'notification.user_control'), 'unset'))
FROM plan_node n WHERE n.node_type_id = 'notification' AND sv_text(n.id, 'notification.purpose_class') = 'user_requested_reminder'
  AND xm_efft(n.id, 'notification.user_control') IS DISTINCT FROM 'user_can_turn_off';

-- XL-G5-005 marketing email has a sign-in-free unsubscribe action
CREATE OR REPLACE VIEW v_r_xl_g5_005 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-G5-005'::text, format('marketing email "%s" but no public unsubscribe action exists', n.name)
FROM plan_node n WHERE n.node_type_id = 'notification' AND sv_text(n.id, 'notification.purpose_class') = 'marketing'
  AND sv_text(n.id, 'notification.channel') = 'email'
  AND NOT EXISTS (SELECT 1 FROM plan_node a WHERE a.plan_id = n.plan_id AND a.node_type_id = 'action'
                  AND sv_text(a.id, 'action.authentication') IN ('none_public', 'webhook_signature')
                  AND (a.name ~* 'unsubscri' OR coalesce(sv_text(a.id, 'action.path'), '') ~* 'unsubscri'));

-- XL-G5-004 subscriptions have failed-payment and confirmation notifications (matched by name)
CREATE OR REPLACE VIEW v_r_xl_g5_004 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-G5-004'::text, format('subscriptions feature "%s" has no %s notification', f.name, k.what)
FROM plan_node f CROSS JOIN (VALUES ('payment failed', '(pay|charge|card).*(fail|declin)|(fail|declin).*(pay|charge|card)'),
                                    ('subscription confirmation', 'subscri.*(confirm|start|welcome|receipt|activ)|(confirm|welcome|receipt).*subscri')) k(what, re)
WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) = 'subscriptions'
  AND NOT EXISTS (SELECT 1 FROM plan_node n WHERE n.plan_id = f.plan_id AND n.node_type_id = 'notification' AND n.name ~* k.re);

-- XL-116 every AI feature has a spend cap
CREATE OR REPLACE VIEW v_r_xl_116 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'XL-116'::text, format('AI feature "%s" has no spend cap', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature' AND coalesce(sv_text(x.id, 'ai_feature.inference_hosting'), '') NOT IN ('self_hosted_server', 'on_device')
  AND (NOT xm_answered(x.id, 'ai_feature.spend_cap') OR xm_is_nn(x.id, 'ai_feature.spend_cap'));

-- XL-117 user-facing AI discloses AI
CREATE OR REPLACE VIEW v_r_xl_117 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'XL-117'::text, format('AI feature "%s" is user-facing but has no disclosure', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature' AND NOT xm_answered(x.id, 'ai_feature.disclosure')
  AND (EXISTS (SELECT 1 FROM plan_link w JOIN plan_link sh ON sh.link_type_id = 'shows' AND (sh.to_node = w.to_node OR sh.to_node = xm_ent(w.to_node))
               WHERE w.from_node = x.id AND w.link_type_id = 'writes')
       OR EXISTS (SELECT 1 FROM plan_link i JOIN plan_link c ON c.to_node = i.from_node AND c.link_type_id = 'calls'
                  JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen' WHERE i.to_node = x.id AND i.link_type_id = 'invokes'));

-- XL-118 every AI feature is invoked and has a model
CREATE OR REPLACE VIEW v_r_xl_118 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'XL-118'::text, format('AI feature "%s" is invoked by no action or job', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature' AND NOT has_in_link('invokes', x.id)
UNION ALL
SELECT x.plan_id, x.id, 'XL-118', format('AI feature "%s" uses no ai_model integration and is not self-hosted', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature'
  AND NOT EXISTS (SELECT 1 FROM plan_link u WHERE u.from_node = x.id AND u.link_type_id = 'uses' AND sv_text(u.to_node, 'integration.category') = 'ai_model')
  AND coalesce(sv_text(x.id, 'ai_feature.inference_hosting'), '') NOT IN ('self_hosted_server', 'on_device')
  AND coalesce(sv_text(x.id, 'ai_feature.model_and_provider'), '') !~* 'self.?host|on.?device|local model';

-- XL-119 (part) AI tools map to actions the invoking roles may use; authorization stays outside the model
CREATE OR REPLACE VIEW v_r_xl_119 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT x.plan_id, x.id, 'XL-119'::text, format('AI feature "%s" exposes tool "%s" to role "%s", which may not run that action', x.name, a.name, r.name)
FROM plan_node x JOIN plan_link t ON t.from_node = x.id AND t.link_type_id = 'exposes_tool' JOIN plan_node a ON a.id = t.to_node
JOIN plan_link i ON i.to_node = x.id AND i.link_type_id = 'invokes' JOIN plan_link ar ON ar.from_node = i.from_node AND ar.link_type_id = 'allowed_for'
JOIN plan_node r ON r.id = ar.to_node
WHERE x.node_type_id = 'ai_feature' AND NOT xm_action_public(a.id) AND NOT has_link('allowed_for', a.id, r.id)
UNION ALL
SELECT x.plan_id, x.id, 'XL-119', format('AI feature "%s" exposes tools but uses_tools is not true or authorization_outside_model is not answered', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature' AND has_link('exposes_tool', x.id)
  AND (xm_efft(x.id, 'ai_feature.uses_tools') IS DISTINCT FROM 'true' OR NOT xm_answered(x.id, 'ai_feature.authorization_outside_model')
       OR xm_is_nn(x.id, 'ai_feature.authorization_outside_model'));

-- XL-120 AI features reading personal data state provider data terms
CREATE OR REPLACE VIEW v_r_xl_120 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'XL-120'::text, format('AI feature "%s" reads personal data but provider_data_terms or pii_in_prompts is missing', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature'
  AND EXISTS (SELECT 1 FROM plan_link r JOIN plan_node t ON t.id = r.to_node WHERE r.from_node = x.id AND r.link_type_id = 'reads'
              AND ((t.node_type_id = 'data_field' AND xm_personal_field(t.id)) OR (t.node_type_id = 'data_entity' AND xm_personal_entity(t.id))))
  AND (NOT xm_answered(x.id, 'ai_feature.provider_data_terms') OR NOT xm_answered(x.id, 'ai_feature.pii_in_prompts'));

-- XL-124 AI writes or outbound sends are confirmed or justified
CREATE OR REPLACE VIEW v_r_xl_124 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'XL-124'::text, format('AI feature "%s" writes data or sends outside the app but does not declare tool use and human confirmation', x.name)
FROM plan_node x WHERE x.node_type_id = 'ai_feature'
  AND (has_link('writes', x.id) OR EXISTS (SELECT 1 FROM plan_link u WHERE u.from_node = x.id AND u.link_type_id = 'uses'
                                           AND sv_text(u.to_node, 'integration.category') IN ('email', 'sms_voice', 'push', 'chat_app', 'payments')))
  AND (xm_efft(x.id, 'ai_feature.uses_tools') IS DISTINCT FROM 'true' OR NOT xm_answered(x.id, 'ai_feature.human_confirmation'));

-- XL-125 records read by retrieval have owners
CREATE OR REPLACE VIEW v_r_xl_125 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT x.plan_id, e.id, 'XL-125'::text, format('AI feature "%s" retrieves entity "%s", which has no owner to filter by', x.name, e.name)
FROM plan_node x JOIN plan_link r ON r.from_node = x.id AND r.link_type_id = 'reads' JOIN plan_node e ON e.id = xm_ent(r.to_node)
WHERE x.node_type_id = 'ai_feature' AND sv_text(x.id, 'ai_feature.uses_retrieval') = 'true'
  AND NOT has_link('owned_by', e.id) AND coalesce(sv_text(e.id, 'data_entity.ownership_model'), '') NOT IN ('system_owned', 'public_reference');

-- XL-127 AI spend caps fit the model integration's monthly budget (numbers parsed from text; unparseable skipped)
CREATE OR REPLACE VIEW v_r_xl_127 (plan_id, node_id, rule_id, message) AS
SELECT i.plan_id, i.id, 'XL-127'::text, format('AI spend caps using "%s" add up to %s, above its monthly budget %s', i.name, sum(xm_num(sv_text(x.id, 'ai_feature.spend_cap'))), xm_num(sv_text(i.id, 'integration.monthly_budget')))
FROM plan_node i JOIN plan_link u ON u.to_node = i.id AND u.link_type_id = 'uses' JOIN plan_node x ON x.id = u.from_node AND x.node_type_id = 'ai_feature'
WHERE i.node_type_id = 'integration' AND xm_num(sv_text(i.id, 'integration.monthly_budget')) IS NOT NULL AND xm_num(sv_text(x.id, 'ai_feature.spend_cap')) IS NOT NULL
GROUP BY i.plan_id, i.id, i.name
HAVING sum(xm_num(sv_text(x.id, 'ai_feature.spend_cap'))) > xm_num(sv_text(i.id, 'integration.monthly_budget'));

-- R1-G3-101 AI features are placed where their model runs
CREATE OR REPLACE VIEW v_r_r1_g3_101 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'R1-G3-101'::text, format('AI feature "%s" is %s but has no %s', x.name, sv_text(x.id, 'ai_feature.inference_hosting'),
  CASE sv_text(x.id, 'ai_feature.inference_hosting') WHEN 'self_hosted_server' THEN 'runs_on link to a service_component'
       WHEN 'on_device' THEN 'runs_on link to a client_app' ELSE 'uses link to an ai_model integration' END)
FROM plan_node x WHERE x.node_type_id = 'ai_feature' AND sv_text(x.id, 'ai_feature.inference_hosting') IS NOT NULL
  AND CASE sv_text(x.id, 'ai_feature.inference_hosting')
        WHEN 'self_hosted_server' THEN NOT EXISTS (SELECT 1 FROM plan_link l JOIN plan_node c ON c.id = l.to_node WHERE l.from_node = x.id AND l.link_type_id = 'runs_on' AND c.node_type_id = 'service_component')
        WHEN 'on_device' THEN NOT EXISTS (SELECT 1 FROM plan_link l JOIN plan_node c ON c.id = l.to_node WHERE l.from_node = x.id AND l.link_type_id = 'runs_on' AND c.node_type_id = 'client_app')
        ELSE NOT EXISTS (SELECT 1 FROM plan_link u WHERE u.from_node = x.id AND u.link_type_id = 'uses' AND sv_text(u.to_node, 'integration.category') = 'ai_model') END;

-- R1-G3-104 every path to a restricted model carries the same gate
CREATE OR REPLACE VIEW v_r_r1_g3_104 (plan_id, node_id, rule_id, message) AS
WITH g AS (
  SELECT x.plan_id, x.id xid, x.name xname, i.from_node inv,
         coalesce((SELECT array_agg(to_node ORDER BY to_node) FROM plan_link WHERE from_node = i.from_node AND link_type_id = 'gated_by'), '{}') gates
  FROM plan_node x JOIN plan_link i ON i.to_node = x.id AND i.link_type_id = 'invokes'
  WHERE x.node_type_id = 'ai_feature' AND xm_answered(x.id, 'ai_feature.model_access_control') AND sv(x.id, 'ai_feature.model_access_control') IS NOT NULL)
SELECT plan_id, xid, 'R1-G3-104'::text, format('AI feature "%s" has access control but its %s invokers carry different gates', xname, count(*))
FROM g GROUP BY plan_id, xid, xname HAVING count(DISTINCT gates) > 1;

-- R1-G3-106 (part) credential-bearing integrations state their audience
CREATE OR REPLACE VIEW v_r_r1_g3_106 (plan_id, node_id, rule_id, message) AS
SELECT i.plan_id, i.id, 'R1-G3-106'::text, format('integration "%s" uses %s but has no credential_audience', i.name, sv_text(i.id, 'integration.auth_method'))
FROM plan_node i WHERE i.node_type_id = 'integration' AND sv_text(i.id, 'integration.auth_method') IS NOT NULL
  AND sv_text(i.id, 'integration.auth_method') <> 'none_public' AND NOT xm_answered(i.id, 'integration.credential_audience');

-- ======================= events, components, clients, data sources =======================
-- R1-G2-XL-012 events carry only what their emitters touch
CREATE OR REPLACE VIEW v_r_r1_g2_xl_012 (plan_id, node_id, rule_id, message) AS
SELECT ev.plan_id, ev.id, 'R1-G2-XL-012'::text, format('event "%s" carries "%s", which no emitter reads or writes', ev.name, e.name)
FROM plan_node ev CROSS JOIN LATERAL xm_refs(ev.plan_id, sv(ev.id, 'event_type.payload_entities')) r(id) JOIN plan_node e ON e.id = r.id
WHERE ev.node_type_id = 'event_type'
  AND NOT EXISTS (SELECT 1 FROM plan_link em WHERE em.to_node = ev.id AND em.link_type_id = 'emits' AND xm_touches(em.from_node, ARRAY['reads', 'writes'], e.id))
UNION ALL
SELECT ev.plan_id, ev.id, 'R1-G2-XL-012', format('warning: event "%s" says no personal data in payload but carries "%s", which holds personal data (only ids allowed)', ev.name, e.name)
FROM plan_node ev CROSS JOIN LATERAL xm_refs(ev.plan_id, sv(ev.id, 'event_type.payload_entities')) r(id) JOIN plan_node e ON e.id = r.id
WHERE ev.node_type_id = 'event_type' AND sv_text(ev.id, 'event_type.personal_data_in_payload') = 'none'
  AND sv_text(e.id, 'data_entity.contains_personal_data') = 'true';

-- R1-G6-114 events that reach people say who receives them; emitted iff consumed
CREATE OR REPLACE VIEW v_r_r1_g6_114 (plan_id, node_id, rule_id, message) AS
SELECT ev.plan_id, ev.id, 'R1-G6-114'::text, format('event "%s" reaches screens, clients or notifications but has no delivered_to role', ev.name)
FROM plan_node ev WHERE ev.node_type_id = 'event_type' AND NOT has_link('delivered_to', ev.id)
  AND (EXISTS (SELECT 1 FROM plan_link l JOIN plan_node s ON s.id = l.from_node WHERE l.to_node = ev.id AND l.link_type_id = 'listens_to' AND s.node_type_id IN ('screen', 'client_app'))
       OR EXISTS (SELECT 1 FROM plan_link t JOIN plan_node n ON n.id = t.to_node WHERE t.from_node = ev.id AND t.link_type_id = 'triggers' AND n.node_type_id = 'notification'))
UNION ALL
SELECT ev.plan_id, ev.id, 'R1-G6-114', format('event "%s" is emitted but nothing listens, subscribes or is triggered by it', ev.name)
FROM plan_node ev WHERE ev.node_type_id = 'event_type' AND has_in_link('emits', ev.id)
  AND NOT has_in_link('listens_to', ev.id) AND NOT has_in_link('subscribes_to', ev.id) AND NOT has_link('triggers', ev.id)
UNION ALL
SELECT ev.plan_id, ev.id, 'R1-G6-114', format('event "%s" is consumed but nothing emits it', ev.name)
FROM plan_node ev WHERE ev.node_type_id = 'event_type' AND NOT has_in_link('emits', ev.id)
  AND (has_in_link('listens_to', ev.id) OR has_in_link('subscribes_to', ev.id) OR has_link('triggers', ev.id))
  AND coalesce(sv_text(ev.id, 'event_type.kind'), '') <> 'inbound_from_provider';

-- R1-G6-112 event audiences may read what the event carries
CREATE OR REPLACE VIEW v_r_r1_g6_112 (plan_id, node_id, rule_id, message) AS
WITH carried AS (
  SELECT ev.id ev, r e FROM plan_node ev CROSS JOIN LATERAL xm_refs(ev.plan_id, sv(ev.id, 'event_type.payload_entities')) r WHERE ev.node_type_id = 'event_type'
  UNION
  SELECT ev.id, w.to_node FROM plan_node ev JOIN plan_link em ON em.to_node = ev.id AND em.link_type_id = 'emits'
  JOIN plan_link w ON w.from_node = em.from_node AND w.link_type_id = 'writes' JOIN plan_node t ON t.id = w.to_node AND t.node_type_id = 'data_entity'
  WHERE ev.node_type_id = 'event_type' AND sv(ev.id, 'event_type.payload_entities') IS NULL
    AND NOT EXISTS (SELECT 1 FROM plan_link em2 WHERE em2.to_node = ev.id AND em2.link_type_id = 'emits' AND NOT has_link('writes', em2.from_node, w.to_node)))
SELECT v.plan_id, v.id, 'R1-G6-112'::text, format('event "%s" goes to role "%s", which has no enforced read path for "%s"', v.name, r.name, e.name)
FROM carried c JOIN plan_node v ON v.id = c.ev JOIN plan_node e ON e.id = c.e
JOIN plan_link d ON d.from_node = v.id AND d.link_type_id = 'delivered_to' JOIN plan_node r ON r.id = d.to_node
WHERE NOT EXISTS (SELECT 1 FROM plan_link rd WHERE rd.to_node = e.id AND rd.link_type_id = 'reads'
                  AND has_link('enforces', rd.from_node, e.id) AND has_link('allowed_for', rd.from_node, r.id));

-- R1-G6-113 realtime listeners are inside the event's audience
CREATE OR REPLACE VIEW v_r_r1_g6_113 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'R1-G6-113'::text, format('screen "%s" listens to "%s" but role "%s" is not in its audience', s.name, ev.name, r.name)
FROM plan_link l JOIN plan_node s ON s.id = l.from_node AND s.node_type_id = 'screen' JOIN plan_node ev ON ev.id = l.to_node
JOIN plan_link a ON a.from_node = s.id AND a.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = a.to_node
WHERE l.link_type_id = 'listens_to' AND NOT has_link('delivered_to', ev.id, r.id)
  AND NOT (sv(ev.id, 'event_type.payload_entities') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM xm_refs(ev.plan_id, sv(ev.id, 'event_type.payload_entities')) pe WHERE NOT has_link('enforces', s.id, pe)))
UNION ALL
SELECT s.plan_id, s.id, 'R1-G6-113', format('warning: screen "%s" listens to "%s" but shows nothing it carries', s.name, ev.name)
FROM plan_link l JOIN plan_node s ON s.id = l.from_node AND s.node_type_id = 'screen' JOIN plan_node ev ON ev.id = l.to_node
WHERE l.link_type_id = 'listens_to' AND sv(ev.id, 'event_type.payload_entities') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM plan_link sh WHERE sh.from_node = s.id AND sh.link_type_id = 'shows'
                  AND xm_ent(sh.to_node) IN (SELECT xm_refs(ev.plan_id, sv(ev.id, 'event_type.payload_entities'))));

-- R1-G3-102 no orphan service components
CREATE OR REPLACE VIEW v_r_r1_g3_102 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'R1-G3-102'::text, format('service component "%s" runs nothing and holds no data', c.name)
FROM plan_node c WHERE c.node_type_id = 'service_component' AND NOT has_in_link('runs_on', c.id) AND NOT xm_answered(c.id, 'service_component.data_held');

-- R1-G3-103 every shipped client has work on it
CREATE OR REPLACE VIEW v_r_r1_g3_103 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'R1-G3-103'::text, format('%s "%s" has no screen or action running on it', sv_text(c.id, 'client_app.kind'), c.name)
FROM plan_node c WHERE c.node_type_id = 'client_app' AND sv_text(c.id, 'client_app.kind') IN ('ios_app', 'android_app', 'desktop_app', 'cli', 'browser_extension')
  AND NOT EXISTS (SELECT 1 FROM plan_link l JOIN plan_node x ON x.id = l.from_node WHERE l.to_node = c.id AND l.link_type_id = 'runs_on' AND x.node_type_id IN ('screen', 'action'))
UNION ALL
SELECT c.plan_id, c.id, 'R1-G3-103', format('%s "%s" is not inside the feature it serves', sv_text(c.id, 'client_app.kind'), c.name)
FROM plan_node c WHERE c.node_type_id = 'client_app' AND sv_text(c.id, 'client_app.kind') IN ('sdk_library', 'embed_script')
  AND coalesce((SELECT node_type_id FROM plan_node WHERE id = c.parent_id), '') <> 'feature';

-- R1-G6-115 network-reachable components authenticate callers; internet-facing actions are not silently public
CREATE OR REPLACE VIEW v_r_r1_g6_115 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'R1-G6-115'::text, format('service component "%s" is reachable (%s) but caller_auth is missing or none', c.name, sv_text(c.id, 'service_component.network_exposure'))
FROM plan_node c WHERE c.node_type_id = 'service_component' AND sv_text(c.id, 'service_component.network_exposure') IN ('public_internet', 'private_network')
  AND (NOT xm_answered(c.id, 'service_component.caller_auth') OR xm_is_nn(c.id, 'service_component.caller_auth')
       OR coalesce(xm_efft(c.id, 'service_component.caller_auth'), '') ~* '^\s*(none|no auth|n/?a)\s*\.?$')
UNION ALL
SELECT a.plan_id, a.id, 'R1-G6-115', format('action "%s" runs on internet-facing "%s", is none_public and has no public_reason', a.name, c.name)
FROM plan_link l JOIN plan_node a ON a.id = l.from_node AND a.node_type_id = 'action' JOIN plan_node c ON c.id = l.to_node AND c.node_type_id = 'service_component'
WHERE l.link_type_id = 'runs_on' AND sv_text(c.id, 'service_component.network_exposure') = 'public_internet'
  AND xm_action_public(a.id) AND sv_text(a.id, 'action.public_reason') IS NULL;

-- R1-G6-116 work is placed on a component when there is more than one
CREATE OR REPLACE VIEW v_r_r1_g6_116 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'R1-G6-116'::text, format('%s "%s" runs on %s service components, needs exactly 1', x.node_type_id, x.name,
       (SELECT count(*) FROM plan_link l JOIN plan_node c ON c.id = l.to_node AND c.node_type_id = 'service_component' WHERE l.from_node = x.id AND l.link_type_id = 'runs_on'))
FROM plan_node x WHERE x.node_type_id IN ('action', 'background_job', 'ai_feature')
  AND coalesce(sv_text(x.id, 'action.execution_side'), 'server') <> 'client_local'
  AND (SELECT count(*) FROM plan_node c WHERE c.plan_id = x.plan_id AND c.node_type_id = 'service_component') >= 2
  AND (SELECT count(*) FROM plan_link l JOIN plan_node c ON c.id = l.to_node AND c.node_type_id = 'service_component' WHERE l.from_node = x.id AND l.link_type_id = 'runs_on') <> 1
UNION ALL
SELECT a.plan_id, a.id, 'R1-G6-116', format('externally exposed action "%s" runs on "%s", which is not internet-facing', a.name, c.name)
FROM plan_link l JOIN plan_node a ON a.id = l.from_node AND a.node_type_id = 'action' JOIN plan_node c ON c.id = l.to_node AND c.node_type_id = 'service_component'
WHERE l.link_type_id = 'runs_on' AND sv_text(a.id, 'action.exposure') IN ('public_api', 'partner_api', 'webhook_receiver')
  AND sv_text(c.id, 'service_component.network_exposure') IS NOT NULL AND sv_text(c.id, 'service_component.network_exposure') <> 'public_internet';

-- R1-G6-117 every client app has a credential storage decision and is reached
CREATE OR REPLACE VIEW v_r_r1_g6_117 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'R1-G6-117'::text, format('client app "%s" has no credential storage decision', c.name)
FROM plan_node c WHERE c.node_type_id = 'client_app' AND NOT xm_answered(c.id, 'client_app.credential_storage')
UNION ALL
SELECT c.plan_id, c.id, 'R1-G6-117', format('client app "%s" is reached by nothing (no runs_on, not a cli_tool deliverable or SDK)', c.name)
FROM plan_node c WHERE c.node_type_id = 'client_app' AND NOT has_in_link('runs_on', c.id)
  AND coalesce(sv_text(c.id, 'client_app.kind'), '') <> 'sdk_library' AND NOT xm_in_kind(c.id, ARRAY['cli_tool']);

-- R1-G6-121 (part) data sources are reached through authorized nodes
CREATE OR REPLACE VIEW v_r_r1_g6_121 (plan_id, node_id, rule_id, message) AS
SELECT d.plan_id, d.id, 'R1-G6-121'::text, format('data source "%s" is connected to by nothing', d.name)
FROM plan_node d WHERE d.node_type_id = 'data_source' AND NOT has_in_link('connects_to', d.id)
UNION ALL
SELECT x.plan_id, x.id, 'R1-G6-121', format('%s "%s" connects to data source "%s" but has no allowed roles and no owning feature', x.node_type_id, x.name, d.name)
FROM plan_link l JOIN plan_node x ON x.id = l.from_node JOIN plan_node d ON d.id = l.to_node
WHERE l.link_type_id = 'connects_to' AND NOT has_link('allowed_for', x.id)
  AND NOT (x.node_type_id = 'feature' AND has_link('allowed_for', x.id))
  AND NOT (x.node_type_id <> 'feature' AND xm_feat(x.id) IS NOT NULL AND has_link('allowed_for', xm_feat(x.id)))
  AND NOT (x.node_type_id = 'background_job' AND xm_feat(x.id) IS NOT NULL);

-- R1-G6-122 (part) data sources used by several roles have per-role rules
CREATE OR REPLACE VIEW v_r_r1_g6_122 (plan_id, node_id, rule_id, message) AS
SELECT d.plan_id, d.id, 'R1-G6-122'::text, format('data source "%s" is reached by %s roles but has no row/column rules', d.name, count(DISTINCT r.to_node))
FROM plan_node d JOIN plan_link l ON l.to_node = d.id AND l.link_type_id = 'connects_to' JOIN plan_link r ON r.from_node = l.from_node AND r.link_type_id = 'allowed_for'
WHERE d.node_type_id = 'data_source' AND NOT xm_answered(d.id, 'data_source.row_column_rules')
GROUP BY d.plan_id, d.id, d.name HAVING count(DISTINCT r.to_node) >= 2;

-- R1-G6-125 every runtime setting is used
CREATE OR REPLACE VIEW v_r_r1_g6_125 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'R1-G6-125'::text, format('setting "%s" configures or gates nothing', s.name)
FROM plan_node s WHERE s.node_type_id = 'config_setting' AND NOT has_in_link('configured_by', s.id) AND NOT has_in_link('gated_by', s.id);

-- ======================= access consistency (g6) =======================
-- R1-G6-101 every read path of a restricted record enforces its read rule
CREATE OR REPLACE VIEW v_r_r1_g6_101 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT x.plan_id, x.id, 'R1-G6-101'::text, format('%s "%s" %s restricted entity "%s" without an enforces link', x.node_type_id, x.name, l.link_type_id, e.name)
FROM plan_link l JOIN plan_node x ON x.id = l.from_node JOIN plan_node e ON e.id = xm_ent(l.to_node)
WHERE l.link_type_id IN ('reads', 'shows', 'exports') AND x.node_type_id IN ('action', 'background_job', 'ai_feature', 'screen')
  AND xm_restricted(e.id) AND NOT has_link('enforces', x.id, e.id);

-- R1-G6-102 if one path enforces a record's rule, every path does
CREATE OR REPLACE VIEW v_r_r1_g6_102 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT e.plan_id, x.id, 'R1-G6-102'::text, format('%s "%s" reads "%s" without the enforces link other paths have', x.node_type_id, x.name, e.name)
FROM plan_node e JOIN plan_link l ON (l.to_node = e.id OR l.to_node IN (SELECT xm_fields(e.id))) AND l.link_type_id IN ('reads', 'shows', 'exports', 'returns')
JOIN plan_node x ON x.id = l.from_node
WHERE e.node_type_id = 'data_entity' AND has_in_link('enforces', e.id) AND x.node_type_id <> 'feature' AND NOT has_link('enforces', x.id, e.id);

-- R1-G6-103 (part) notifications carrying restricted data go only to readers; AI reading restricted data enforces it
CREATE OR REPLACE VIEW v_r_r1_g6_103 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT n.plan_id, n.id, 'R1-G6-103'::text, format('notification "%s" carries data from restricted "%s" to role "%s" without an enforces link', n.name, e.name, r.name)
FROM plan_node n JOIN plan_link s ON s.to_node = n.id AND s.link_type_id = 'sends' JOIN plan_link rd ON rd.from_node = s.from_node AND rd.link_type_id = 'reads'
JOIN plan_node e ON e.id = xm_ent(rd.to_node) JOIN plan_link ad ON ad.from_node = n.id AND ad.link_type_id = 'addressed_to' JOIN plan_node r ON r.id = ad.to_node
WHERE n.node_type_id = 'notification' AND sv_text(n.id, 'notification.personal_data_in_content') IS NOT NULL AND xm_restricted(e.id)
  AND NOT has_link('enforces', n.id, e.id)
  AND NOT EXISTS (SELECT 1 FROM plan_link r2 WHERE r2.to_node = e.id AND r2.link_type_id = 'reads' AND has_link('enforces', r2.from_node, e.id) AND has_link('allowed_for', r2.from_node, r.id))
UNION ALL
SELECT DISTINCT x.plan_id, x.id, 'R1-G6-103', format('AI feature "%s" reads restricted "%s" without an enforces link', x.name, e.name)
FROM plan_node x JOIN plan_link rd ON rd.from_node = x.id AND rd.link_type_id = 'reads' JOIN plan_node e ON e.id = xm_ent(rd.to_node)
WHERE x.node_type_id = 'ai_feature' AND xm_restricted(e.id) AND NOT has_link('enforces', x.id, e.id);

-- R1-G6-104 derived copies are at least as restricted as their source
CREATE OR REPLACE VIEW v_r_r1_g6_104 (plan_id, node_id, rule_id, message) AS
SELECT d.plan_id, d.id, 'R1-G6-104'::text, format('entity "%s" is derived from "%s" but its %s differs (%s vs %s)', d.name, s.name, k.slot,
       coalesce(sv_text(d.id, k.slot), 'unset'), sv_text(s.id, k.slot))
FROM plan_link l JOIN plan_node d ON d.id = l.from_node AND d.node_type_id = 'data_entity' JOIN plan_node s ON s.id = l.to_node AND s.node_type_id = 'data_entity'
CROSS JOIN (VALUES ('data_entity.ownership_model'), ('data_entity.tenant_scope')) k(slot)
WHERE l.link_type_id = 'derived_from' AND sv_text(s.id, k.slot) IS NOT NULL
  AND coalesce(sv_text(s.id, 'data_entity.ownership_model'), '') NOT IN ('public_reference', 'system_owned')
  AND sv_text(d.id, k.slot) IS DISTINCT FROM sv_text(s.id, k.slot);

-- R1-G6-105 derived copies follow their source's deletion and retention
CREATE OR REPLACE VIEW v_r_r1_g6_105 (plan_id, node_id, rule_id, message) AS
SELECT d.plan_id, d.id, 'R1-G6-105'::text, format('entity "%s" is derived from "%s" (erased on account deletion) but its erasure is %s', d.name, s.name, coalesce(sv_text(d.id, 'data_entity.erasure_on_account_deletion'), 'unset'))
FROM plan_link l JOIN plan_node d ON d.id = l.from_node AND d.node_type_id = 'data_entity' JOIN plan_node s ON s.id = l.to_node AND s.node_type_id = 'data_entity'
WHERE l.link_type_id = 'derived_from' AND sv_text(s.id, 'data_entity.erasure_on_account_deletion') IN ('delete', 'anonymize')
  AND coalesce(sv_text(d.id, 'data_entity.erasure_on_account_deletion'), '') NOT IN ('delete', 'anonymize')
UNION ALL
SELECT d.plan_id, d.id, 'R1-G6-105', format('entity "%s" keeps data longer (%s) than its source "%s" (%s)', d.name, sv_text(d.id, 'data_entity.retention_period'), s.name, sv_text(s.id, 'data_entity.retention_period'))
FROM plan_link l JOIN plan_node d ON d.id = l.from_node AND d.node_type_id = 'data_entity' JOIN plan_node s ON s.id = l.to_node AND s.node_type_id = 'data_entity'
WHERE l.link_type_id = 'derived_from' AND xm_dur(sv_text(d.id, 'data_entity.retention_period')) > xm_dur(sv_text(s.id, 'data_entity.retention_period'))
UNION ALL
SELECT d.plan_id, d.id, 'R1-G6-105', format('"%s" erases "%s" but not its derived copy "%s" (and no cascading reference)', j.name, s.name, d.name)
FROM plan_link l JOIN plan_node d ON d.id = l.from_node AND d.node_type_id = 'data_entity' JOIN plan_node s ON s.id = l.to_node AND s.node_type_id = 'data_entity'
JOIN plan_link er ON er.to_node = s.id AND er.link_type_id = 'erases' JOIN plan_node j ON j.id = er.from_node
WHERE l.link_type_id = 'derived_from' AND NOT has_link('erases', j.id, d.id)
  AND NOT EXISTS (SELECT 1 FROM xm_fields(d.id) f JOIN plan_link rf ON rf.from_node = f AND rf.link_type_id = 'references' AND rf.to_node = s.id
                  WHERE sv_text(f, 'data_field.on_delete') IN ('cascade', 'soft_delete_cascade'));

-- R1-G6-106 derived fields keep the source field's personal-data class and read roles
CREATE OR REPLACE VIEW v_r_r1_g6_106 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'R1-G6-106'::text, format('field "%s" is derived from personal field "%s" but is not marked personal', f.name, g.name)
FROM plan_link l JOIN plan_node f ON f.id = l.from_node AND f.node_type_id = 'data_field' JOIN plan_node g ON g.id = l.to_node AND g.node_type_id = 'data_field'
WHERE l.link_type_id = 'derived_from' AND xm_personal_field(g.id) AND NOT xm_personal_field(f.id)
UNION ALL
SELECT f.plan_id, f.id, 'R1-G6-106', format('field "%s" may be read by role "%s", which may not read its source "%s"', f.name, r.name, g.name)
FROM plan_link l JOIN plan_node f ON f.id = l.from_node AND f.node_type_id = 'data_field' JOIN plan_node g ON g.id = l.to_node AND g.node_type_id = 'data_field'
CROSS JOIN LATERAL xm_refs(f.plan_id, sv(f.id, 'data_field.read_roles')) rr(id) JOIN plan_node r ON r.id = rr.id
WHERE l.link_type_id = 'derived_from' AND sv(g.id, 'data_field.read_roles') IS NOT NULL
  AND r.id NOT IN (SELECT xm_refs(g.plan_id, sv(g.id, 'data_field.read_roles')));

-- R1-G6-107 returned fields are readable by every role allowed to call the action
CREATE OR REPLACE VIEW v_r_r1_g6_107 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R1-G6-107'::text, format('action "%s" returns "%s" to role "%s", which is not in its read_roles', a.name, f.name, r.name)
FROM plan_link rt JOIN plan_node a ON a.id = rt.from_node JOIN plan_node f ON f.id = rt.to_node
JOIN plan_link al ON al.from_node = a.id AND al.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = al.to_node
WHERE rt.link_type_id = 'returns' AND sv(f.id, 'data_field.read_roles') IS NOT NULL
  AND r.id NOT IN (SELECT xm_refs(f.plan_id, sv(f.id, 'data_field.read_roles')))
UNION ALL
SELECT a.plan_id, a.id, 'R1-G6-107', format('action "%s" returns "%s", which is never_returned', a.name, f.name)
FROM plan_link rt JOIN plan_node a ON a.id = rt.from_node JOIN plan_node f ON f.id = rt.to_node
WHERE rt.link_type_id = 'returns' AND sv_text(f.id, 'data_field.output_exposure') = 'never_returned'
UNION ALL
SELECT a.plan_id, a.id, 'R1-G6-107', format('action "%s" returns owner-only "%s" but has no object_authz_rule', a.name, f.name)
FROM plan_link rt JOIN plan_node a ON a.id = rt.from_node JOIN plan_node f ON f.id = rt.to_node
WHERE rt.link_type_id = 'returns' AND sv_text(f.id, 'data_field.output_exposure') = 'owner_only' AND NOT xm_answered(a.id, 'action.object_authz_rule')
UNION ALL
SELECT a.plan_id, a.id, 'R1-G6-107', format('action "%s" returns admins-only "%s" to non-privileged role "%s"', a.name, f.name, r.name)
FROM plan_link rt JOIN plan_node a ON a.id = rt.from_node JOIN plan_node f ON f.id = rt.to_node
JOIN plan_link al ON al.from_node = a.id AND al.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = al.to_node
WHERE rt.link_type_id = 'returns' AND sv_text(f.id, 'data_field.output_exposure') = 'admins_only' AND NOT xm_privileged(r.id);

-- R1-G6-108 read actions on records with restricted fields say what they return
CREATE OR REPLACE VIEW v_r_r1_g6_108 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT ON (a.id) a.plan_id, a.id, 'R1-G6-108'::text, format('%s action "%s" reads "%s", which has restricted fields, but has no returns links', sv_text(a.id, 'action.operation'), a.name, e.name)
FROM plan_node a JOIN plan_link r ON r.from_node = a.id AND r.link_type_id = 'reads' JOIN plan_node e ON e.id = xm_ent(r.to_node)
WHERE a.node_type_id = 'action' AND sv_text(a.id, 'action.operation') IN ('read_one', 'list', 'search', 'export', 'download')
  AND EXISTS (SELECT 1 FROM xm_fields(e.id) f WHERE sv(f, 'data_field.read_roles') IS NOT NULL
              OR coalesce(sv_text(f, 'data_field.output_exposure'), 'all_readers') <> 'all_readers')
  AND NOT has_link('returns', a.id)
ORDER BY a.id, e.id;

-- R1-G6-109 every path to the same capability shares the same gate
CREATE OR REPLACE VIEW v_r_r1_g6_109 (plan_id, node_id, rule_id, message) AS
WITH gates AS (
  SELECT x.plan_id, x.id, x.name,
         coalesce((SELECT array_agg(DISTINCT g ORDER BY g) FROM (
            SELECT to_node g FROM plan_link WHERE from_node = x.id AND link_type_id = 'gated_by'
            UNION SELECT l.to_node FROM xm_anc(x.id) a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id = 'gated_by' WHERE a.node_type_id = 'feature') q), '{}') gs
  FROM plan_node x WHERE x.node_type_id IN ('action', 'screen', 'ai_feature', 'background_job')),
grp AS (
  SELECT g.*, 'feature ' || xm_feat(g.id)::text k FROM gates g WHERE xm_feat(g.id) IS NOT NULL
  UNION ALL SELECT g.*, 'invokes ' || l.to_node FROM gates g JOIN plan_link l ON l.from_node = g.id AND l.link_type_id = 'invokes'
  UNION ALL SELECT g.*, 'writes ' || l.to_node || ' ' || coalesce(sv_text(g.id, 'action.operation'), '') FROM gates g JOIN plan_link l ON l.from_node = g.id AND l.link_type_id = 'writes'
  UNION ALL SELECT g.*, 'uses ' || l.to_node FROM gates g JOIN plan_link l ON l.from_node = g.id AND l.link_type_id = 'uses'
  UNION ALL SELECT g.*, 'tool ' || l.to_node FROM gates g JOIN plan_link l ON l.to_node = g.id AND l.link_type_id = 'exposes_tool'
  UNION ALL SELECT g.*, 'tool ' || g.id FROM gates g WHERE has_in_link('exposes_tool', g.id))
SELECT DISTINCT a.plan_id, a.id, 'R1-G6-109'::text, format('"%s" reaches the same capability as "%s" (%s) but is not behind the same gates', a.name, b.name, split_part(a.k, ' ', 1))
FROM grp a JOIN grp b ON b.k = a.k AND b.plan_id = a.plan_id AND b.id <> a.id
WHERE NOT (b.gs <@ a.gs) AND cardinality(b.gs) > 0;

-- R1-G6-110 every gate has a check with the gate off
CREATE OR REPLACE VIEW v_r_r1_g6_110 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'R1-G6-110'::text, format('"%s" is gated by "%s" but no check covers the gate being off', x.name, g.name)
FROM plan_link l JOIN plan_node x ON x.id = l.from_node JOIN plan_node g ON g.id = l.to_node
WHERE l.link_type_id = 'gated_by'
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = x.id AND v.link_type_id = 'verifies'
                  AND (xm_has(sv(v.from_node, 'check.security_scope'), 'capability_gate')
                       OR xm_mentions(sv(v.from_node, 'check.setting_matrix')::text, g.name)));

-- R1-G6-111 (approx.) sign-in paths are gated by MFA; account-creating paths share their gates
CREATE OR REPLACE VIEW v_r_r1_g6_111 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R1-G6-111'::text, format('sign-in action "%s" is not gated_by the mfa feature', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND xm_kind_exists(a.plan_id, ARRAY['mfa'])
  AND xm_in_kind(a.id, ARRAY['sign_in_password','sign_in_magic_link','sign_in_oauth','sign_in_passkey','sign_in_enterprise_sso','account_linking','sign_in_ldap','sign_in_trusted_header'])
  AND NOT xm_in_kind(a.id, ARRAY['mfa', 'mfa_recovery'])
  AND NOT EXISTS (SELECT 1 FROM plan_link g WHERE g.from_node = a.id AND g.link_type_id = 'gated_by' AND xm_fkind(g.to_node) = 'mfa')
UNION ALL
SELECT DISTINCT a.plan_id, a.id, 'R1-G6-111', format('account-creating action "%s" has different gates than "%s"', a.name, b.name)
FROM plan_node a JOIN plan_link wa ON wa.from_node = a.id AND wa.link_type_id = 'writes'
JOIN plan_link wb ON wb.to_node = wa.to_node AND wb.link_type_id = 'writes' AND wb.from_node <> a.id JOIN plan_node b ON b.id = wb.from_node
WHERE a.node_type_id = 'action' AND b.node_type_id = 'action' AND sv_text(a.id, 'action.operation') = 'create' AND sv_text(b.id, 'action.operation') = 'create'
  AND EXISTS (SELECT 1 FROM plan_link w0 WHERE w0.to_node = wa.to_node AND w0.link_type_id = 'writes' AND xm_in_kind(w0.from_node, ARRAY['sign_up']))
  AND (SELECT coalesce(array_agg(to_node ORDER BY to_node), '{}') FROM plan_link WHERE from_node = a.id AND link_type_id = 'gated_by')
      IS DISTINCT FROM (SELECT coalesce(array_agg(to_node ORDER BY to_node), '{}') FROM plan_link WHERE from_node = b.id AND link_type_id = 'gated_by');

-- R1-G6-119 compensating steps are sound
CREATE OR REPLACE VIEW v_r_r1_g6_119 (plan_id, node_id, rule_id, message) AS
SELECT u.plan_id, u.id, 'R1-G6-119'::text, format('"%s" compensates "%s" but writes nothing it writes and uses none of its integrations', u.name, f.name)
FROM plan_link c JOIN plan_node u ON u.id = c.from_node JOIN plan_node f ON f.id = c.to_node
WHERE c.link_type_id = 'compensates'
  AND NOT EXISTS (SELECT 1 FROM plan_link w1 JOIN plan_link w2 ON w2.to_node = w1.to_node AND w2.from_node = f.id AND w2.link_type_id = w1.link_type_id
                  WHERE w1.from_node = u.id AND w1.link_type_id IN ('writes', 'uses', 'erases'))
UNION ALL
SELECT u.plan_id, u.id, 'R1-G6-119', format('compensating step "%s" is not idempotent', u.name)
FROM plan_link c JOIN plan_node u ON u.id = c.from_node
WHERE c.link_type_id = 'compensates'
  AND CASE u.node_type_id WHEN 'background_job' THEN NOT xm_answered(u.id, 'background_job.idempotency')
           ELSE coalesce(xm_efft(u.id, 'action.idempotency'), 'not_idempotent_documented') = 'not_idempotent_documented' END
UNION ALL
SELECT u.plan_id, u.id, 'R1-G6-119', format('compensating step "%s" may be run by role "%s", which may not run "%s"', u.name, r.name, f.name)
FROM plan_link c JOIN plan_node u ON u.id = c.from_node JOIN plan_node f ON f.id = c.to_node
JOIN plan_link al ON al.from_node = u.id AND al.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = al.to_node
WHERE c.link_type_id = 'compensates' AND NOT has_link('allowed_for', f.id, r.id)
  AND coalesce(sv_text(r.id, 'user_role.kind'), '') NOT IN ('service_account', 'system_bot')
UNION ALL
SELECT * FROM (
  WITH RECURSIVE w(start_id, cur) AS (
    SELECT from_node, to_node FROM plan_link WHERE link_type_id = 'compensates'
    UNION SELECT w.start_id, l.to_node FROM w JOIN plan_link l ON l.from_node = w.cur AND l.link_type_id = 'compensates')
  SELECT DISTINCT n.plan_id, n.id, 'R1-G6-119'::text, format('compensation links from "%s" form a cycle', n.name)
  FROM w JOIN plan_node n ON n.id = w.start_id WHERE w.cur = w.start_id) cyc;

-- R1-G6-120 every compensation has a failure-injection check
CREATE OR REPLACE VIEW v_r_r1_g6_120 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'R1-G6-120'::text, format('compensation "%s" -> "%s" has no integration/e2e check that names compensation', u.name, f.name)
FROM plan_link c JOIN plan_node u ON u.id = c.from_node JOIN plan_node f ON f.id = c.to_node
WHERE c.link_type_id = 'compensates'
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node IN (u.id, f.id) AND v.link_type_id = 'verifies'
                  AND xm_check_kind(v.from_node) IN ('integration', 'e2e', 'failure_injection')
                  AND (coalesce(xm_efft(v.from_node, 'check.negative_cases'), '') ~* 'compensat' OR coalesce(sv_text(v.from_node, 'check.statement'), '') ~* 'compensat'));

-- R1-G6-118 (part) a writing step that calls or triggers another writing step has a compensating step
CREATE OR REPLACE VIEW v_r_r1_g6_118 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT x.plan_id, x.id, 'R1-G6-118'::text, format('"%s" writes and then calls/triggers writing step "%s" but nothing compensates it', x.name, y.name)
FROM plan_node x JOIN plan_link l ON l.from_node = x.id AND l.link_type_id IN ('calls', 'triggers') JOIN plan_node y ON y.id = l.to_node
WHERE x.node_type_id IN ('action', 'background_job') AND y.node_type_id IN ('action', 'background_job')
  AND has_link('writes', x.id) AND has_link('writes', y.id) AND NOT has_in_link('compensates', x.id);

-- R1-G6-123 (part) partitioned records are filtered on every read path
CREATE OR REPLACE VIEW v_r_r1_g6_123 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'R1-G6-123'::text, format('action "%s" reads partitioned entity "%s" (scoped by "%s") without an enforces link', a.name, e.name, p.name)
FROM plan_link sb JOIN plan_node e ON e.id = sb.from_node JOIN plan_node p ON p.id = sb.to_node
JOIN plan_link r ON (r.to_node = e.id OR r.to_node IN (SELECT xm_fields(e.id))) AND r.link_type_id IN ('reads', 'returns')
JOIN plan_node a ON a.id = r.from_node AND a.node_type_id = 'action'
WHERE sb.link_type_id = 'scoped_by' AND NOT has_link('enforces', a.id, e.id);

-- R1-G6-124 settings that change access have checks under each value
CREATE OR REPLACE VIEW v_r_r1_g6_124 (plan_id, node_id, rule_id, message) AS
SELECT x.plan_id, x.id, 'R1-G6-124'::text, format('"%s" depends on access setting "%s" but no check runs it under both values', x.name, s.name)
FROM plan_link l JOIN plan_node x ON x.id = l.from_node JOIN plan_node s ON s.id = l.to_node AND s.node_type_id = 'config_setting'
WHERE l.link_type_id IN ('configured_by', 'gated_by') AND x.node_type_id IN ('screen', 'action', 'feature')
  AND (xm_has(sv(s.id, 'config_setting.security_impact'), 'loosens_access') OR xm_has(sv(s.id, 'config_setting.security_impact'), 'tightens_access')
       OR xm_has(sv(s.id, 'config_setting.security_impact'), 'changes_data_exposure'))
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = x.id AND v.link_type_id = 'verifies'
                  AND xm_mentions(sv(v.from_node, 'check.setting_matrix')::text, s.name));

-- R1-G6-126 every path that changes a credential ends other sessions
CREATE OR REPLACE VIEW v_r_r1_g6_126 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT x.plan_id, x.id, 'R1-G6-126'::text, format('"%s" changes credential field "%s" but does not write the session entity or call a revoke action', x.name, f.name)
FROM plan_link w JOIN plan_node x ON x.id = w.from_node AND x.node_type_id IN ('action', 'background_job') JOIN plan_node f ON f.id = w.to_node AND f.node_type_id = 'data_field'
WHERE w.link_type_id = 'writes' AND (sv_text(f.id, 'data_field.personal_data') = 'authenticating' OR sv_text(f.id, 'data_field.type') IN ('password_hash', 'secret_token'))
  AND NOT xm_in_kind(x.id, ARRAY['sign_in_password', 'sign_in_magic_link', 'sign_in_oauth', 'sign_in_passkey', 'sign_in_enterprise_sso', 'sign_up'])
  AND NOT EXISTS (SELECT 1 FROM plan_link w2 JOIN plan_node e ON e.id = xm_ent(w2.to_node) WHERE w2.from_node = x.id AND w2.link_type_id IN ('writes', 'erases') AND e.name ~* 'session|token')
  AND NOT EXISTS (SELECT 1 FROM plan_link c JOIN plan_link w3 ON w3.from_node = c.to_node AND w3.link_type_id IN ('writes', 'erases') JOIN plan_node e ON e.id = xm_ent(w3.to_node)
                  WHERE c.from_node = x.id AND c.link_type_id = 'calls' AND e.name ~* 'session|token');

-- R1-G6-127 (part) every path that creates the same record shares the same gates
CREATE OR REPLACE VIEW v_r_r1_g6_127 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'R1-G6-127'::text, format('"%s" and "%s" both create "%s" but have different gates', a.name, b.name, e.name)
FROM plan_link wa JOIN plan_node a ON a.id = wa.from_node JOIN plan_link wb ON wb.to_node = wa.to_node AND wb.link_type_id = 'writes' AND wb.from_node <> wa.from_node
JOIN plan_node b ON b.id = wb.from_node JOIN plan_node e ON e.id = wa.to_node AND e.node_type_id = 'data_entity'
WHERE wa.link_type_id = 'writes' AND sv_text(a.id, 'action.operation') IN ('create', 'import') AND sv_text(b.id, 'action.operation') IN ('create', 'import')
  AND (SELECT coalesce(array_agg(to_node ORDER BY to_node), '{}') FROM plan_link WHERE from_node = a.id AND link_type_id = 'gated_by')
      IS DISTINCT FROM (SELECT coalesce(array_agg(to_node ORDER BY to_node), '{}') FROM plan_link WHERE from_node = b.id AND link_type_id = 'gated_by');

-- R1-G2-XL-004 (part) visibility-controlled records do not serve files from a public CDN and purge public caches
CREATE OR REPLACE VIEW v_r_r1_g2_xl_004 (plan_id, node_id, rule_id, message) AS
WITH v AS (SELECT DISTINCT xm_ent(f.id) e, f.id vf FROM plan_node f WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.controls_visibility') = 'true'),
deps AS (
  SELECT v.e root, v.vf, v.e d FROM v
  UNION SELECT v.e, v.vf, x.id FROM v JOIN plan_node x ON x.node_type_id = 'data_entity'
    AND (v.e IN (SELECT xm_refs(x.plan_id, sv(x.id, 'data_entity.access_inherited_from'))) OR has_link('derived_from', x.id, v.e)))
SELECT DISTINCT g.plan_id, g.id, 'R1-G2-XL-004'::text, format('file field "%s" is served from a public CDN but "%s" has visibility controls', g.name, r.name)
FROM deps JOIN plan_node r ON r.id = deps.root JOIN plan_node g ON g.id IN (SELECT xm_fields(deps.d))
WHERE sv_text(g.id, 'data_field.type') IN ('file', 'image') AND sv_text(g.id, 'data_field.file_serving') = 'public_cdn_url'
UNION ALL
SELECT DISTINCT d.plan_id, d.id, 'R1-G2-XL-004', format('"%s" is cached on a public CDN but no writer of the visibility field triggers a purge job', d.name)
FROM deps JOIN plan_node d ON d.id = deps.d
WHERE sv_text(d.id, 'data_entity.caching') = 'cdn_public_cache'
  AND NOT EXISTS (SELECT 1 FROM plan_link w JOIN plan_link t ON t.from_node = w.from_node AND t.link_type_id = 'triggers'
                  JOIN plan_link jw ON jw.from_node = t.to_node AND jw.link_type_id IN ('writes', 'erases') AND jw.to_node = d.id
                  WHERE w.link_type_id = 'writes' AND (w.to_node = deps.vf OR w.to_node = deps.root));

-- R1-G2-XL-005 attachments and children follow their parent's permissions
CREATE OR REPLACE VIEW v_r_r1_g2_xl_005 (plan_id, node_id, rule_id, message) AS
WITH ih AS (SELECT * FROM xm_inherit_pairs())
SELECT DISTINCT ih.plan_id, x.id, 'R1-G2-XL-005'::text, format('%s "%s" %s "%s" but does not enforce its parent "%s"', x.node_type_id, x.name, l.link_type_id, ih.an, ih.pn)
FROM ih JOIN plan_link l ON (l.to_node = ih.a OR l.to_node IN (SELECT xm_fields(ih.a))) AND l.link_type_id IN ('reads', 'shows', 'exports', 'returns')
JOIN plan_node x ON x.id = l.from_node WHERE NOT has_link('enforces', x.id, ih.p)
UNION ALL
SELECT DISTINCT ih.plan_id, g.id, 'R1-G2-XL-005', format('file field "%s" of "%s" must use signed or proxied serving (parent "%s" is not public)', g.name, ih.an, ih.pn)
FROM ih JOIN plan_node g ON g.id IN (SELECT xm_fields(ih.a))
WHERE sv_text(g.id, 'data_field.type') IN ('file', 'image') AND coalesce(sv_text(ih.p, 'data_entity.ownership_model'), '') <> 'public_reference'
  AND coalesce(xm_efft(g.id, 'data_field.file_serving'), '') NOT IN ('signed_url_short_ttl', 'proxied_with_authz_check')
UNION ALL
SELECT DISTINCT ih.plan_id, ih.a, 'R1-G2-XL-005', format('"%s" inherits access from "%s" but is not erased with it (no cascading reference, erasers differ)', ih.an, ih.pn)
FROM ih WHERE NOT EXISTS (SELECT 1 FROM xm_fields(ih.a) f JOIN plan_link rf ON rf.from_node = f AND rf.link_type_id = 'references' AND rf.to_node = ih.p
                          WHERE xm_efft(f, 'data_field.on_delete') IN ('cascade', 'soft_delete_cascade'))
  AND (NOT has_in_link('erases', ih.p)
       OR EXISTS (SELECT 1 FROM plan_link er WHERE er.to_node = ih.p AND er.link_type_id = 'erases' AND NOT has_link('erases', er.from_node, ih.a)));

-- R1-G2-XL-011 device-only records are not touched on the server
CREATE OR REPLACE VIEW v_r_r1_g2_xl_011 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT e.plan_id, e.id, 'R1-G2-XL-011'::text, format('device-only entity "%s" is %s by server-side "%s"', e.name, l.link_type_id, x.name)
FROM plan_node e JOIN plan_link l ON (l.to_node = e.id OR l.to_node IN (SELECT xm_fields(e.id))) AND l.link_type_id IN ('reads', 'writes', 'exports', 'erases')
JOIN plan_node x ON x.id = l.from_node
WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.storage_location') = 'client_device_only'
  AND NOT (x.node_type_id = 'action' AND coalesce(sv_text(x.id, 'action.execution_side') = 'client_local', false))
  AND NOT (x.node_type_id = 'background_job' AND EXISTS (SELECT 1 FROM plan_link r JOIN plan_node c ON c.id = r.to_node AND c.node_type_id = 'client_app' WHERE r.from_node = x.id AND r.link_type_id = 'runs_on'))
UNION ALL
SELECT e.plan_id, f, 'R1-G2-XL-011', format('device-only entity "%s" has a field shared with integrations', e.name)
FROM plan_node e CROSS JOIN LATERAL xm_fields(e.id) f
WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.storage_location') = 'client_device_only'
  AND EXISTS (SELECT 1 FROM xm_list(sv(f, 'data_field.shared_with_integrations')));

-- XL-R1-G1-010 blocks and visibility are enforced on every read path of user content
CREATE OR REPLACE VIEW v_r_xl_r1_g1_010 (plan_id, node_id, rule_id, message) AS
WITH ugc AS (
  SELECT DISTINCT e.plan_id, e.id, e.name FROM plan_link w JOIN plan_node e ON e.id = xm_ent(w.to_node)
  WHERE w.link_type_id = 'writes'
    AND xm_in_kind(w.from_node, ARRAY['user_generated_content', 'comments', 'messaging_chat', 'content_publishing', 'anonymous_posting', 'reactions', 'polls_voting'])
    AND (xm_kind_exists(e.plan_id, ARRAY['blocking_users'])
         OR EXISTS (SELECT 1 FROM plan_node f WHERE f.plan_id = e.plan_id AND f.node_type_id = 'feature' AND sv(f.id, 'feature.ugc_visibility_levels') IS NOT NULL)))
SELECT DISTINCT u.plan_id, x.id, 'XL-R1-G1-010'::text, format('%s "%s" reads user content "%s" without an enforces link (blocks/visibility)', x.node_type_id, x.name, u.name)
FROM ugc u JOIN plan_link l ON (l.to_node = u.id OR l.to_node IN (SELECT xm_fields(u.id))) AND l.link_type_id IN ('reads', 'shows', 'exports')
JOIN plan_node x ON x.id = l.from_node AND x.node_type_id IN ('action', 'screen', 'notification', 'background_job')
WHERE NOT has_link('enforces', x.id, u.id);

-- XL-R1-G1-011 every MCP tool maps to a planned action with roles
CREATE OR REPLACE VIEW v_r_xl_r1_g1_011 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-R1-G1-011'::text, format('MCP tool "%s" of "%s" matches no action (by name) with allowed roles', t.t, f.name)
FROM plan_node f CROSS JOIN LATERAL xm_items(sv(f.id, 'feature.mcp_tools_exposed')) t0(x)
CROSS JOIN LATERAL (SELECT coalesce((regexp_match(t0.x, '"(?:name|tool)"\s*:\s*"([^"]+)"'))[1], btrim(split_part(t0.x, ':', 1))) t) t
WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) = 'mcp_server'
  AND NOT EXISTS (SELECT 1 FROM plan_node a WHERE a.plan_id = f.plan_id AND a.node_type_id = 'action' AND has_link('allowed_for', a.id)
                  AND (lower(a.name) = lower(t.t) OR xm_mentions(a.name, t.t) OR lower(coalesce(sv_text(a.id, 'action.name'), '')) = lower(t.t)));

-- XL-R1-G1-012 share-link reachable actions enforce link options
CREATE OR REPLACE VIEW v_r_xl_r1_g1_012 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'XL-R1-G1-012'::text, format('action "%s" is reachable by share link but enforces nothing', a.name)
FROM plan_node a JOIN plan_link g ON g.from_node = a.id AND g.link_type_id = 'gated_by'
JOIN plan_link al ON al.from_node = a.id AND al.link_type_id = 'allowed_for'
WHERE a.node_type_id = 'action' AND xm_fkind(g.to_node) = 'public_share_links' AND xm_unauth_role(al.to_node) AND NOT has_link('enforces', a.id);

-- XL-R1-G4-002 kill switches are real gates
CREATE OR REPLACE VIEW v_r_xl_r1_g4_002 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-R1-G4-002'::text, format('kill switch for "%s" has no gated_by link to a setting or flag', f.name)
FROM plan_node ad CROSS JOIN LATERAL xm_refs(ad.plan_id, sv(ad.id, 'area_admin.kill_switches')) r(id) JOIN plan_node f ON f.id = r.id
WHERE ad.node_type_id = 'area_admin'
  AND NOT EXISTS (SELECT 1 FROM plan_link g JOIN plan_node t ON t.id = g.to_node WHERE g.from_node = f.id AND g.link_type_id = 'gated_by' AND t.node_type_id IN ('config_setting', 'feature'));

-- XL-R1-G5-001 (approx.) prior-price display has a price history written with every price change
CREATE OR REPLACE VIEW v_r_xl_r1_g5_001 (plan_id, node_id, rule_id, message) AS
SELECT b.plan_id, b.id, 'XL-R1-G5-001'::text, 'prior_price_display is set but no price-history entity exists'
FROM plan_node b WHERE b.node_type_id = 'area_billing' AND sv(b.id, 'area_billing.prior_price_display') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM plan_node e WHERE e.plan_id = b.plan_id AND e.node_type_id = 'data_entity' AND e.name ~* 'price.*(history|log)|history.*price')
UNION ALL
SELECT DISTINCT a.plan_id, a.id, 'XL-R1-G5-001', format('action "%s" writes price field "%s" but not the price history', a.name, f.name)
FROM plan_node b JOIN plan_node a ON a.plan_id = b.plan_id AND a.node_type_id = 'action'
JOIN plan_link w ON w.from_node = a.id AND w.link_type_id = 'writes' JOIN plan_node f ON f.id = w.to_node AND f.node_type_id = 'data_field'
WHERE b.node_type_id = 'area_billing' AND sv(b.id, 'area_billing.prior_price_display') IS NOT NULL
  AND (f.name ~* 'price|amount' OR sv_text(f.id, 'data_field.type') = 'money')
  AND NOT EXISTS (SELECT 1 FROM plan_link w2 JOIN plan_node e ON e.id = xm_ent(w2.to_node) WHERE w2.from_node = a.id AND w2.link_type_id = 'writes' AND e.name ~* 'price.*(history|log)|history.*price');

-- XL-R1-G5-002 (approx.) counter reversals touch the same counter
CREATE OR REPLACE VIEW v_r_xl_r1_g5_002 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT e.plan_id, e.id, 'XL-R1-G5-002'::text, format('budget/balance "%s" is consumed in feature "%s" but no cancel/refund/return action writes it', e.name, f.name)
FROM plan_node f JOIN plan_node a ON a.id IN (SELECT xm_desc(f.id)) AND a.node_type_id = 'action'
JOIN plan_link w ON w.from_node = a.id AND w.link_type_id = 'writes' JOIN plan_node e ON e.id = xm_ent(w.to_node)
WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) IN ('promotions', 'stored_value', 'usage_credits')
  AND a.name !~* 'cancel|refund|return|release|revert|reverse|void'
  AND NOT EXISTS (SELECT 1 FROM plan_link w2 JOIN plan_node b ON b.id = w2.from_node AND b.node_type_id IN ('action', 'background_job')
                  WHERE w2.link_type_id = 'writes' AND xm_ent(w2.to_node) = e.id AND b.name ~* 'cancel|refund|return|release|revert|reverse|void');

-- ======================= screens =======================
-- XL-041 at least one entry screen; entry screens are open to someone who can arrive
CREATE OR REPLACE VIEW v_r_xl_041 (plan_id, node_id, rule_id, message) AS
SELECT p.id, NULL::bigint, 'XL-041'::text, 'plan has screens but no entry screen'
FROM plan p WHERE EXISTS (SELECT 1 FROM plan_node s WHERE s.plan_id = p.id AND s.node_type_id = 'screen')
  AND NOT EXISTS (SELECT 1 FROM plan_node s WHERE s.plan_id = p.id AND s.node_type_id = 'screen' AND xm_entry(s.id))
UNION ALL
SELECT s.plan_id, s.id, 'XL-041', format('entry screen "%s" is not public, not post-sign-in and allows no unauthenticated role', s.name)
FROM plan_node s WHERE s.node_type_id = 'screen' AND xm_entry(s.id) AND NOT xm_screen_public(s.id)
  AND coalesce(sv_text(s.id, 'screen.entry_kind'), '') NOT IN ('post_sign_in', 'notification_target', 'deep_link_target')
  AND NOT EXISTS (SELECT 1 FROM xm_roles(s.id) r WHERE xm_unauth_role(r));

-- XL-045 navigation does not lead into forbidden screens
CREATE OR REPLACE VIEW v_r_xl_045 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-045'::text, format('link "%s" -> "%s": no role allowed on the source may open the target', a.name, b.name)
FROM plan_link l JOIN plan_node a ON a.id = l.from_node JOIN plan_node b ON b.id = l.to_node
WHERE l.link_type_id = 'navigates_to' AND NOT xm_screen_public(a.id) AND NOT xm_screen_public(b.id) AND coalesce(sv_text(a.id, 'screen.kind'), '') <> 'auth'
  AND NOT EXISTS (SELECT 1 FROM xm_roles(a.id) x WHERE x IN (SELECT xm_roles(b.id)))
UNION ALL
SELECT a.plan_id, a.id, 'XL-045', format('warning: link "%s" -> "%s" is shown to role "%s", which cannot open the target, and the source has no role-gated controls', a.name, b.name, r.name)
FROM plan_link l JOIN plan_node a ON a.id = l.from_node JOIN plan_node b ON b.id = l.to_node
JOIN plan_link ar ON ar.from_node = a.id AND ar.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = ar.to_node
WHERE l.link_type_id = 'navigates_to' AND NOT xm_screen_public(b.id) AND coalesce(sv_text(a.id, 'screen.kind'), '') <> 'auth'
  AND NOT has_link('allowed_for', b.id, r.id)
  AND EXISTS (SELECT 1 FROM xm_roles(a.id) x WHERE x IN (SELECT xm_roles(b.id)))
  AND NOT (sv(a.id, 'screen.role_gated_controls') IS NOT NULL AND sv(a.id, 'screen.role_gated_controls') <> '[]'::jsonb);

-- XL-049 every shown entity has a data source (a called action reads it, or it is seeded reference data)
CREATE OR REPLACE VIEW v_r_xl_049 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT s.plan_id, s.id, 'XL-049'::text, format('screen "%s" shows "%s" but none of its actions reads it', s.name, t.name)
FROM plan_link sh JOIN plan_node s ON s.id = sh.from_node JOIN plan_node t ON t.id = sh.to_node
WHERE sh.link_type_id = 'shows'
  AND NOT EXISTS (SELECT 1 FROM plan_link c JOIN plan_link r ON r.from_node = c.to_node AND r.link_type_id IN ('reads', 'returns')
                  WHERE c.from_node = s.id AND c.link_type_id = 'calls'
                    AND (r.to_node = t.id OR r.to_node = xm_ent(t.id) OR xm_ent(r.to_node) = t.id))
  AND NOT (coalesce(sv_text(xm_ent(t.id), 'data_entity.ownership_model') = 'public_reference', false) AND coalesce(xm_answered(xm_ent(t.id), 'data_entity.seed_data'), false));

-- XL-050 screens only show fields their roles may read
CREATE OR REPLACE VIEW v_r_xl_050 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-050'::text, format('screen "%s" shows field "%s" to role "%s", which is not in its read_roles', s.name, f.name, r.name)
FROM plan_link sh JOIN plan_node s ON s.id = sh.from_node JOIN plan_node f ON f.id = sh.to_node AND f.node_type_id = 'data_field'
JOIN plan_link al ON al.from_node = s.id AND al.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = al.to_node
WHERE sh.link_type_id = 'shows' AND sv(f.id, 'data_field.read_roles') IS NOT NULL
  AND r.id NOT IN (SELECT xm_refs(f.plan_id, sv(f.id, 'data_field.read_roles')));

-- XL-051 personal data shown to non-owners needs a reason
CREATE OR REPLACE VIEW v_r_xl_051 (plan_id, node_id, rule_id, message) AS
WITH RECURSIVE own(e, cur, depth) AS (
  SELECT e.id, l.to_node, 1 FROM plan_node e JOIN plan_link l ON l.from_node = e.id AND l.link_type_id = 'owned_by' WHERE e.node_type_id = 'data_entity'
  UNION SELECT own.e, l.to_node, own.depth + 1 FROM own JOIN plan_link l ON l.from_node = own.cur AND l.link_type_id = 'owned_by' WHERE own.depth < 50),
owners AS (SELECT own.e, own.cur role_id FROM own JOIN plan_node r ON r.id = own.cur AND r.node_type_id = 'user_role')
SELECT DISTINCT s.plan_id, s.id, 'XL-051'::text, format('screen "%s" shows personal data of "%s" to non-owner role "%s" without personal_data_access_reason', s.name, e.name, r.name)
FROM plan_link sh JOIN plan_node s ON s.id = sh.from_node JOIN plan_node e ON e.id = xm_ent(sh.to_node)
JOIN plan_link al ON al.from_node = s.id AND al.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = al.to_node
WHERE sh.link_type_id = 'shows' AND EXISTS (SELECT 1 FROM owners o WHERE o.e = e.id)
  AND ((sh.to_node = e.id AND EXISTS (SELECT 1 FROM xm_fields(e.id) f WHERE xm_personal_field(f))) OR (sh.to_node <> e.id AND xm_personal_field(sh.to_node)))
  AND NOT EXISTS (SELECT 1 FROM owners o WHERE o.e = e.id AND o.role_id = r.id)
  AND NOT xm_answered(s.id, 'screen.personal_data_access_reason');

-- XL-052 screens calling write actions have an error state
CREATE OR REPLACE VIEW v_r_xl_052 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT s.plan_id, s.id, 'XL-052'::text, format('screen "%s" calls a writing action but has no error state', s.name)
FROM plan_link c JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen'
WHERE c.link_type_id = 'calls' AND has_link('writes', c.to_node) AND NOT xm_answered(s.id, 'screen.error_state');

-- XL-053 pages can be found more than one way (web, more than 5 non-process screens)
CREATE OR REPLACE VIEW v_r_xl_053 (plan_id, node_id, rule_id, message) AS
WITH s AS (
  SELECT n.plan_id, n.id, n.name,
         (SELECT count(*) FROM plan_link l WHERE l.to_node = n.id AND l.link_type_id IN ('navigates_to', 'links_to', 'entry_point'))
         + CASE WHEN xm_entry(n.id) THEN 1 ELSE 0 END
         + CASE WHEN xm_kind_exists(n.plan_id, ARRAY['search']) OR xm_efft(xm_single(n.plan_id, 'area_web_presence'), 'area_web_presence.sitemap') = 'true' THEN 1 ELSE 0 END routes
  FROM plan_node n WHERE n.node_type_id = 'screen' AND NOT n.not_needed AND sv_text(n.id, 'screen.is_process_step') IS DISTINCT FROM 'true'
    AND (xm_has(xm_pv(n.plan_id, 'product.platforms'), 'web') OR EXISTS (SELECT 1 FROM plan_node x WHERE x.plan_id = n.plan_id AND x.node_type_id = 'screen' AND sv_text(x.id, 'screen.public') = 'true')))
SELECT plan_id, id, 'XL-053'::text, format('screen "%s" can be reached only %s way(s)', name, routes)
FROM s WHERE routes < 2 AND (SELECT count(*) FROM s s2 WHERE s2.plan_id = s.plan_id) > 5;

-- XL-150 every screen is under an accessibility check (when area_accessibility is needed)
CREATE OR REPLACE VIEW v_r_xl_150 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-150'::text, format('screen "%s" is verified by no accessibility check (directly or via its milestone)', s.name)
FROM plan_node s WHERE s.node_type_id = 'screen' AND NOT s.not_needed AND xm_single(s.plan_id, 'area_accessibility') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM xm_checks_for(s.id) c WHERE xm_check_kind(c) = 'accessibility');

-- XL-R1-G1-003 sign-in-required mode leaves only auth, legal, error and help screens public
CREATE OR REPLACE VIEW v_r_xl_r1_g1_003 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-R1-G1-003'::text, format('screen "%s" (%s) is public but the product requires sign-in for everything', s.name, coalesce(sv_text(s.id, 'screen.kind'), 'no kind'))
FROM plan_node s WHERE s.node_type_id = 'screen' AND sv_text(s.id, 'screen.auth_requirement') = 'public'
  AND xm_ps(s.plan_id, 'product.account_required_for_core') = 'required_for_everything'
  AND coalesce(sv_text(s.id, 'screen.kind'), '') NOT IN ('auth', 'legal_page', 'error_page', 'help_page');

-- ======================= plan structure and values =======================
-- XL-005 link endpoints have valid types (the insert trigger enforces this; the view catches bulk loads with triggers off)
CREATE OR REPLACE VIEW v_r_xl_005 (plan_id, node_id, rule_id, message) AS
SELECT l.plan_id, l.from_node, 'XL-005'::text, format('link %s cannot go from %s to %s', l.link_type_id, a.node_type_id, b.node_type_id)
FROM plan_link l JOIN plan_node a ON a.id = l.from_node JOIN plan_node b ON b.id = l.to_node
WHERE NOT endpoint_ok(l.link_type_id, 'from', a.node_type_id) OR NOT endpoint_ok(l.link_type_id, 'to', b.node_type_id)
   OR a.plan_id <> l.plan_id OR b.plan_id <> l.plan_id;

-- XL-007 no duplicate links (same type, from, to; ordered link types may repeat with different seq)
CREATE OR REPLACE VIEW v_r_xl_007 (plan_id, node_id, rule_id, message) AS
SELECT l.plan_id, l.from_node, 'XL-007'::text, format('link %s from node %s to node %s appears %s times', l.link_type_id, l.from_node, l.to_node, count(*))
FROM plan_link l JOIN link_type t ON t.id = l.link_type_id WHERE NOT t.ordered
GROUP BY l.plan_id, l.link_type_id, l.from_node, l.to_node HAVING count(*) > 1;

-- XL-008 no self-links (navigates_to self-loop is a warning)
CREATE OR REPLACE VIEW v_r_xl_008 (plan_id, node_id, rule_id, message) AS
SELECT l.plan_id, l.from_node, 'XL-008'::text,
       CASE WHEN l.link_type_id = 'navigates_to' THEN format('warning: screen "%s" navigates to itself', n.name)
            ELSE format('%s "%s" %s itself', n.node_type_id, n.name, l.link_type_id) END
FROM plan_link l JOIN plan_node n ON n.id = l.from_node
WHERE l.from_node = l.to_node AND l.link_type_id IN ('contains', 'depends_on', 'delivers', 'verifies', 'references', 'navigates_to', 'derived_from', 'compensates', 'conflicts_with', 'owned_by', 'scoped_by');

-- XL-009 feature kinds are known: custom features carry a description, and the kind column agrees with feature.kind
CREATE OR REPLACE VIEW v_r_xl_009 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-009'::text, format('custom feature "%s" has no custom_description', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) = 'custom' AND NOT xm_answered(f.id, 'feature.custom_description')
UNION ALL
SELECT f.plan_id, f.id, 'XL-009', format('feature "%s" has kind %s but feature.kind says %s', f.name, f.kind, sv_text(f.id, 'feature.kind'))
FROM plan_node f WHERE f.node_type_id = 'feature' AND f.kind IS NOT NULL AND sv_text(f.id, 'feature.kind') IS NOT NULL AND f.kind <> sv_text(f.id, 'feature.kind')
UNION ALL
SELECT f.plan_id, f.id, 'XL-009', format('feature "%s" has no kind', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) IS NULL;

-- XL-010 one name per concept (names unique within a node type, ignoring case and spacing)
CREATE OR REPLACE VIEW v_r_xl_010 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-010'::text, format('%s "%s" has the same name as node %s', a.node_type_id, a.name, b.id)
FROM plan_node a JOIN plan_node b ON b.plan_id = a.plan_id AND b.node_type_id = a.node_type_id AND b.id <> a.id
  AND lower(regexp_replace(btrim(b.name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(a.name), '\s+', ' ', 'g'));

-- XL-012 every design node traces up to a feature or app-wide area
CREATE OR REPLACE VIEW v_r_xl_012 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-012'::text, format('%s "%s" has no feature or app-wide area above it', n.node_type_id, n.name)
FROM plan_node n WHERE n.node_type_id IN ('screen', 'action', 'data_entity', 'notification', 'background_job', 'integration', 'ai_feature',
                                          'event_type', 'data_source', 'config_setting', 'client_app', 'service_component')
  AND NOT EXISTS (SELECT 1 FROM xm_anc(n.id) a WHERE a.node_type_id = 'feature' OR a.node_type_id LIKE 'area\_%');

-- XL-021 not needed only where allowed
CREATE OR REPLACE VIEW v_r_xl_021 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-021'::text, format('slot %s on "%s" is marked not needed but the catalog does not allow that', v.slot_id, n.name)
FROM plan_slot_value v JOIN slot s ON s.id = v.slot_id JOIN plan_node n ON n.id = v.plan_node_id
WHERE v.status = 'not_needed' AND NOT s.not_needed_allowed;

-- XL-022 slot values match their value type (enum/number/bool are also enforced on insert; this adds durations, urls and refs)
CREATE OR REPLACE VIEW v_r_xl_022 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-022'::text, format('slot %s on "%s": %s', v.slot_id, n.name, q.problem)
FROM plan_slot_value v JOIN plan_node n ON n.id = v.plan_node_id CROSS JOIN LATERAL xm_value_problems(n.plan_id, v.slot_id, v.value) q(problem)
WHERE v.status = 'filled';

-- XL-024 defaults are confirmed
CREATE OR REPLACE VIEW v_r_xl_024 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-024'::text, format('slot %s on "%s" holds an unconfirmed default', v.slot_id, n.name)
FROM plan_slot_value v JOIN plan_node n ON n.id = v.plan_node_id WHERE v.status = 'default_pending';

-- XL-025 derived slots that mirror links match those links
CREATE OR REPLACE VIEW v_r_xl_025 (plan_id, node_id, rule_id, message) AS
WITH m(slot_id, link_type, dir) AS (VALUES
  ('milestone.delivers', 'delivers', 'out'), ('milestone.depends_on', 'depends_on', 'out'), ('screen.exits', 'navigates_to', 'out'),
  ('screen.roles', 'allowed_for', 'out'), ('screen.data_shown', 'shows', 'out'), ('action.allowed_roles', 'allowed_for', 'out'),
  ('feature.depends_on_features', 'depends_on', 'out'), ('notification.links_to', 'links_to', 'out'), ('notification.recipient_roles', 'addressed_to', 'out'),
  ('notification.delivery_integration', 'delivered_by', 'out'), ('check.verifies', 'verifies', 'out'), ('data_field.references', 'references', 'out'),
  ('journey.role', 'performed_by', 'out'), ('background_job.writes', 'writes', 'out'), ('background_job.reads', 'reads', 'out'),
  ('background_job.triggered_by', 'triggers', 'in'), ('background_job.external_calls', 'uses', 'out'), ('data_field.shown_on_screens', 'shows', 'in'),
  ('data_field.written_by_actions', 'writes', 'in'), ('service_component.hosted_work', 'runs_on', 'in'), ('data_entity.owner', 'owned_by', 'out')),
sv_set AS (
  SELECT n.plan_id, n.id, n.name, m.slot_id, m.link_type, xm_ref_set(n.plan_id, v.value) sv_ids, xm_link_set(n.id, m.link_type, m.dir) link_ids,
         (SELECT count(*) FROM xm_list(v.value)) n_vals
  FROM plan_slot_value v JOIN m ON m.slot_id = v.slot_id JOIN plan_node n ON n.id = v.plan_node_id WHERE v.status = 'filled')
SELECT plan_id, id, 'XL-025'::text, format('%s on "%s" lists %s item(s) but the %s links give %s (%s missing, %s extra)', slot_id, name, n_vals, link_type,
       cardinality(link_ids), cardinality(ARRAY(SELECT unnest(link_ids) EXCEPT SELECT unnest(sv_ids))), cardinality(ARRAY(SELECT unnest(sv_ids) EXCEPT SELECT unnest(link_ids))))
FROM sv_set WHERE sv_ids IS DISTINCT FROM link_ids OR n_vals <> cardinality(sv_ids);

-- XL-029 conditional areas are present when their trigger exists
CREATE OR REPLACE VIEW v_r_xl_029 (plan_id, node_id, rule_id, message) AS
WITH trig AS (
  SELECT p.id plan_id, 'area_billing' area, 'a payments, subscriptions, checkout or invoicing feature exists' why
  FROM plan p WHERE xm_kind_exists(p.id, ARRAY['payments_one_time', 'subscriptions', 'checkout_cart', 'invoicing'])
  UNION ALL SELECT p.id, 'area_email_delivery', 'a notification has channel email' FROM plan p
  WHERE EXISTS (SELECT 1 FROM plan_node n WHERE n.plan_id = p.id AND n.node_type_id = 'notification' AND sv_text(n.id, 'notification.channel') = 'email')
  UNION ALL SELECT p.id, 'area_mobile_release', 'product.platforms has ios or android' FROM plan p
  WHERE xm_has(xm_pv(p.id, 'product.platforms'), 'ios') OR xm_has(xm_pv(p.id, 'product.platforms'), 'android')
  UNION ALL SELECT p.id, 'area_web_presence', 'a screen is public on the web' FROM plan p
  WHERE EXISTS (SELECT 1 FROM plan_node s WHERE s.plan_id = p.id AND s.node_type_id = 'screen' AND xm_screen_public(s.id)
                AND (xm_has(sv(s.id, 'screen.platforms'), 'web') OR (sv(s.id, 'screen.platforms') IS NULL AND xm_has(xm_pv(p.id, 'product.platforms'), 'web'))))
  UNION ALL SELECT p.id, 'area_analytics', 'a dashboard_analytics feature exists' FROM plan p WHERE xm_kind_exists(p.id, ARRAY['dashboard_analytics'])
  UNION ALL SELECT p.id, 'area_distribution', 'the product ships a self-hosted, desktop, CLI or extension build, or a client_app' FROM plan p
  WHERE xm_ps(p.id, 'product.deployment_model') = 'self_hosted_by_customer' OR xm_has(xm_pv(p.id, 'product.platforms'), 'desktop')
     OR xm_has(xm_pv(p.id, 'product.platforms'), 'cli') OR xm_has(xm_pv(p.id, 'product.platforms'), 'browser_extension')
     OR EXISTS (SELECT 1 FROM plan_node c WHERE c.plan_id = p.id AND c.node_type_id = 'client_app'))
SELECT t.plan_id, (SELECT id FROM plan_node WHERE plan_id = t.plan_id AND node_type_id = t.area LIMIT 1), 'XL-029'::text,
       format('%s is %s but %s', t.area, CASE WHEN EXISTS (SELECT 1 FROM plan_node WHERE plan_id = t.plan_id AND node_type_id = t.area) THEN 'marked not needed' ELSE 'missing' END, t.why)
FROM trig t WHERE xm_single(t.plan_id, t.area) IS NULL;

-- ======================= ops and app-wide areas =======================
-- XL-OPS-001 every integration has a failure behaviour row (when those tables are stated)
CREATE OR REPLACE VIEW v_r_xl_ops_001 (plan_id, node_id, rule_id, message) AS
SELECT i.plan_id, i.id, 'XL-OPS-001'::text, format('integration "%s" is not named in area_reliability.%s', i.name, k.k)
FROM plan_node i CROSS JOIN (VALUES ('dependency_failure_behavior'), ('failure_mode_analysis')) k(k)
WHERE i.node_type_id = 'integration' AND xm_pv(i.plan_id, 'area_reliability.' || k.k) IS NOT NULL
  AND NOT xm_mentions(xm_pv(i.plan_id, 'area_reliability.' || k.k)::text, i.name)
  AND NOT xm_mentions(xm_pv(i.plan_id, 'area_reliability.' || k.k)::text, sv_text(i.id, 'integration.provider'));

-- XL-OPS-002 every SLO has a matching alert (alert rows mention the SLO's journey)
CREATE OR REPLACE VIEW v_r_xl_ops_002 (plan_id, node_id, rule_id, message) AS
SELECT p.id, xm_single(p.id, 'area_reliability'), 'XL-OPS-002'::text, format('SLO for journey "%s" has no alert rule', slo.rw->>'journey')
FROM plan p CROSS JOIN LATERAL xm_rows(xm_pv(p.id, 'area_reliability.availability_slos')) slo(rw)
WHERE xm_pv(p.id, 'area_observability.alert_rules') IS NOT NULL AND coalesce(slo.rw->>'journey', '') <> ''
  AND NOT EXISTS (SELECT 1 FROM xm_rows(xm_pv(p.id, 'area_observability.alert_rules')) a WHERE xm_mentions(a::text, slo.rw->>'journey'));

-- XL-OPS-003 every alert has an owner, a severity and a runbook
CREATE OR REPLACE VIEW v_r_xl_ops_003 (plan_id, node_id, rule_id, message) AS
SELECT p.id, xm_single(p.id, 'area_observability'), 'XL-OPS-003'::text, format('alert "%s" lacks owner, severity or runbook', coalesce(a.rw->>'name', left(a.rw::text, 60)))
FROM plan p CROSS JOIN LATERAL xm_rows(xm_pv(p.id, 'area_observability.alert_rules')) a(rw)
WHERE jsonb_typeof(a.rw) = 'object'
  AND (coalesce(btrim(a.rw->>'owner'), '') = '' OR coalesce(btrim(a.rw->>'severity'), '') = ''
       OR coalesce(btrim(coalesce(a.rw->>'runbook', a.rw->>'runbook_link', a.rw->>'runbook_url')), '') = '');

-- XL-OPS-004 critical-journey features are in the e2e list and verified
CREATE OR REPLACE VIEW v_r_xl_ops_004 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-OPS-004'::text, format('critical journey "%s" is %s', f.name,
       CASE WHEN NOT has_in_link('verifies', f.id) THEN 'verified by no check' ELSE 'not in area_quality.e2e_journeys' END)
FROM plan p CROSS JOIN LATERAL xm_refs(p.id, xm_pv(p.id, 'area_reliability.critical_journeys')) r(id) JOIN plan_node f ON f.id = r.id
WHERE NOT has_in_link('verifies', f.id)
   OR (xm_pv(p.id, 'area_quality.e2e_journeys') IS NOT NULL AND f.id NOT IN (SELECT xm_refs(p.id, xm_pv(p.id, 'area_quality.e2e_journeys'))));

-- XL-OPS-005 every critical journey has an SLO row
CREATE OR REPLACE VIEW v_r_xl_ops_005 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-OPS-005'::text, format('critical journey "%s" has no row in availability_slos', f.name)
FROM plan p CROSS JOIN LATERAL xm_refs(p.id, xm_pv(p.id, 'area_reliability.critical_journeys')) r(id) JOIN plan_node f ON f.id = r.id
WHERE xm_pv(p.id, 'area_reliability.availability_slos') IS NOT NULL
  AND NOT xm_mentions(xm_pv(p.id, 'area_reliability.availability_slos')::text, f.name);

-- XL-OPS-006 background jobs are monitored and dead letters handled (self-hosted: in-product health checks)
CREATE OR REPLACE VIEW v_r_xl_ops_006 (plan_id, node_id, rule_id, message) AS
SELECT p.id, NULL::bigint, 'XL-OPS-006'::text,
       CASE WHEN xm_efft(xm_single(p.id, 'product'), 'product.deployment_model') = 'self_hosted_by_customer'
            THEN 'plan has background jobs but area_admin.in_product_health_checks is missing or not needed'
            ELSE 'plan has background jobs but area_observability.job_monitoring or area_reliability.dead_letter_handling is missing or not needed' END
FROM plan p WHERE EXISTS (SELECT 1 FROM plan_node j WHERE j.plan_id = p.id AND j.node_type_id = 'background_job' AND NOT j.not_needed)
  AND CASE WHEN xm_efft(xm_single(p.id, 'product'), 'product.deployment_model') = 'self_hosted_by_customer'
           THEN xm_single(p.id, 'area_admin') IS NOT NULL AND NOT xm_pans(p.id, 'area_admin.in_product_health_checks')
           -- a missing area is reported by XL-028; here only an area that exists but leaves the slot open or not needed
           ELSE (xm_single(p.id, 'area_observability') IS NOT NULL AND NOT xm_pans(p.id, 'area_observability.job_monitoring'))
             OR (xm_single(p.id, 'area_reliability') IS NOT NULL AND NOT xm_pans(p.id, 'area_reliability.dead_letter_handling')) END;

-- XL-OPS-008 operator roles reach admin screens/actions, and only operators run admin actions
CREATE OR REPLACE VIEW v_r_xl_ops_008 (plan_id, node_id, rule_id, message) AS
WITH adm AS (
  SELECT x.plan_id, x.id, x.name FROM plan_node x WHERE x.node_type_id IN ('screen', 'action')
    AND (sv_text(x.id, 'action.exposure') = 'admin_only' OR xm_in_kind(x.id, ARRAY['admin_console'])))
SELECT r.plan_id, r.id, 'XL-OPS-008'::text, format('operator role "%s" is allowed on no admin screen or action', r.name)
FROM plan p CROSS JOIN LATERAL xm_refs(p.id, xm_pv(p.id, 'area_admin.operators')) o(id) JOIN plan_node r ON r.id = o.id
WHERE NOT EXISTS (SELECT 1 FROM adm WHERE adm.plan_id = p.id AND has_link('allowed_for', adm.id, r.id))
UNION ALL
SELECT a.plan_id, a.id, 'XL-OPS-008', format('admin node "%s" is allowed for non-operator role "%s"', a.name, r.name)
FROM adm a JOIN plan_link l ON l.from_node = a.id AND l.link_type_id = 'allowed_for' JOIN plan_node r ON r.id = l.to_node
WHERE xm_pv(a.plan_id, 'area_admin.operators') IS NOT NULL AND r.id NOT IN (SELECT xm_refs(a.plan_id, xm_pv(a.plan_id, 'area_admin.operators')));

-- XL-OPS-009 data-changing milestones have a migration check (or the app-wide migration check)
CREATE OR REPLACE VIEW v_r_xl_ops_009 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-OPS-009'::text, format('milestone "%s" changes data but has no migration check and area_quality.migration_check is not set', m.name)
FROM plan_node m WHERE m.node_type_id = 'milestone'
  AND EXISTS (SELECT 1 FROM plan_link d JOIN plan_node t ON t.id = d.to_node WHERE d.from_node = m.id AND d.link_type_id = 'delivers' AND t.node_type_id IN ('data_entity', 'data_field'))
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = m.id AND v.link_type_id = 'verifies' AND xm_check_kind(v.from_node) = 'migration')
  AND NOT xm_pans(m.plan_id, 'area_quality.migration_check');

-- XL-OPS-010 every integration has a quota row (when provider_quotas is stated)
CREATE OR REPLACE VIEW v_r_xl_ops_010 (plan_id, node_id, rule_id, message) AS
SELECT i.plan_id, i.id, 'XL-OPS-010'::text, format('integration "%s" has no row in provider_quotas', i.name)
FROM plan_node i WHERE i.node_type_id = 'integration' AND xm_pv(i.plan_id, 'area_reliability.provider_quotas') IS NOT NULL
  AND NOT xm_mentions(xm_pv(i.plan_id, 'area_reliability.provider_quotas')::text, i.name)
  AND NOT xm_mentions(xm_pv(i.plan_id, 'area_reliability.provider_quotas')::text, sv_text(i.id, 'integration.provider'));

-- XL-OPS-011 key pages are real screens; public web plans list every public entry screen
CREATE OR REPLACE VIEW v_r_xl_ops_011 (plan_id, node_id, rule_id, message) AS
SELECT p.id, xm_single(p.id, 'area_performance'), 'XL-OPS-011'::text, format('key page "%s" is not a screen in the plan', k)
FROM plan p CROSS JOIN LATERAL xm_list(xm_pv(p.id, 'area_performance.key_pages')) k
WHERE NOT EXISTS (SELECT 1 FROM plan_node s WHERE s.plan_id = p.id AND s.node_type_id = 'screen' AND (s.id::text = btrim(k) OR lower(btrim(s.name)) = lower(btrim(k))))
UNION ALL
SELECT s.plan_id, s.id, 'XL-OPS-011', format('public entry screen "%s" is not in area_performance.key_pages', s.name)
FROM plan_node s WHERE s.node_type_id = 'screen' AND xm_pv(s.plan_id, 'area_performance.key_pages') IS NOT NULL
  AND xm_ps(s.plan_id, 'product.public_web_pages') = 'true' AND xm_entry(s.id) AND xm_screen_public(s.id)
  AND s.id NOT IN (SELECT xm_refs(s.plan_id, xm_pv(s.plan_id, 'area_performance.key_pages')));

-- XL-G5-003 analytics event properties are not personal-data fields (matched by name; opaque ids excepted)
CREATE OR REPLACE VIEW v_r_xl_g5_003 (plan_id, node_id, rule_id, message) AS
WITH props AS (
  SELECT p.id plan_id, ev.rw->>'name' ev, pr.k FROM plan p CROSS JOIN LATERAL xm_rows(xm_pv(p.id, 'area_analytics.events')) ev(rw)
  CROSS JOIN LATERAL (SELECT jsonb_object_keys(ev.rw->'properties') k WHERE jsonb_typeof(ev.rw->'properties') = 'object'
                      UNION SELECT x FROM xm_list(ev.rw->'properties') x WHERE jsonb_typeof(ev.rw->'properties') = 'array') pr
  WHERE jsonb_typeof(ev.rw) = 'object')
SELECT DISTINCT f.plan_id, f.id, 'XL-G5-003'::text, format('analytics event "%s" carries property "%s", a personal-data field', coalesce(pr.ev, '?'), pr.k)
FROM props pr JOIN plan_node f ON f.plan_id = pr.plan_id AND f.node_type_id = 'data_field' AND lower(f.name) = lower(btrim(pr.k))
WHERE xm_personal_field(f.id) AND coalesce(sv_text(f.id, 'data_field.type'), '') <> 'uuid';

-- XL-G5-006 listed legal pages are public legal screens (matched by name, route or title)
CREATE OR REPLACE VIEW v_r_xl_g5_006 (plan_id, node_id, rule_id, message) AS
SELECT w.plan_id, w.id, 'XL-G5-006'::text, format('legal page %s has no public legal_page screen', lp.t)
FROM plan_node w CROSS JOIN LATERAL xm_list(sv(w.id, 'area_web_presence.legal_pages')) lp(t)
JOIN (VALUES ('privacy', 'privacy'), ('terms', 'terms|conditions|tos'), ('cookies', 'cookie'), ('accessibility', 'accessib'),
             ('copyright_dmca', 'copyright|dmca'), ('subprocessors', 'sub-?processor'), ('refund_policy', 'refund'),
             ('do_not_sell_or_share', 'sell|share'), ('children_privacy', 'child|kid'), ('acceptable_use', 'acceptable|aup')) k(v, re) ON k.v = lp.t
WHERE w.node_type_id = 'area_web_presence'
  AND NOT EXISTS (SELECT 1 FROM plan_node s WHERE s.plan_id = w.plan_id AND s.node_type_id = 'screen' AND xm_screen_public(s.id)
                  AND coalesce(sv_text(s.id, 'screen.kind'), 'legal_page') IN ('legal_page', 'help_page')
                  AND (s.name ~* k.re OR coalesce(sv_text(s.id, 'screen.route'), '') ~* k.re OR coalesce(sv_text(s.id, 'screen.page_title'), '') ~* k.re));

-- XL-G5-007 store privacy forms cover every client-side SDK integration
CREATE OR REPLACE VIEW v_r_xl_g5_007 (plan_id, node_id, rule_id, message) AS
SELECT i.plan_id, i.id, 'XL-G5-007'::text, format('client SDK integration "%s" is not in area_mobile_release.sdk_inventory', i.name)
FROM plan_node i WHERE i.node_type_id = 'integration' AND sv_text(i.id, 'integration.client_side_sdk') = 'true'
  AND xm_pv(i.plan_id, 'area_mobile_release.sdk_inventory') IS NOT NULL
  AND NOT xm_mentions(xm_pv(i.plan_id, 'area_mobile_release.sdk_inventory')::text, i.name)
  AND NOT xm_mentions(xm_pv(i.plan_id, 'area_mobile_release.sdk_inventory')::text, sv_text(i.id, 'integration.provider'));

-- XL-G5-008 moderation actions send a statement of reasons when the DSA applies
CREATE OR REPLACE VIEW v_r_xl_g5_008 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-G5-008'::text, format('moderation action "%s" sends no notification to the affected user (DSA statement of reasons)', a.name)
FROM plan_node a WHERE a.node_type_id = 'action' AND xm_has(xm_pv(a.plan_id, 'product.standards_compliance'), 'dsa')
  AND xm_in_kind(a.id, ARRAY['content_moderation']) AND sv_text(a.id, 'action.operation') IN ('delete', 'update', 'command')
  AND NOT has_link('sends', a.id);

-- XL-G5-009 (approx.) paid-plan gated actions read the entitlement record
CREATE OR REPLACE VIEW v_r_xl_g5_009 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'XL-G5-009'::text, format('action "%s" is gated by paid feature "%s" but reads no entitlement/subscription record', a.name, f.name)
FROM plan_node a JOIN plan_link g ON g.from_node = a.id AND g.link_type_id = 'gated_by' JOIN plan_node f ON f.id = g.to_node AND f.node_type_id = 'feature'
WHERE a.node_type_id = 'action' AND xm_fkind(f.id) IN ('subscriptions', 'content_paywall', 'usage_credits', 'in_app_purchase')
  AND NOT EXISTS (SELECT 1 FROM plan_link r JOIN plan_node e ON e.id = xm_ent(r.to_node) WHERE r.from_node = a.id AND r.link_type_id = 'reads'
                  AND (e.name ~* 'entitle|subscri|plan|licen[cs]e|credit|purchase'
                       OR EXISTS (SELECT 1 FROM plan_link w WHERE w.link_type_id = 'writes' AND xm_ent(w.to_node) = e.id AND w.from_node IN (SELECT xm_desc(f.id)))));

-- XL-154 measurable app-wide targets are verified by a check
CREATE OR REPLACE VIEW v_r_xl_154 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-154'::text, format('%s sets a measurable target but no check verifies it', a.node_type_id)
FROM plan_node a WHERE a.node_type_id IN ('area_performance', 'area_reliability', 'area_accessibility') AND NOT a.not_needed
  AND EXISTS (SELECT 1 FROM plan_slot_value v WHERE v.plan_node_id = a.id AND v.status = 'filled'
              AND v.slot_id IN ('area_performance.lcp_target', 'area_performance.inp_target', 'area_performance.cls_target', 'area_performance.api_latency_p95',
                                'area_performance.api_latency_p99', 'area_performance.mobile_cold_start', 'area_reliability.availability_slos',
                                'area_reliability.rto', 'area_reliability.rpo', 'area_accessibility.target_standard'))
  AND NOT has_in_link('verifies', a.id);

-- R2-A-001 (part) per-role session timeouts are no longer than the app-wide value
CREATE OR REPLACE VIEW v_r_r2_a_001 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'R2-A-001'::text, format('role "%s" sets %s = %s, looser than the app-wide %s', r.name, k.k, sv_text(r.id, 'user_role.' || k.k), xm_pe(r.plan_id, 'area_security.' || k.k) #>> '{}')
FROM plan_node r CROSS JOIN (VALUES ('session_idle_timeout'), ('session_absolute_timeout')) k(k)
WHERE r.node_type_id = 'user_role' AND xm_dur(sv_text(r.id, 'user_role.' || k.k)) > xm_dur(xm_pe(r.plan_id, 'area_security.' || k.k) #>> '{}');

-- R2-C-XL-003 offline window fits the session absolute timeout unless local unlock is stated
CREATE OR REPLACE VIEW v_r_r2_c_xl_003 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'R2-C-XL-003'::text, format('offline period %s exceeds session absolute timeout %s and offline_auth states no local unlock', sv_text(f.id, 'feature.offline_sync_max_offline_period'), xm_pe(f.plan_id, 'area_security.session_absolute_timeout') #>> '{}')
FROM plan_node f WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) = 'offline_sync'
  AND xm_dur(sv_text(f.id, 'feature.offline_sync_max_offline_period')) > xm_dur(xm_pe(f.plan_id, 'area_security.session_absolute_timeout') #>> '{}')
  AND coalesce(sv_text(f.id, 'feature.offline_sync_offline_auth'), '') !~* 'local[^.]*unlock|unlock[^.]*local';

-- ======================= product flags (r2-b, r2-c) =======================
CREATE OR REPLACE VIEW v_r_r2_b_xl_001 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-001'::text, 'product.paid is false but the plan has a payment feature'
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.paid') = 'false'
  AND xm_kind_exists(p.plan_id, ARRAY['payments_one_time','subscriptions','checkout_cart','in_app_purchase','invoicing','marketplace_payouts','usage_credits','stored_value','gift_purchases','content_paywall','refunds'])
UNION ALL
SELECT p.plan_id, p.id, 'R2-B-XL-001', 'product.paid is true but product.monetization lists only free'
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.paid') = 'true' AND sv(p.id, 'product.monetization') = '["free"]'::jsonb;

CREATE OR REPLACE VIEW v_r_r2_b_xl_002 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-002'::text, 'product.hosts_user_content is false but the plan has a user-content feature'
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.hosts_user_content') = 'false'
  AND xm_kind_exists(p.plan_id, ARRAY['user_generated_content','comments','messaging_chat','reactions','polls_voting','anonymous_posting','content_publishing','federation']);

CREATE OR REPLACE VIEW v_r_r2_b_xl_003 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-003'::text, 'product.has_ai_features is false but the plan has AI nodes or AI features'
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.has_ai_features') = 'false'
  AND (EXISTS (SELECT 1 FROM plan_node x WHERE x.plan_id = p.plan_id AND x.node_type_id = 'ai_feature')
       OR xm_kind_exists(p.plan_id, ARRAY['ai_chat_assistant','ai_generation','ai_agent_tools','ai_classification','ai_retrieval','mcp_server']));

CREATE OR REPLACE VIEW v_r_r2_b_xl_004 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-004'::text, 'product.has_accounts is true but tenancy or account_required_for_core says no_accounts'
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.has_accounts') = 'true'
  AND (sv_text(p.id, 'product.tenancy_model') = 'no_accounts' OR sv_text(p.id, 'product.account_required_for_core') = 'no_accounts')
UNION ALL
SELECT p.plan_id, p.id, 'R2-B-XL-004', 'product.has_accounts is false but the plan has sign-up or sign-in features'
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.has_accounts') = 'false'
  AND xm_kind_exists(p.plan_id, ARRAY['sign_up','sign_in_password','sign_in_magic_link','sign_in_oauth','sign_in_passkey','sign_in_enterprise_sso','sign_in_ldap','sign_in_trusted_header']);

CREATE OR REPLACE VIEW v_r_r2_b_xl_005 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-005'::text, format('product.%s is false but %s', k.flag, k.why)
FROM plan_node p CROSS JOIN (VALUES
  ('sends_email', ARRAY['email'], ARRAY['email_campaigns','newsletter'], NULL::text, 'the plan has email notifications or campaigns'),
  ('sends_sms', ARRAY['sms','voice_call'], ARRAY['sms_messaging','automated_voice_calls'], NULL, 'the plan has SMS/voice notifications or features'),
  ('sends_push', ARRAY['push_mobile','push_web','browser_notification'], ARRAY[]::text[], NULL, 'the plan has push notifications'),
  ('sends_marketing_messages', ARRAY[]::text[], ARRAY[]::text[], 'marketing', 'a notification has purpose_class marketing')) k(flag, channels, kinds, purpose, why)
WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.' || k.flag) = 'false'
  AND (xm_kind_exists(p.plan_id, k.kinds)
       OR EXISTS (SELECT 1 FROM plan_node n WHERE n.plan_id = p.plan_id AND n.node_type_id = 'notification'
                  AND (sv_text(n.id, 'notification.channel') = ANY(k.channels) OR sv_text(n.id, 'notification.purpose_class') = k.purpose)));

CREATE OR REPLACE VIEW v_r_r2_b_xl_006 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-006'::text, format('product.%s is %s but a %s feature exists', k.flag, k.val, array_to_string(k.kinds, '/'))
FROM plan_node p CROSS JOIN (VALUES ('realtime', 'false', ARRAY['realtime_updates','messaging_chat']), ('offline_support', 'none', ARRAY['offline_sync']),
                                    ('has_public_api', 'false', ARRAY['public_api','api_keys']), ('uses_precise_location', 'no', ARRAY['maps_location'])) k(flag, val, kinds)
WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.' || k.flag) = k.val AND xm_kind_exists(p.plan_id, k.kinds);

CREATE OR REPLACE VIEW v_r_r2_b_xl_007 (plan_id, node_id, rule_id, message) AS
SELECT p.plan_id, p.id, 'R2-B-XL-007'::text, format('product.child_directed is %s but min_user_age is %s', sv_text(p.id, 'product.child_directed'), sv_text(p.id, 'product.min_user_age'))
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.child_directed') IN ('mixed_audience', 'primarily_children')
  AND (sv(p.id, 'product.min_user_age') #>> '{}')::numeric >= 13
UNION ALL
SELECT p.plan_id, p.id, 'R2-B-XL-007', format('warning: min_user_age %s admits children under 13 but child_directed is no', sv_text(p.id, 'product.min_user_age'))
FROM plan_node p WHERE p.node_type_id = 'product' AND sv_text(p.id, 'product.child_directed') = 'no'
  AND jsonb_typeof(sv(p.id, 'product.min_user_age')) = 'number' AND (sv(p.id, 'product.min_user_age') #>> '{}')::numeric < 13;

CREATE OR REPLACE VIEW v_r_r2_b_xl_008 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'R2-B-XL-008'::text, format('product.handles_health_data is false but field "%s" is special-category health data', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field' AND sv_text(f.id, 'data_field.special_category') = 'health'
  AND xm_ps(f.plan_id, 'product.handles_health_data') = 'false';

CREATE OR REPLACE VIEW v_r_r2_b_xl_009 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R2-B-XL-009'::text, format('analytics waits for opt-in (%s) but cookie_consent_mechanism collects none', sv_text(a.id, 'area_analytics.consent_gating'))
FROM plan_node a WHERE a.node_type_id = 'area_analytics' AND sv_text(a.id, 'area_analytics.consent_gating') IN ('opt_in_eu_uk', 'opt_in_everywhere')
  AND xm_ps(a.plan_id, 'area_privacy_legal.cookie_consent_mechanism') = 'none_strictly_necessary_only';

CREATE OR REPLACE VIEW v_r_r2_b_xl_010 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'R2-B-XL-010'::text, format('analytics tool %s is not named in area_privacy_legal.processors', sv_text(a.id, 'area_analytics.tool'))
FROM plan_node a JOIN (VALUES ('posthog', 'posthog'), ('plausible', 'plausible'), ('umami', 'umami'), ('google_analytics_4', 'google analytics|ga4|google'),
                              ('mixpanel', 'mixpanel'), ('amplitude', 'amplitude')) k(tool, re) ON k.tool = sv_text(a.id, 'area_analytics.tool')
WHERE a.node_type_id = 'area_analytics' AND coalesce(xm_pv(a.plan_id, 'area_privacy_legal.processors')::text, '') !~* k.re;

CREATE OR REPLACE VIEW v_r_r2_c_xl_001 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'R2-C-XL-001'::text, format('offline_sync feature "%s" but product.offline_support is %s', f.name, coalesce(xm_efft(xm_single(f.plan_id, 'product'), 'product.offline_support') , 'unset'))
FROM plan_node f WHERE f.node_type_id = 'feature' AND xm_fkind(f.id) = 'offline_sync'
  AND xm_efft(xm_single(f.plan_id, 'product'), 'product.offline_support') IS DISTINCT FROM 'full_offline_with_sync';

-- ======================= features =======================
-- XL-110 every feature has something to build
CREATE OR REPLACE VIEW v_r_xl_110 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-110'::text, format('feature "%s" contains no screen, action or background job', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND NOT f.not_needed
  AND NOT EXISTS (SELECT 1 FROM xm_desc(f.id) d JOIN plan_node x ON x.id = d
                  WHERE x.node_type_id IN ('action', 'background_job') OR (x.node_type_id = 'screen' AND sv_text(f.id, 'feature.api_only') IS DISTINCT FROM 'true'));

-- XL-111 every role is used
CREATE OR REPLACE VIEW v_r_xl_111 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'XL-111'::text, format('role "%s" is allowed on nothing and owns nothing', r.name)
FROM plan_node r WHERE r.node_type_id = 'user_role' AND NOT has_in_link('allowed_for', r.id) AND NOT has_in_link('owned_by', r.id);

-- XL-175 every feature appears in a journey
CREATE OR REPLACE VIEW v_r_xl_175 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-175'::text, format('no journey uses a screen or action of feature "%s"', f.name)
FROM plan_node f WHERE f.node_type_id = 'feature' AND NOT f.not_needed AND sv_text(f.id, 'feature.api_only') IS DISTINCT FROM 'true'
  AND NOT EXISTS (SELECT 1 FROM plan_link st WHERE st.link_type_id = 'step' AND st.to_node IN (SELECT xm_desc(f.id)));

-- ======================= milestones and checks =======================
-- XL-131 each node is delivered by exactly one new-build milestone
CREATE OR REPLACE VIEW v_r_xl_131 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-131'::text, format('%s "%s" is delivered by %s milestones with change_type new, needs exactly 1', n.node_type_id, n.name,
       (SELECT count(*) FROM xm_delivering(n.id) m WHERE xm_efft(m, 'milestone.change_type') = 'new'))
FROM plan_node n WHERE has_in_link('delivers', n.id)
  AND (SELECT count(*) FROM xm_delivering(n.id) m WHERE xm_efft(m, 'milestone.change_type') = 'new') <> 1;

-- XL-134 every milestone has a check the agent can run
CREATE OR REPLACE VIEW v_r_xl_134 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-134'::text, format('milestone "%s" has no visible, non-manual check with a command', m.name)
FROM plan_node m WHERE m.node_type_id = 'milestone' AND NOT m.not_needed
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.link_type_id = 'verifies' AND (v.to_node = m.id OR v.to_node IN (SELECT to_node FROM plan_link WHERE from_node = m.id AND link_type_id = 'delivers'))
                  AND xm_efft(v.from_node, 'check.visibility') = 'visible' AND xm_check_kind(v.from_node) IS DISTINCT FROM 'manual'
                  AND xm_check_kind(v.from_node) IS NOT NULL AND xm_answered(v.from_node, 'check.command') AND NOT xm_is_nn(v.from_node, 'check.command'))
  AND NOT (coalesce(sv_text(m.id, 'milestone.phase') = 'release', false)
           AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = m.id AND v.link_type_id = 'verifies' AND xm_check_kind(v.from_node) IS DISTINCT FROM 'manual'));

-- XL-136 checks are not ahead of the build
CREATE OR REPLACE VIEW v_r_xl_136 (plan_id, node_id, rule_id, message) AS
WITH cm AS (
  SELECT c.id c, v.to_node m FROM plan_node c JOIN plan_link v ON v.from_node = c.id AND v.link_type_id = 'verifies' JOIN plan_node mm ON mm.id = v.to_node AND mm.node_type_id = 'milestone'
  WHERE c.node_type_id = 'check'
  UNION SELECT c.id, c.parent_id FROM plan_node c JOIN plan_node mm ON mm.id = c.parent_id AND mm.node_type_id = 'milestone' WHERE c.node_type_id = 'check')
SELECT DISTINCT c.plan_id, c.id, 'XL-136'::text, format('check "%s" verifies "%s" for milestone "%s", which neither delivers it nor depends on the milestone that does', c.name, x.name, m.name)
FROM cm JOIN plan_node c ON c.id = cm.c JOIN plan_node m ON m.id = cm.m
JOIN plan_link v ON v.from_node = c.id AND v.link_type_id = 'verifies' JOIN plan_node x ON x.id = v.to_node JOIN node_type t ON t.id = x.node_type_id
WHERE t.layer = 'design' AND has_in_link('delivers', x.id)
  AND NOT EXISTS (SELECT 1 FROM xm_delivering(x.id) m2 WHERE xm_dep_eq(m.id, m2));

-- XL-138 milestones depend on what their nodes use
CREATE OR REPLACE VIEW v_r_xl_138 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'XL-138'::text, format('milestone "%s" builds "%s", which %s "%s" from milestone "%s", but does not depend on it', a.name, x.name, l.link_type_id, y.name, b.name)
FROM plan_link l JOIN plan_node x ON x.id = l.from_node JOIN plan_node y ON y.id = l.to_node
JOIN plan_link dx ON dx.to_node = x.id AND dx.link_type_id = 'delivers' JOIN plan_node a ON a.id = dx.from_node
JOIN plan_link dy ON dy.to_node = y.id AND dy.link_type_id = 'delivers' JOIN plan_node b ON b.id = dy.from_node
WHERE l.link_type_id IN ('calls', 'navigates_to', 'shows', 'reads', 'writes', 'references', 'sends', 'links_to', 'uses', 'triggers', 'owned_by', 'allowed_for')
  AND NOT EXISTS (SELECT 1 FROM xm_delivering(y.id) b2 WHERE xm_dep_eq(a.id, b2));

-- XL-139 stories build on the foundation; setup depends on no story
CREATE OR REPLACE VIEW v_r_xl_139 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-139'::text, format('story milestone "%s" does not depend on foundational milestone "%s"', s.name, f.name)
FROM plan_node s JOIN plan_node f ON f.plan_id = s.plan_id AND f.node_type_id = 'milestone' AND sv_text(f.id, 'milestone.phase') = 'foundational'
WHERE s.node_type_id = 'milestone' AND sv_text(s.id, 'milestone.phase') = 'story' AND NOT xm_dep(s.id, f.id)
UNION ALL
SELECT s.plan_id, s.id, 'XL-139', format('setup milestone "%s" depends on story milestone "%s"', s.name, t.name)
FROM plan_node s JOIN plan_node t ON t.plan_id = s.plan_id AND t.node_type_id = 'milestone' AND sv_text(t.id, 'milestone.phase') = 'story'
WHERE s.node_type_id = 'milestone' AND sv_text(s.id, 'milestone.phase') = 'setup' AND xm_dep(s.id, t.id);

-- XL-140 parallel milestones do not share files
CREATE OR REPLACE VIEW v_r_xl_140 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-140'::text, format('parallel milestones "%s" and "%s" both expect %s', a.name, b.name,
       xm_files_overlap(sv_text(a.id, 'milestone.files_expected'), sv_text(b.id, 'milestone.files_expected')))
FROM plan_node a JOIN plan_node b ON b.plan_id = a.plan_id AND b.node_type_id = 'milestone' AND b.id > a.id
WHERE a.node_type_id = 'milestone' AND sv_text(a.id, 'milestone.parallel_safe') = 'true' AND sv_text(b.id, 'milestone.parallel_safe') = 'true'
  AND xm_files_overlap(sv_text(a.id, 'milestone.files_expected'), sv_text(b.id, 'milestone.files_expected')) IS NOT NULL
  AND NOT xm_dep(a.id, b.id) AND NOT xm_dep(b.id, a.id);

-- XL-141 a P1 story never depends on a lower-priority story
CREATE OR REPLACE VIEW v_r_xl_141 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-141'::text, format('story "%s" (%s) depends on lower-priority story "%s" (%s)', m.name, sv_text(m.id, 'milestone.story_priority'), n.name, sv_text(n.id, 'milestone.story_priority'))
FROM plan_node m JOIN plan_node n ON n.plan_id = m.plan_id AND n.node_type_id = 'milestone' AND n.id <> m.id
WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.phase') = 'story' AND sv_text(n.id, 'milestone.phase') = 'story'
  AND substr(sv_text(n.id, 'milestone.story_priority'), 2)::int > substr(sv_text(m.id, 'milestone.story_priority'), 2)::int
  AND xm_dep(m.id, n.id);

-- XL-142 build order numbers are unique and follow dependencies
CREATE OR REPLACE VIEW v_r_xl_142 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, a.id, 'XL-142'::text, format('milestones "%s" and "%s" share order %s', a.name, b.name, sv_text(a.id, 'milestone.order'))
FROM plan_node a JOIN plan_node b ON b.plan_id = a.plan_id AND b.node_type_id = 'milestone' AND b.id <> a.id
WHERE a.node_type_id = 'milestone' AND sv_text(a.id, 'milestone.order') = sv_text(b.id, 'milestone.order')
UNION ALL
SELECT a.plan_id, a.id, 'XL-142', format('milestone "%s" (order %s) depends on "%s" (order %s), which is not earlier', a.name, sv_text(a.id, 'milestone.order'), b.name, sv_text(b.id, 'milestone.order'))
FROM plan_link l JOIN plan_node a ON a.id = l.from_node AND a.node_type_id = 'milestone' JOIN plan_node b ON b.id = l.to_node AND b.node_type_id = 'milestone'
WHERE l.link_type_id = 'depends_on' AND jsonb_typeof(sv(a.id, 'milestone.order')) = 'number' AND jsonb_typeof(sv(b.id, 'milestone.order')) = 'number'
  AND (sv(a.id, 'milestone.order') #>> '{}')::numeric <= (sv(b.id, 'milestone.order') #>> '{}')::numeric;

-- XL-143 every acceptance scenario id is covered by a check's scenario_ids
CREATE OR REPLACE VIEW v_r_xl_143 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-143'::text, format('acceptance scenario %s of milestone "%s" is in no check''s scenario_ids', sid, m.name)
FROM plan_node m CROSS JOIN LATERAL (
  SELECT DISTINCT (regexp_match(line, '^\s*[-*]?\s*\[?([A-Za-z][A-Za-z0-9]*[-.]?[0-9]+(\.[0-9]+)?)\]?\s*[:.)\]-]'))[1] sid
  FROM regexp_split_to_table(coalesce(sv_text(m.id, 'milestone.acceptance_scenarios'), ''), '\n') line) ids
WHERE m.node_type_id = 'milestone' AND ids.sid IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = m.id AND v.link_type_id = 'verifies' AND xm_mentions(xm_efft(v.from_node, 'check.scenario_ids'), ids.sid));

-- XL-145 automated checks have a command; manual checks have steps and a sign-off role
CREATE OR REPLACE VIEW v_r_xl_145 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'XL-145'::text,
       CASE WHEN xm_check_kind(c.id) = 'manual' THEN format('manual check "%s" needs manual_steps and signoff_role', c.name)
            ELSE format('%s check "%s" has no command', xm_check_kind(c.id), c.name) END
FROM plan_node c WHERE c.node_type_id = 'check' AND xm_check_kind(c.id) IS NOT NULL
  AND CASE WHEN xm_check_kind(c.id) = 'manual' THEN NOT xm_answered(c.id, 'check.manual_steps') OR NOT xm_answered(c.id, 'check.signoff_role')
           ELSE NOT xm_answered(c.id, 'check.command') OR xm_is_nn(c.id, 'check.command') END;

-- XL-147 (part) done means evidence: a done commit and passing blocking checks
CREATE OR REPLACE VIEW v_r_xl_147 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-147'::text, format('milestone "%s" is done but has no done_commit', m.name)
FROM plan_node m WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.status') = 'done' AND NOT xm_answered(m.id, 'milestone.done_commit')
UNION ALL
SELECT m.plan_id, m.id, 'XL-147', format('milestone "%s" is done but blocking check "%s" last result is %s', m.name, c.name, coalesce(sv_text(c.id, 'check.last_result'), 'unknown'))
FROM plan_node m JOIN plan_link v ON v.to_node = m.id AND v.link_type_id = 'verifies' JOIN plan_node c ON c.id = v.from_node
WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.status') = 'done'
  AND xm_efft(c.id, 'check.blocking') = 'true' AND sv_text(c.id, 'check.last_result') IS DISTINCT FROM 'pass';

-- XL-148 open questions block a milestone (and at most 3 markers)
CREATE OR REPLACE VIEW v_r_xl_148 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-148'::text,
       CASE WHEN q.n > 3 THEN format('milestone "%s" carries %s NEEDS CLARIFICATION markers (max 3)', m.name, q.n)
            ELSE format('milestone "%s" is %s with %s open NEEDS CLARIFICATION marker(s)', m.name, sv_text(m.id, 'milestone.status'), q.n) END
FROM plan_node m CROSS JOIN LATERAL (SELECT count(*) n FROM regexp_matches(coalesce(sv_text(m.id, 'milestone.open_questions'), ''), 'NEEDS CLARIFICATION', 'gi')) q
WHERE m.node_type_id = 'milestone'
  AND (q.n > 3 OR (q.n > 0 AND coalesce(sv_text(m.id, 'milestone.status'), 'not_started') NOT IN ('not_started', 'blocked')));

-- XL-151 (approx.) the authorization-matrix check names every action and role
CREATE OR REPLACE VIEW v_r_xl_151 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'XL-151'::text, format('authz-matrix check "%s" does not name %s "%s" in scenario_ids', c.name, x.node_type_id, x.name)
FROM plan_node c JOIN plan_node x ON x.plan_id = c.plan_id AND x.node_type_id IN ('action', 'user_role')
WHERE c.node_type_id = 'check' AND xm_has(sv(c.id, 'check.security_scope'), 'authz_matrix')
  AND NOT xm_mentions(xm_efft(c.id, 'check.scenario_ids'), x.name);

-- XL-152 a check's test file belongs to its milestone (or one it depends on)
CREATE OR REPLACE VIEW v_r_xl_152 (plan_id, node_id, rule_id, message) AS
SELECT c.plan_id, c.id, 'XL-152'::text, format('check "%s" test file %s is in no expected files of its milestone or its prerequisites', c.name, sv_text(c.id, 'check.test_file'))
FROM plan_node c WHERE c.node_type_id = 'check' AND sv_text(c.id, 'check.test_file') IS NOT NULL
  AND EXISTS (SELECT 1 FROM plan_link v JOIN plan_node m ON m.id = v.to_node AND m.node_type_id = 'milestone' WHERE v.from_node = c.id AND v.link_type_id = 'verifies')
  AND NOT EXISTS (SELECT 1 FROM plan_link v JOIN plan_node m ON m.id = v.to_node AND m.node_type_id = 'milestone'
                  JOIN plan_node m2 ON m2.plan_id = m.plan_id AND m2.node_type_id = 'milestone' AND xm_dep_eq(m.id, m2.id)
                  CROSS JOIN LATERAL xm_split(sv_text(m2.id, 'milestone.files_expected')) fe
                  WHERE v.from_node = c.id AND v.link_type_id = 'verifies'
                    AND (fe = btrim(sv_text(c.id, 'check.test_file')) OR btrim(sv_text(c.id, 'check.test_file')) LIKE xm_glob_like(fe)));

-- XL-153 the first production release contains all P1 and foundational work
CREATE OR REPLACE VIEW v_r_xl_153 (plan_id, node_id, rule_id, message) AS
WITH rel AS (
  SELECT DISTINCT ON (m.plan_id) m.plan_id, m.id, m.name FROM plan_node m
  WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.release_target') = 'production'
  ORDER BY m.plan_id, CASE WHEN jsonb_typeof(sv(m.id, 'milestone.order')) = 'number' THEN (sv(m.id, 'milestone.order') #>> '{}')::numeric END NULLS LAST, m.id)
SELECT r.plan_id, r.id, 'XL-153'::text, format('first production release "%s" does not include %s milestone "%s"', r.name,
       CASE WHEN sv_text(m.id, 'milestone.phase') = 'foundational' THEN 'foundational' ELSE 'P1' END, m.name)
FROM rel r JOIN plan_node m ON m.plan_id = r.plan_id AND m.node_type_id = 'milestone' AND m.id <> r.id
WHERE (sv_text(m.id, 'milestone.phase') = 'foundational' OR (sv_text(m.id, 'milestone.phase') = 'story' AND sv_text(m.id, 'milestone.story_priority') = 'P1'))
  AND NOT xm_dep(r.id, m.id);

-- XL-155 unattended milestones have stop limits and a non-default branch
CREATE OR REPLACE VIEW v_r_xl_155 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-155'::text, format('unattended milestone "%s" needs stop conditions and a branch other than main/master', m.name)
FROM plan_node m WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.unattended') = 'true'
  AND (NOT xm_answered(m.id, 'milestone.stop_conditions') OR xm_is_nn(m.id, 'milestone.stop_conditions')
       OR coalesce(lower(btrim(xm_efft(m.id, 'milestone.allowed_branch'))), 'main') IN ('main', 'master', 'trunk', 'default', ''));

-- XL-156 (part) blocked milestones say what unblocks them
CREATE OR REPLACE VIEW v_r_xl_156 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, m.id, 'XL-156'::text, format('milestone "%s" is blocked but blocked_by is empty', m.name)
FROM plan_node m WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.status') = 'blocked' AND NOT xm_answered(m.id, 'milestone.blocked_by');

-- XL-157 new settings appear in the environment inventory
CREATE OR REPLACE VIEW v_r_xl_157 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-157'::text, format('%s "%s" adds variable %s, which area_hosting.config_inventory does not list', n.node_type_id, n.name, v.t)
FROM plan_node n CROSS JOIN LATERAL (
  SELECT DISTINCT m[1] t FROM regexp_matches(coalesce(sv_text(n.id, CASE n.node_type_id WHEN 'milestone' THEN 'milestone.env_vars_added' ELSE 'check.secrets_needed' END), ''),
                                             '\m([A-Z][A-Z0-9_]{2,})\M', 'g') m) v
WHERE n.node_type_id IN ('milestone', 'check') AND xm_single(n.plan_id, 'area_hosting') IS NOT NULL
  AND NOT xm_mentions(xm_efft(xm_single(n.plan_id, 'area_hosting'), 'area_hosting.config_inventory'), v.t);

-- R2-A-004 security-fix variant sweeps have their own negative checks
CREATE OR REPLACE VIEW v_r_r2_a_004 (plan_id, node_id, rule_id, message) AS
SELECT m.plan_id, x.id, 'R2-A-004'::text, format('security fix "%s" sweeps "%s" but no security check with negative cases verifies it', m.name, x.name)
FROM plan_node m CROSS JOIN LATERAL xm_refs(m.plan_id, sv(m.id, 'milestone.variant_sweep')) r(id) JOIN plan_node x ON x.id = r.id
WHERE m.node_type_id = 'milestone' AND sv_text(m.id, 'milestone.change_type') = 'security_fix'
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = x.id AND v.link_type_id = 'verifies' AND xm_check_kind(v.from_node) = 'security'
                  AND xm_answered(v.from_node, 'check.negative_cases'));

-- ======================= journeys =======================
-- XL-171 journeys start where users can arrive
CREATE OR REPLACE VIEW v_r_xl_171 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-171'::text, format('journey "%s" starts at "%s", which is not an entry screen, a notification or a notification/entry_point target', j.name, x.name)
FROM plan_node j JOIN plan_link st ON st.from_node = j.id AND st.link_type_id = 'step'
  AND st.seq = (SELECT min(seq) FROM plan_link WHERE from_node = j.id AND link_type_id = 'step')
JOIN plan_node x ON x.id = st.to_node
WHERE j.node_type_id = 'journey' AND x.node_type_id <> 'notification'
  AND NOT (x.node_type_id = 'screen' AND (xm_entry(x.id) OR has_in_link('links_to', x.id) OR has_in_link('entry_point', x.id)));

-- XL-173 the journey role may do every step
CREATE OR REPLACE VIEW v_r_xl_173 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-173'::text, format('journey "%s": role "%s" may not use step %s "%s"', j.name, r.name, st.seq, x.name)
FROM plan_node j JOIN plan_link pb ON pb.from_node = j.id AND pb.link_type_id = 'performed_by' JOIN plan_node r ON r.id = pb.to_node
JOIN plan_link st ON st.from_node = j.id AND st.link_type_id = 'step' JOIN plan_node x ON x.id = st.to_node
WHERE j.node_type_id = 'journey'
  AND CASE x.node_type_id WHEN 'notification' THEN NOT has_link('addressed_to', x.id, r.id) AND sv(x.id, 'notification.recipient_roles') IS NULL
                           ELSE NOT xm_open(x.id) AND NOT has_link('allowed_for', x.id, r.id) END;

-- XL-174 every journey ends in a stated outcome on a screen or notification
CREATE OR REPLACE VIEW v_r_xl_174 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-174'::text,
       CASE WHEN NOT xm_answered(j.id, 'journey.success_outcome') THEN format('journey "%s" has no success_outcome', j.name)
            ELSE format('journey "%s" ends on an action, not a screen or notification', j.name) END
FROM plan_node j WHERE j.node_type_id = 'journey'
  AND (NOT xm_answered(j.id, 'journey.success_outcome')
       OR EXISTS (SELECT 1 FROM plan_link st JOIN plan_node x ON x.id = st.to_node WHERE st.from_node = j.id AND st.link_type_id = 'step'
                  AND st.seq = (SELECT max(seq) FROM plan_link WHERE from_node = j.id AND link_type_id = 'step') AND x.node_type_id = 'action'));

-- XL-176 every human role has a journey
CREATE OR REPLACE VIEW v_r_xl_176 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'XL-176'::text, format('role "%s" performs no journey', r.name)
FROM plan_node r WHERE r.node_type_id = 'user_role' AND coalesce(sv_text(r.id, 'user_role.kind'), '') NOT IN ('api_client', 'service_account', 'system_bot', 'federated_remote_actor')
  AND NOT has_in_link('performed_by', r.id);

-- XL-177 every screen appears in a journey
CREATE OR REPLACE VIEW v_r_xl_177 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-177'::text, format('screen "%s" is in no journey', s.name)
FROM plan_node s WHERE s.node_type_id = 'screen' AND NOT s.not_needed
  AND NOT EXISTS (SELECT 1 FROM plan_link st WHERE st.link_type_id = 'step' AND st.to_node = s.id);

-- XL-178 journeys that write have an unhappy path
CREATE OR REPLACE VIEW v_r_xl_178 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-178'::text, format('journey "%s" writes data but has no unhappy-path variant', j.name)
FROM plan_node j WHERE j.node_type_id = 'journey' AND coalesce(sv_text(j.id, 'journey.path_type'), 'happy') <> 'unhappy'
  AND EXISTS (SELECT 1 FROM plan_link st WHERE st.from_node = j.id AND st.link_type_id = 'step'
              AND (has_link('writes', st.to_node)
                   OR EXISTS (SELECT 1 FROM plan_link c WHERE c.from_node = st.to_node AND c.link_type_id = 'calls' AND has_link('writes', c.to_node))))
  AND NOT EXISTS (SELECT 1 FROM plan_node u WHERE u.plan_id = j.plan_id AND u.node_type_id = 'journey' AND sv_text(u.id, 'journey.path_type') = 'unhappy'
                  AND j.id IN (SELECT xm_refs(u.plan_id, sv(u.id, 'journey.variant_of'))));

-- XL-179 every journey is walked by an e2e or manual check
CREATE OR REPLACE VIEW v_r_xl_179 (plan_id, node_id, rule_id, message) AS
SELECT j.plan_id, j.id, 'XL-179'::text, format('journey "%s" is verified by no e2e or manual check', j.name)
FROM plan_node j WHERE j.node_type_id = 'journey'
  AND NOT EXISTS (SELECT 1 FROM plan_link v WHERE v.to_node = j.id AND v.link_type_id = 'verifies' AND xm_check_kind(v.from_node) IN ('e2e', 'manual'));

-- XL-180 a journey is walkable once its milestones are done
CREATE OR REPLACE VIEW v_r_xl_180 (plan_id, node_id, rule_id, message) AS
WITH jm AS (
  SELECT DISTINCT v.to_node j, c.id c, m.id m FROM plan_link v JOIN plan_node c ON c.id = v.from_node AND c.node_type_id = 'check'
  JOIN plan_node m ON m.node_type_id = 'milestone' AND (m.id = c.parent_id OR has_link('verifies', c.id, m.id))
  WHERE v.link_type_id = 'verifies')
SELECT DISTINCT j.plan_id, j.id, 'XL-180'::text, format('journey "%s" is walked in milestone "%s" but step "%s" is built later (milestone "%s")', j.name, m.name, x.name, d.name)
FROM jm JOIN plan_node j ON j.id = jm.j AND j.node_type_id = 'journey' JOIN plan_node m ON m.id = jm.m
JOIN plan_link st ON st.from_node = j.id AND st.link_type_id = 'step' JOIN plan_node x ON x.id = st.to_node
JOIN plan_link dl ON dl.to_node = x.id AND dl.link_type_id = 'delivers' JOIN plan_node d ON d.id = dl.from_node
WHERE NOT xm_dep_eq(m.id, d.id);

-- XL-181 P1 journeys ship in the first slice
CREATE OR REPLACE VIEW v_r_xl_181 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT j.plan_id, j.id, 'XL-181'::text, format('P1 journey "%s" has step "%s" delivered by milestone "%s", which is not setup, foundational or P1', j.name, x.name, m.name)
FROM plan_node j JOIN plan_link st ON st.from_node = j.id AND st.link_type_id = 'step' JOIN plan_node x ON x.id = st.to_node
JOIN plan_link dl ON dl.to_node = x.id AND dl.link_type_id = 'delivers' JOIN plan_node m ON m.id = dl.from_node
WHERE j.node_type_id = 'journey' AND sv_text(j.id, 'journey.priority') = 'p1'
  AND coalesce(sv_text(m.id, 'milestone.phase'), '') NOT IN ('setup', 'foundational')
  AND sv_text(m.id, 'milestone.story_priority') IS DISTINCT FROM 'P1';

-- union of every view in this file
CREATE OR REPLACE VIEW v_xl_more_all AS
          SELECT * FROM v_r_xl_g1_003
UNION ALL SELECT * FROM v_r_xl_g1_006
UNION ALL SELECT * FROM v_r_xl_g1_007
UNION ALL SELECT * FROM v_r_xl_g1_008
UNION ALL SELECT * FROM v_r_xl_g1_009
UNION ALL SELECT * FROM v_r_xl_g1_010
UNION ALL SELECT * FROM v_r_xl_g1_011
UNION ALL SELECT * FROM v_r_xl_g1_012
UNION ALL SELECT * FROM v_r_xl_g1_013
UNION ALL SELECT * FROM v_r_xl_g1_014
UNION ALL SELECT * FROM v_r_xl_g1_017
UNION ALL SELECT * FROM v_r_xl_g1_018
UNION ALL SELECT * FROM v_r_xl_g1_019
UNION ALL SELECT * FROM v_r_xl_g1_020
UNION ALL SELECT * FROM v_r_xl_g1_021
UNION ALL SELECT * FROM v_r_xl_g1_022
UNION ALL SELECT * FROM v_r_xl_g1_023
UNION ALL SELECT * FROM v_r_xl_data_001
UNION ALL SELECT * FROM v_r_xl_data_002
UNION ALL SELECT * FROM v_r_xl_data_003
UNION ALL SELECT * FROM v_r_xl_data_013
UNION ALL SELECT * FROM v_r_xl_data_014
UNION ALL SELECT * FROM v_r_xl_080
UNION ALL SELECT * FROM v_r_xl_081
UNION ALL SELECT * FROM v_r_xl_084
UNION ALL SELECT * FROM v_r_xl_086
UNION ALL SELECT * FROM v_r_xl_089
UNION ALL SELECT * FROM v_r_xl_090
UNION ALL SELECT * FROM v_r_xl_092
UNION ALL SELECT * FROM v_r_xl_093
UNION ALL SELECT * FROM v_r_xl_094
UNION ALL SELECT * FROM v_r_xl_096
UNION ALL SELECT * FROM v_r_xl_122
UNION ALL SELECT * FROM v_r_xl_123
UNION ALL SELECT * FROM v_r_r2_a_010
UNION ALL SELECT * FROM v_r_r2_a_002
UNION ALL SELECT * FROM v_r_r2_a_005
UNION ALL SELECT * FROM v_r_r2_c_xl_002
UNION ALL SELECT * FROM v_r_xl_047
UNION ALL SELECT * FROM v_r_xl_054
UNION ALL SELECT * FROM v_r_xl_062
UNION ALL SELECT * FROM v_r_xl_063
UNION ALL SELECT * FROM v_r_xl_065
UNION ALL SELECT * FROM v_r_xl_066
UNION ALL SELECT * FROM v_r_xl_067
UNION ALL SELECT * FROM v_r_xl_068
UNION ALL SELECT * FROM v_r_xl_069
UNION ALL SELECT * FROM v_r_xl_070
UNION ALL SELECT * FROM v_r_xl_071
UNION ALL SELECT * FROM v_r_xl_072
UNION ALL SELECT * FROM v_r_xl_073
UNION ALL SELECT * FROM v_r_xl_074
UNION ALL SELECT * FROM v_r_r1_g2_xl_006
UNION ALL SELECT * FROM v_r_r1_g2_xl_007
UNION ALL SELECT * FROM v_r_r1_g2_xl_009
UNION ALL SELECT * FROM v_r_r1_g2_xl_010
UNION ALL SELECT * FROM v_r_r1_g3_107
UNION ALL SELECT * FROM v_r_xl_job_003
UNION ALL SELECT * FROM v_r_xl_114
UNION ALL SELECT * FROM v_r_xl_115
UNION ALL SELECT * FROM v_r_xl_121
UNION ALL SELECT * FROM v_r_r1_g3_105
UNION ALL SELECT * FROM v_r_r2_c_xl_004
UNION ALL SELECT * FROM v_r_xl_int_002
UNION ALL SELECT * FROM v_r_xl_int_004
UNION ALL SELECT * FROM v_r_xl_103
UNION ALL SELECT * FROM v_r_xl_104
UNION ALL SELECT * FROM v_r_xl_105
UNION ALL SELECT * FROM v_r_r2_b_xl_011
UNION ALL SELECT * FROM v_r_xl_g5_005
UNION ALL SELECT * FROM v_r_xl_g5_004
UNION ALL SELECT * FROM v_r_xl_116
UNION ALL SELECT * FROM v_r_xl_117
UNION ALL SELECT * FROM v_r_xl_118
UNION ALL SELECT * FROM v_r_xl_119
UNION ALL SELECT * FROM v_r_xl_120
UNION ALL SELECT * FROM v_r_xl_124
UNION ALL SELECT * FROM v_r_xl_125
UNION ALL SELECT * FROM v_r_xl_127
UNION ALL SELECT * FROM v_r_r1_g3_101
UNION ALL SELECT * FROM v_r_r1_g3_104
UNION ALL SELECT * FROM v_r_r1_g3_106
UNION ALL SELECT * FROM v_r_r1_g2_xl_012
UNION ALL SELECT * FROM v_r_r1_g6_114
UNION ALL SELECT * FROM v_r_r1_g6_112
UNION ALL SELECT * FROM v_r_r1_g6_113
UNION ALL SELECT * FROM v_r_r1_g3_102
UNION ALL SELECT * FROM v_r_r1_g3_103
UNION ALL SELECT * FROM v_r_r1_g6_115
UNION ALL SELECT * FROM v_r_r1_g6_116
UNION ALL SELECT * FROM v_r_r1_g6_117
UNION ALL SELECT * FROM v_r_r1_g6_121
UNION ALL SELECT * FROM v_r_r1_g6_122
UNION ALL SELECT * FROM v_r_r1_g6_125
UNION ALL SELECT * FROM v_r_r1_g6_101
UNION ALL SELECT * FROM v_r_r1_g6_102
UNION ALL SELECT * FROM v_r_r1_g6_103
UNION ALL SELECT * FROM v_r_r1_g6_104
UNION ALL SELECT * FROM v_r_r1_g6_105
UNION ALL SELECT * FROM v_r_r1_g6_106
UNION ALL SELECT * FROM v_r_r1_g6_107
UNION ALL SELECT * FROM v_r_r1_g6_108
UNION ALL SELECT * FROM v_r_r1_g6_109
UNION ALL SELECT * FROM v_r_r1_g6_110
UNION ALL SELECT * FROM v_r_r1_g6_111
UNION ALL SELECT * FROM v_r_r1_g6_119
UNION ALL SELECT * FROM v_r_r1_g6_120
UNION ALL SELECT * FROM v_r_r1_g6_118
UNION ALL SELECT * FROM v_r_r1_g6_123
UNION ALL SELECT * FROM v_r_r1_g6_124
UNION ALL SELECT * FROM v_r_r1_g6_126
UNION ALL SELECT * FROM v_r_r1_g6_127
UNION ALL SELECT * FROM v_r_r1_g2_xl_004
UNION ALL SELECT * FROM v_r_r1_g2_xl_005
UNION ALL SELECT * FROM v_r_r1_g2_xl_011
UNION ALL SELECT * FROM v_r_xl_r1_g1_010
UNION ALL SELECT * FROM v_r_xl_r1_g1_011
UNION ALL SELECT * FROM v_r_xl_r1_g1_012
UNION ALL SELECT * FROM v_r_xl_r1_g4_002
UNION ALL SELECT * FROM v_r_xl_r1_g5_001
UNION ALL SELECT * FROM v_r_xl_r1_g5_002
UNION ALL SELECT * FROM v_r_xl_041
UNION ALL SELECT * FROM v_r_xl_045
UNION ALL SELECT * FROM v_r_xl_049
UNION ALL SELECT * FROM v_r_xl_050
UNION ALL SELECT * FROM v_r_xl_051
UNION ALL SELECT * FROM v_r_xl_052
UNION ALL SELECT * FROM v_r_xl_053
UNION ALL SELECT * FROM v_r_xl_150
UNION ALL SELECT * FROM v_r_xl_r1_g1_003
UNION ALL SELECT * FROM v_r_xl_005
UNION ALL SELECT * FROM v_r_xl_007
UNION ALL SELECT * FROM v_r_xl_008
UNION ALL SELECT * FROM v_r_xl_009
UNION ALL SELECT * FROM v_r_xl_010
UNION ALL SELECT * FROM v_r_xl_012
UNION ALL SELECT * FROM v_r_xl_021
UNION ALL SELECT * FROM v_r_xl_022
UNION ALL SELECT * FROM v_r_xl_024
UNION ALL SELECT * FROM v_r_xl_025
UNION ALL SELECT * FROM v_r_xl_029
UNION ALL SELECT * FROM v_r_xl_ops_001
UNION ALL SELECT * FROM v_r_xl_ops_002
UNION ALL SELECT * FROM v_r_xl_ops_003
UNION ALL SELECT * FROM v_r_xl_ops_004
UNION ALL SELECT * FROM v_r_xl_ops_005
UNION ALL SELECT * FROM v_r_xl_ops_006
UNION ALL SELECT * FROM v_r_xl_ops_008
UNION ALL SELECT * FROM v_r_xl_ops_009
UNION ALL SELECT * FROM v_r_xl_ops_010
UNION ALL SELECT * FROM v_r_xl_ops_011
UNION ALL SELECT * FROM v_r_xl_g5_003
UNION ALL SELECT * FROM v_r_xl_g5_006
UNION ALL SELECT * FROM v_r_xl_g5_007
UNION ALL SELECT * FROM v_r_xl_g5_008
UNION ALL SELECT * FROM v_r_xl_g5_009
UNION ALL SELECT * FROM v_r_xl_154
UNION ALL SELECT * FROM v_r_r2_a_001
UNION ALL SELECT * FROM v_r_r2_c_xl_003
UNION ALL SELECT * FROM v_r_r2_b_xl_001
UNION ALL SELECT * FROM v_r_r2_b_xl_002
UNION ALL SELECT * FROM v_r_r2_b_xl_003
UNION ALL SELECT * FROM v_r_r2_b_xl_004
UNION ALL SELECT * FROM v_r_r2_b_xl_005
UNION ALL SELECT * FROM v_r_r2_b_xl_006
UNION ALL SELECT * FROM v_r_r2_b_xl_007
UNION ALL SELECT * FROM v_r_r2_b_xl_008
UNION ALL SELECT * FROM v_r_r2_b_xl_009
UNION ALL SELECT * FROM v_r_r2_b_xl_010
UNION ALL SELECT * FROM v_r_r2_c_xl_001
UNION ALL SELECT * FROM v_r_xl_110
UNION ALL SELECT * FROM v_r_xl_111
UNION ALL SELECT * FROM v_r_xl_175
UNION ALL SELECT * FROM v_r_xl_131
UNION ALL SELECT * FROM v_r_xl_134
UNION ALL SELECT * FROM v_r_xl_136
UNION ALL SELECT * FROM v_r_xl_138
UNION ALL SELECT * FROM v_r_xl_139
UNION ALL SELECT * FROM v_r_xl_140
UNION ALL SELECT * FROM v_r_xl_141
UNION ALL SELECT * FROM v_r_xl_142
UNION ALL SELECT * FROM v_r_xl_143
UNION ALL SELECT * FROM v_r_xl_145
UNION ALL SELECT * FROM v_r_xl_147
UNION ALL SELECT * FROM v_r_xl_148
UNION ALL SELECT * FROM v_r_xl_151
UNION ALL SELECT * FROM v_r_xl_152
UNION ALL SELECT * FROM v_r_xl_153
UNION ALL SELECT * FROM v_r_xl_155
UNION ALL SELECT * FROM v_r_xl_156
UNION ALL SELECT * FROM v_r_xl_157
UNION ALL SELECT * FROM v_r_r2_a_004
UNION ALL SELECT * FROM v_r_xl_171
UNION ALL SELECT * FROM v_r_xl_173
UNION ALL SELECT * FROM v_r_xl_174
UNION ALL SELECT * FROM v_r_xl_176
UNION ALL SELECT * FROM v_r_xl_177
UNION ALL SELECT * FROM v_r_xl_178
UNION ALL SELECT * FROM v_r_xl_179
UNION ALL SELECT * FROM v_r_xl_180
UNION ALL SELECT * FROM v_r_xl_181;
COMMIT;
