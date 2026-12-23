-- onplan cross-link checks as SQL views (graph rules that need no condition evaluator).
-- Each view returns (plan_id, node_id, rule_id, message). v_xl_all unions them.
-- Rules that depend on slot conditions (XL-020 applicable slots filled, XL-027 companions satisfied)
-- run in the engine (build/tools/check_plan.py), which evaluates applies_when ASTs.
BEGIN;
SET search_path TO onplan_catalog, public;

-- helper: filled slot value or NULL
CREATE OR REPLACE FUNCTION sv(n bigint, s text) RETURNS jsonb LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT value FROM plan_slot_value WHERE plan_node_id = n AND slot_id = s AND status = 'filled'
$$;
CREATE OR REPLACE FUNCTION sv_text(n bigint, s text) RETURNS text LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT value #>> '{}' FROM plan_slot_value WHERE plan_node_id = n AND slot_id = s AND status = 'filled'
$$;
CREATE OR REPLACE FUNCTION has_link(lt text, f bigint, t bigint DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM plan_link WHERE link_type_id = lt AND from_node = f AND (t IS NULL OR to_node = t))
$$;
CREATE OR REPLACE FUNCTION has_in_link(lt text, t bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = onplan_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM plan_link WHERE link_type_id = lt AND to_node = t)
$$;

-- XL-001 exactly one product root
CREATE OR REPLACE VIEW v_xl_001 (plan_id, node_id, rule_id, message) AS
SELECT p.id plan_id, NULL::bigint node_id, 'XL-001'::text rule_id,
       format('plan has %s product nodes, needs exactly 1', count(n.id)) message
FROM plan p LEFT JOIN plan_node n ON n.plan_id = p.id AND n.node_type_id = 'product'
GROUP BY p.id HAVING count(n.id) <> 1;

-- XL-002 every non-root node has a parent (and the root has none)
CREATE OR REPLACE VIEW v_xl_002 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id node_id, 'XL-002', format('%s "%s" has no parent in the tree', node_type_id, name)
FROM plan_node WHERE parent_id IS NULL AND node_type_id <> 'product'
UNION ALL
SELECT plan_id, id, 'XL-002', 'product root must not have a parent' FROM plan_node WHERE parent_id IS NOT NULL AND node_type_id = 'product';

-- XL-003 containment has no cycles
CREATE OR REPLACE VIEW v_xl_003 (plan_id, node_id, rule_id, message) AS
WITH RECURSIVE walk(start_id, cur, depth, plan_id) AS (
  SELECT id, parent_id, 1, plan_id FROM plan_node WHERE parent_id IS NOT NULL
  UNION ALL
  SELECT w.start_id, n.parent_id, w.depth + 1, w.plan_id FROM walk w JOIN plan_node n ON n.id = w.cur
  WHERE w.cur IS NOT NULL AND w.cur <> w.start_id AND w.depth < 1000)
SELECT DISTINCT plan_id, start_id, 'XL-003', 'node is its own ancestor (containment cycle)' FROM walk WHERE cur = start_id;

-- XL-011 every references link targets an entity (type trigger enforces type; this catches fields with none)
CREATE OR REPLACE VIEW v_xl_011 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-011', format('field "%s" is a reference type but has no references link', n.name)
FROM plan_node n WHERE n.node_type_id = 'data_field' AND sv_text(n.id, 'data_field.type') = 'reference'
  AND NOT has_link('references', n.id);

-- XL-028 each always-on app-wide area present (or marked not needed)
CREATE OR REPLACE VIEW v_xl_028 (plan_id, node_id, rule_id, message) AS
SELECT p.id, NULL::bigint, 'XL-028', format('app-wide area %s is missing (add it or mark it not needed)', t.id)
FROM plan p CROSS JOIN node_type t
WHERE t.scope = 'singleton' AND t.id LIKE 'area\_%' AND t.applies_when IS NULL
  AND NOT EXISTS (SELECT 1 FROM plan_node n WHERE n.plan_id = p.id AND n.node_type_id = t.id);

-- XL-040 every screen reachable from an entry screen
CREATE OR REPLACE VIEW v_xl_040 (plan_id, node_id, rule_id, message) AS
WITH RECURSIVE reach(plan_id, id) AS (
  SELECT plan_id, id FROM plan_node WHERE node_type_id = 'screen'
    AND (sv_text(id, 'screen.is_entry') = 'true' OR coalesce(sv_text(id, 'screen.entry_kind'), 'not_entry') <> 'not_entry'
         OR has_in_link('entry_point', id))
  UNION
  SELECT r.plan_id, l.to_node FROM reach r JOIN plan_link l ON l.from_node = r.id AND l.link_type_id = 'navigates_to')
SELECT n.plan_id, n.id, 'XL-040', format('screen "%s" cannot be reached from any entry screen', n.name)
FROM plan_node n WHERE n.node_type_id = 'screen' AND NOT n.not_needed
  AND NOT EXISTS (SELECT 1 FROM reach r WHERE r.id = n.id);

-- XL-042 no dead-end screens
CREATE OR REPLACE VIEW v_xl_042 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-042', format('screen "%s" has no way out (no navigates_to) and is not marked terminal', name)
FROM plan_node n WHERE node_type_id = 'screen' AND NOT not_needed
  AND NOT has_link('navigates_to', id) AND coalesce(sv_text(id, 'screen.is_terminal'), 'false') <> 'true';

-- XL-043 every human role can reach at least one screen
CREATE OR REPLACE VIEW v_xl_043 (plan_id, node_id, rule_id, message) AS
SELECT r.plan_id, r.id, 'XL-043', format('role "%s" is allowed on no screen', r.name)
FROM plan_node r WHERE r.node_type_id = 'user_role'
  AND coalesce(sv_text(r.id, 'user_role.kind'), '') NOT IN ('api_client', 'service_account')
  AND NOT EXISTS (SELECT 1 FROM plan_link l JOIN plan_node s ON s.id = l.from_node
                  WHERE l.link_type_id = 'allowed_for' AND l.to_node = r.id AND s.node_type_id = 'screen');

-- XL-044 every screen says who may see it
CREATE OR REPLACE VIEW v_xl_044 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-044', format('screen "%s" has no allowed_for role and is not public', name)
FROM plan_node WHERE node_type_id = 'screen' AND NOT has_link('allowed_for', id)
  AND coalesce(sv_text(id, 'screen.auth_requirement'), '') <> 'public';

-- XL-046 screens calling a write action share a role with it
CREATE OR REPLACE VIEW v_xl_046 (plan_id, node_id, rule_id, message) AS
SELECT s.plan_id, s.id, 'XL-046', format('screen "%s" calls write action "%s" but no role is allowed on both', s.name, a.name)
FROM plan_link c JOIN plan_node s ON s.id = c.from_node AND s.node_type_id = 'screen'
JOIN plan_node a ON a.id = c.to_node
WHERE c.link_type_id = 'calls' AND sv_text(a.id, 'action.operation') IN ('create','update','delete','upload','import','command')
  AND sv_text(a.id, 'action.authentication') IS DISTINCT FROM 'none_public'
  AND NOT EXISTS (SELECT 1 FROM plan_link x JOIN plan_link y ON x.to_node = y.to_node
                  WHERE x.link_type_id = 'allowed_for' AND y.link_type_id = 'allowed_for' AND x.from_node = s.id AND y.from_node = a.id);

-- XL-048 every list screen has an empty state
CREATE OR REPLACE VIEW v_xl_048 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-048', format('list screen "%s" has no empty state', name)
FROM plan_node WHERE node_type_id = 'screen'
  AND (sv_text(id, 'screen.kind') IN ('list','search_results','dashboard','report') OR sv_text(id, 'screen.shows_collection') = 'true')
  AND NOT EXISTS (SELECT 1 FROM plan_slot_value v WHERE v.plan_node_id = id AND v.slot_id = 'screen.empty_state' AND v.status IN ('filled','not_needed'));

-- XL-060 every action says who may run it
CREATE OR REPLACE VIEW v_xl_060 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-060', format('action "%s" has no allowed_for role and no public reason', name)
FROM plan_node WHERE node_type_id = 'action' AND NOT has_link('allowed_for', id)
  AND NOT (sv_text(id, 'action.authentication') IN ('none_public','webhook_signature') AND sv_text(id, 'action.public_reason') IS NOT NULL);

-- XL-061 every action has a caller
CREATE OR REPLACE VIEW v_xl_061 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-061', format('action "%s" is called by nothing (no screen, job, integration or external API exposure)', name)
FROM plan_node a WHERE node_type_id = 'action' AND NOT has_in_link('calls', id) AND NOT has_in_link('exposes_tool', id)
  AND coalesce(sv_text(id, 'action.kind'), '') NOT IN ('inbound_webhook', 'cli_command')
  AND coalesce(sv_text(id, 'action.exposure'), '') NOT IN ('public_api', 'partner_api');

-- XL-064 money and order writes are idempotent
CREATE OR REPLACE VIEW v_xl_064 (plan_id, node_id, rule_id, message) AS
SELECT DISTINCT a.plan_id, a.id, 'XL-064', format('action "%s" writes money/orders without an idempotency decision', a.name)
FROM plan_node a JOIN plan_link w ON w.from_node = a.id AND w.link_type_id = 'writes'
JOIN plan_node f ON f.id = w.to_node
WHERE a.node_type_id = 'action'
  AND (sv_text(f.id, 'data_field.type') = 'money' OR sv_text(f.id, 'data_field.limited_counter') = 'true'
       OR EXISTS (SELECT 1 FROM plan_node c WHERE c.parent_id = f.id AND (sv_text(c.id, 'data_field.type') = 'money' OR sv_text(c.id, 'data_field.limited_counter') = 'true')))
  AND coalesce(sv_text(a.id, 'action.idempotency'), 'not_idempotent_documented') = 'not_idempotent_documented';

-- XL-082 every field gets its value from somewhere
CREATE OR REPLACE VIEW v_xl_082 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-082', format('field "%s" is written by no action or job and is not computed/seeded', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field'
  AND NOT EXISTS (SELECT 1 FROM plan_link w WHERE w.link_type_id = 'writes' AND (w.to_node = f.id OR w.to_node = f.parent_id))
  AND coalesce(sv_text(f.id, 'data_field.type'), '') <> 'computed'
  AND coalesce(sv_text(f.id, 'data_field.write_mode'), '') <> 'server_only'
  AND sv(f.id, 'data_field.calculation') IS NULL AND sv(f.id, 'data_field.default_value') IS NULL;

-- XL-083 every field is used somewhere
CREATE OR REPLACE VIEW v_xl_083 (plan_id, node_id, rule_id, message) AS
SELECT f.plan_id, f.id, 'XL-083', format('field "%s" is never read or shown', f.name)
FROM plan_node f WHERE f.node_type_id = 'data_field'
  AND NOT EXISTS (SELECT 1 FROM plan_link r WHERE r.link_type_id IN ('reads','shows','exports') AND (r.to_node = f.id OR r.to_node = f.parent_id));

-- XL-085 every entity has an owner or is global
CREATE OR REPLACE VIEW v_xl_085 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-085', format('entity "%s" has no owner and is not marked system-owned/public', name)
FROM plan_node e WHERE node_type_id = 'data_entity' AND NOT has_link('owned_by', id)
  AND coalesce(sv_text(id, 'data_entity.ownership_model'), '') NOT IN ('system_owned', 'public_reference');

-- XL-087 / XL-088 personal data included in export and covered by erasure
CREATE OR REPLACE VIEW v_xl_087 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-087', format('entity "%s" holds personal data but is not in the user export', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity'
  AND (sv_text(e.id, 'data_entity.contains_personal_data') = 'true'
       OR EXISTS (SELECT 1 FROM plan_node f WHERE f.parent_id = e.id AND coalesce(sv_text(f.id, 'data_field.personal_data'), 'none') <> 'none'))
  AND sv_text(e.id, 'data_entity.included_in_user_export') IS DISTINCT FROM 'true' AND NOT has_in_link('exports', e.id);
CREATE OR REPLACE VIEW v_xl_088 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-088', format('entity "%s" holds personal data but has no erasure rule', e.name)
FROM plan_node e WHERE e.node_type_id = 'data_entity'
  AND (sv_text(e.id, 'data_entity.contains_personal_data') = 'true'
       OR EXISTS (SELECT 1 FROM plan_node f WHERE f.parent_id = e.id AND coalesce(sv_text(f.id, 'data_field.personal_data'), 'none') <> 'none'))
  AND sv_text(e.id, 'data_entity.erasure_on_account_deletion') IS NULL AND NOT has_in_link('erases', e.id);

-- XL-095 personal-data flag matches the fields
CREATE OR REPLACE VIEW v_xl_095 (plan_id, node_id, rule_id, message) AS
SELECT e.plan_id, e.id, 'XL-095', format('entity "%s" says no personal data but field "%s" is personal', e.name, f.name)
FROM plan_node e JOIN plan_node f ON f.parent_id = e.id AND f.node_type_id = 'data_field'
WHERE e.node_type_id = 'data_entity' AND sv_text(e.id, 'data_entity.contains_personal_data') = 'false'
  AND coalesce(sv_text(f.id, 'data_field.personal_data'), 'none') <> 'none';

-- XL-100 every notification is sent by something
CREATE OR REPLACE VIEW v_xl_100 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-100', format('notification "%s" is sent by no action or job', name)
FROM plan_node WHERE node_type_id = 'notification' AND NOT has_in_link('sends', id) AND NOT has_in_link('triggers', id);

-- XL-101 every notification links to a screen or says why not
CREATE OR REPLACE VIEW v_xl_101 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-101', format('notification "%s" links to no screen', name)
FROM plan_node n WHERE node_type_id = 'notification' AND NOT has_link('links_to', id)
  AND NOT EXISTS (SELECT 1 FROM plan_slot_value v WHERE v.plan_node_id = n.id AND v.slot_id = 'notification.links_to' AND v.status = 'not_needed');

-- XL-102 notification target screen accepts the recipient role
CREATE OR REPLACE VIEW v_xl_102 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-102', format('notification "%s" goes to role "%s" but its landing screen "%s" does not allow that role', n.name, r.name, s.name)
FROM plan_link lt JOIN plan_node n ON n.id = lt.from_node JOIN plan_node s ON s.id = lt.to_node
JOIN plan_link ad ON ad.from_node = n.id AND ad.link_type_id = 'addressed_to' JOIN plan_node r ON r.id = ad.to_node
WHERE lt.link_type_id = 'links_to' AND coalesce(sv_text(s.id, 'screen.auth_requirement'), '') <> 'public'
  AND NOT has_link('allowed_for', s.id, r.id);

-- XL-112 every integration is used
CREATE OR REPLACE VIEW v_xl_112 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-112', format('integration "%s" is used by nothing', name)
FROM plan_node WHERE node_type_id = 'integration' AND NOT has_in_link('uses', id) AND NOT has_in_link('delivered_by', id) AND NOT has_link('calls', id);

-- XL-113 every background job has a trigger
CREATE OR REPLACE VIEW v_xl_113 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-113', format('job "%s" has no trigger', name)
FROM plan_node WHERE node_type_id = 'background_job' AND sv_text(id, 'background_job.trigger_type') IS NULL AND NOT has_in_link('triggers', id);

-- XL-130 every design node is delivered by a milestone
CREATE OR REPLACE VIEW v_xl_130 (plan_id, node_id, rule_id, message) AS
SELECT n.plan_id, n.id, 'XL-130', format('%s "%s" is delivered by no milestone', n.node_type_id, n.name)
FROM plan_node n JOIN node_type t ON t.id = n.node_type_id
WHERE t.layer = 'design' AND NOT n.not_needed AND n.node_type_id <> 'data_field' AND NOT has_in_link('delivers', n.id);

-- XL-132 / XL-133 milestone delivers something and has a check
CREATE OR REPLACE VIEW v_xl_132 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-132', format('milestone "%s" delivers nothing', name) FROM plan_node WHERE node_type_id = 'milestone' AND NOT has_link('delivers', id);
CREATE OR REPLACE VIEW v_xl_133 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-133', format('milestone "%s" has no check', name) FROM plan_node WHERE node_type_id = 'milestone' AND NOT has_in_link('verifies', id);

-- XL-135 every check verifies something
CREATE OR REPLACE VIEW v_xl_135 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-135', format('check "%s" verifies nothing', name) FROM plan_node WHERE node_type_id = 'check' AND NOT has_link('verifies', id);

-- XL-137 milestone dependencies are acyclic
CREATE OR REPLACE VIEW v_xl_137 (plan_id, node_id, rule_id, message) AS
WITH RECURSIVE dep(start_id, cur, depth) AS (
  SELECT from_node, to_node, 1 FROM plan_link WHERE link_type_id = 'depends_on'
  UNION ALL
  SELECT d.start_id, l.to_node, d.depth + 1 FROM dep d JOIN plan_link l ON l.from_node = d.cur AND l.link_type_id = 'depends_on'
  WHERE d.cur <> d.start_id AND d.depth < 500)
SELECT DISTINCT n.plan_id, d.start_id, 'XL-137', format('"%s" depends on itself through a cycle', n.name)
FROM dep d JOIN plan_node n ON n.id = d.start_id WHERE d.cur = d.start_id;

-- XL-170 every journey has a role and at least two steps
CREATE OR REPLACE VIEW v_xl_170 (plan_id, node_id, rule_id, message) AS
SELECT plan_id, id, 'XL-170', format('journey "%s" needs a performing role and at least two steps', name)
FROM plan_node j WHERE node_type_id = 'journey'
  AND (NOT has_link('performed_by', id) OR (SELECT count(*) FROM plan_link WHERE link_type_id = 'step' AND from_node = j.id) < 2);

-- XL-172 consecutive journey steps are connected (screen->screen navigates, screen->action calls)
CREATE OR REPLACE VIEW v_xl_172 (plan_id, node_id, rule_id, message) AS
SELECT a.plan_id, j.id, 'XL-172', format('journey "%s": step %s ("%s") does not lead to step %s ("%s")', j.name, a.seq, x.name, b.seq, y.name)
FROM plan_link a JOIN plan_link b ON b.from_node = a.from_node AND b.link_type_id = 'step' AND b.seq = a.seq + 1
JOIN plan_node j ON j.id = a.from_node JOIN plan_node x ON x.id = a.to_node JOIN plan_node y ON y.id = b.to_node
WHERE a.link_type_id = 'step'
  AND NOT (has_link('navigates_to', x.id, y.id) OR has_link('calls', x.id, y.id)
           OR (x.node_type_id = 'action' AND EXISTS (SELECT 1 FROM plan_link c WHERE c.link_type_id = 'calls' AND c.to_node = x.id AND has_link('navigates_to', c.from_node, y.id)))
           OR (x.node_type_id = 'action' AND y.node_type_id = 'notification' AND has_link('sends', x.id, y.id))
           OR (x.node_type_id = 'notification' AND has_link('links_to', x.id, y.id)));

CREATE OR REPLACE VIEW v_xl_all AS
          SELECT * FROM v_xl_001 UNION ALL SELECT * FROM v_xl_002 UNION ALL SELECT * FROM v_xl_003
UNION ALL SELECT * FROM v_xl_011 UNION ALL SELECT * FROM v_xl_028 UNION ALL SELECT * FROM v_xl_040
UNION ALL SELECT * FROM v_xl_042 UNION ALL SELECT * FROM v_xl_043 UNION ALL SELECT * FROM v_xl_044
UNION ALL SELECT * FROM v_xl_046 UNION ALL SELECT * FROM v_xl_048 UNION ALL SELECT * FROM v_xl_060
UNION ALL SELECT * FROM v_xl_061 UNION ALL SELECT * FROM v_xl_064 UNION ALL SELECT * FROM v_xl_082
UNION ALL SELECT * FROM v_xl_083 UNION ALL SELECT * FROM v_xl_085 UNION ALL SELECT * FROM v_xl_087
UNION ALL SELECT * FROM v_xl_088 UNION ALL SELECT * FROM v_xl_095 UNION ALL SELECT * FROM v_xl_100
UNION ALL SELECT * FROM v_xl_101 UNION ALL SELECT * FROM v_xl_102 UNION ALL SELECT * FROM v_xl_112
UNION ALL SELECT * FROM v_xl_113 UNION ALL SELECT * FROM v_xl_130 UNION ALL SELECT * FROM v_xl_132
UNION ALL SELECT * FROM v_xl_133 UNION ALL SELECT * FROM v_xl_135 UNION ALL SELECT * FROM v_xl_137
UNION ALL SELECT * FROM v_xl_170 UNION ALL SELECT * FROM v_xl_172;
COMMIT;
