"""Rebuild-test engine: runs onplan companion rules to a fixpoint over a seed plan.
Usage: python3 -I engine.py <build_dir> <plans_module_dir> <out_yaml> [app ...]"""
import sys, os, json, importlib.util, collections
import yaml

B = sys.argv[1]
sys.path.insert(0, os.path.join(B, "tools"))
import cond  # noqa: E402

M = json.load(open(os.path.join(B, "out", "merged.json")))
R = M["companion_rules"]
NT = {n["id"]: n for n in M["node_types"]}
AREAS = [n["id"] for n in M["node_types"] if n["id"].startswith("area_")]


class Plan:
    def __init__(self, app):
        self.app = app
        self.nodes = []
        self.links = []
        self.gaps = []
        self.triggers = {}

    def find(self, t, name):
        for n in self.nodes:
            if n["type"] == t and n["name"] == name:
                return n
        return None

    def add(self, t, name, kind=None, src="one_liner", by=None, **values):
        n = self.find(t, name)
        if n:
            if by:
                n.setdefault("implied_by", []).append(by)
            n["values"].update(values)
            return n
        n = {"id": f"{t}:{name}", "type": t, "name": name, "kind": kind, "values": dict(values),
             "src": src, "implied_by": [by] if by else []}
        if t == "user_role" and kind:
            n["values"]["kind"] = kind
        self.nodes.append(n)
        return n

    # convenience
    def product(self, **v):
        self.triggers = v
        return self.add("product", self.app, src="one_liner", **v)

    def feat(self, name, kind, src="one_liner", **v):
        return self.add("feature", name, kind, src, **v)

    def role(self, name, kind, src="one_liner", **v):
        v.setdefault("authenticated", kind != "anonymous_visitor")
        return self.add("user_role", name, kind, src, **v)

    def gap(self, text):
        self.gaps.append(text)


# planner's default companion node for a rule that requires a generic node type
GENERIC = {
    "CR-G1-AUTH-002": ("notification", "Password reset email", dict(channel="email", purpose_class="security", link_token="single_use_expiring")),
    "CR-G1-AUTH-003": ("integration", "Email sending provider", None),
    "CR-G1-AUTH-005": ("notification", "Password changed notice", dict(channel="email", purpose_class="security")),
    "CR-G1-AUTH-011": ("notification", "Email verification email", dict(channel="email", purpose_class="security", link_token="single_use_expiring")),
    "CR-G1-AUTH-012": ("integration", "Email sending provider", None),
    "CR-G1-AUTH-015": ("notification", "Magic sign-in link email", dict(channel="email", purpose_class="security", link_token="single_use_expiring")),
    "CR-G1-AUTH-026": ("integration", "Social login provider (OAuth)", dict(category="auth_identity", direction="outbound", auth_method="oauth2_authorization_code_pkce", account_scope="app_account", personal_data_sent="personal", critical_path="critical")),
    "CR-G1-AUTH-027": ("integration", "Enterprise identity provider (SAML/OIDC)", dict(category="auth_identity", direction="both", auth_method="oauth2_authorization_code_pkce", account_scope="per_tenant_connected", personal_data_sent="personal", critical_path="critical")),
    "CR-G1-AUTH-033": ("notification", "Confirm new email address", dict(channel="email", purpose_class="security", link_token="single_use_expiring")),
    "CR-G1-AUTH-034": ("notification", "Email changed notice (old address)", dict(channel="email", purpose_class="security")),
    "CR-G1-ACCT-003": ("background_job", "Account erasure job", dict(job_kind="retention_delete", trigger_type="delayed_one_time")),
    "CR-G1-ACCT-006": ("notification", "Account deletion confirmation", dict(channel="email", purpose_class="security")),
    "CR-G1-ACCT-012": ("background_job", "Personal data export job", dict(job_kind="import_export", trigger_type="queue_event")),
    "CR-G1-ACCT-013": ("notification", "Data export ready email", dict(channel="email", purpose_class="transactional", link_token="single_use_expiring")),
    "CR-G1-TEAM-002": ("notification", "Invitation email", dict(channel="email", purpose_class="transactional", link_token="single_use_expiring")),
    "CR-G1-AGE-003": ("notification", "Parental consent notice", dict(channel="email", purpose_class="transactional")),
    "CR-G1-HELP-004": ("integration", "Support inbox / helpdesk", dict(category="other", direction="outbound", auth_method="api_key", personal_data_sent="personal", critical_path="non_critical")),
    "CR-DATA-004": ("background_job", "Retention purge job", dict(job_kind="retention_delete", trigger_type="cron_schedule")),
    "CR-DATA-008": ("data_entity", "Consent record", dict(kind="chronicle", contains_personal_data=True, ownership_model="user_owned", retention_period="life of account + 3 years")),
    "CR-DATA-036": ("action", "Get async job result", dict(kind="http_endpoint", operation="read_one")),
    "CR-DATA-037": ("background_job", "Async import/export job", dict(job_kind="import_export", trigger_type="queue_event")),
    "CR-DATA-063": ("background_job", "Trash purge job", dict(job_kind="retention_delete", trigger_type="cron_schedule")),
    "CR-DATA-070": ("action", "Upload file", dict(kind="http_endpoint", operation="upload")),
    "CR-DATA-071": ("data_field", "Uploaded file", dict(type="file", personal_data="none")),
    "CR-DATA-072": ("background_job", "Media processing job", dict(job_kind="media_processing", trigger_type="queue_event")),
    "CR-DATA-073": ("action", "Import CSV", dict(kind="http_endpoint", operation="import")),
    "CR-DATA-078": ("data_entity", "API key", dict(kind="living", contains_personal_data=False, ownership_model="tenant_owned")),
    "CR-DATA-079": ("action", "Revoke / rotate API key", dict(kind="http_endpoint", operation="command")),
    "CR-DATA-083": ("background_job", "Inbound webhook processing job", dict(job_kind="integration_sync", trigger_type="queue_event")),
    "CR-DATA-084": ("data_entity", "Inbound webhook event", dict(kind="chronicle", contains_personal_data=False, ownership_model="system_owned")),
    "CR-DATA-085": ("data_entity", "Webhook endpoint + delivery attempt", dict(kind="living", contains_personal_data=False, ownership_model="tenant_owned")),
    "CR-DATA-087": ("background_job", "Outbound webhook delivery/retry job", dict(job_kind="notification_send", trigger_type="queue_event")),
    "CR-DATA-088": ("notification", "Webhook endpoint disabled notice", dict(channel="email", purpose_class="transactional")),
    "CR-DATA-090": ("data_entity", "Audit log entry", dict(kind="chronicle", contains_personal_data=True, ownership_model="system_owned", retention_period="1 year")),
    "CR-DATA-091": ("screen", "Audit log viewer", dict(kind="list")),
    "CR-DATA-094": ("action", "Request data export", dict(kind="http_endpoint", operation="export")),
    "CR-DATA-098": ("data_entity", "Pending approval request", dict(kind="transaction", ownership_model="tenant_owned")),
    "CR-NOT-023": ("integration", "Email sending provider", None),
    "CR-FK-001": ("notification", "In-app notification", dict(channel="in_app", purpose_class="transactional")),
    "CR-FK-002": ("notification", "New message notification", dict(channel="email", purpose_class="transactional")),
    "CR-FK-003": ("notification", "Marketing email", dict(channel="email", purpose_class="marketing")),
    "CR-FK-004": ("background_job", "Throttled bulk email send job", dict(job_kind="notification_send", trigger_type="queue_event")),
    "CR-FK-005": ("integration", "SMS provider", dict(category="sms_voice", direction="both", auth_method="api_key", personal_data_sent="personal", critical_path="critical")),
    "CR-FK-006": ("notification", "SMS message", dict(channel="sms", purpose_class="transactional")),
    "CR-FK-007": ("integration", "Push provider (APNs/FCM)", dict(category="push", direction="outbound", auth_method="service_account_jwt", personal_data_sent="personal", critical_path="non_critical")),
    "CR-FK-008": ("background_job", "Stale push token cleanup job", dict(job_kind="cleanup_maintenance", trigger_type="cron_schedule")),
    "CR-FK-009": ("notification", "Booking confirmation", dict(channel="email", purpose_class="transactional")),
    "CR-FK-010": ("background_job", "Booking reminder job (time-zone aware)", dict(job_kind="notification_send", trigger_type="delayed_one_time")),
    "CR-FK-011": ("integration", "Calendar provider (OAuth)", dict(category="calendar", direction="both", auth_method="oauth2_authorization_code_pkce", account_scope="per_user_connected", personal_data_sent="personal", critical_path="critical", provider_webhooks=True)),
    "CR-FK-012": ("background_job", "Calendar sync job", dict(job_kind="integration_sync", trigger_type="cron_schedule")),
    "CR-FK-013": ("integration", "Maps provider", dict(category="maps_location")),
    "CR-FK-014": ("background_job", "Federation delivery queue job", dict(job_kind="integration_sync", trigger_type="queue_event")),
    "CR-FK-015": ("integration", "Remote federated servers", dict(category="other", direction="both", auth_method="signed_request_hmac", personal_data_sent="personal", user_supplied_urls=True, critical_path="non_critical")),
    "CR-FK-016": ("background_job", "Offline sync and conflict job", dict(job_kind="integration_sync", trigger_type="queue_event")),
    "CR-FK-017": ("ai_feature", "AI chat", dict(pattern="single_call")),
    "CR-FK-018": ("ai_feature", "AI generation", dict(pattern="single_call")),
    "CR-FK-019": ("ai_feature", "AI agent with tools", dict(pattern="autonomous_agent", uses_tools=True)),
    "CR-FK-020": ("ai_feature", "AI retrieval answers", dict(pattern="single_call", uses_retrieval=True)),
    "CR-FK-022": ("integration", "Connected account provider (OAuth)", dict(category="other", direction="both", auth_method="oauth2_authorization_code_pkce", account_scope="per_user_connected", personal_data_sent="personal", critical_path="non_critical")),
    "CR-AI-001": ("integration", "AI model provider", dict(category="ai_model", direction="outbound", auth_method="api_key", personal_data_sent="personal", critical_path="critical")),
    "CR-AI-007": ("background_job", "Embedding deletion (retention job)", dict(job_kind="retention_delete", trigger_type="cron_schedule")),
    "CR-AI-019": ("background_job", "Background AI processing job", dict(job_kind="ai_processing", trigger_type="queue_event")),
}
EMAIL_PROVIDER = dict(category="email", direction="both", auth_method="api_key", personal_data_sent="personal",
                      critical_path="critical", provider_webhooks=True, account_scope="app_account")


def evalc(ast, plan, node):
    try:
        return cond.evaluate(ast or {"always": True}, {"nodes": plan.nodes}, node)
    except Exception:
        return False


_orig_cmp = cond._cmp
def _strict_cmp(val, op, lit):
    if val is None:
        return False
    return _orig_cmp(val, op, lit)


def evalc_strict(ast, plan, node):
    cond._cmp = _strict_cmp
    try:
        return evalc(ast, plan, node)
    finally:
        cond._cmp = _orig_cmp


SLOTS_BY_TYPE = collections.defaultdict(list)
for _s in M["slots"].values():
    SLOTS_BY_TYPE[_s["node_type"]].append(_s)
DERIVE = {"product.youngest_user_band": lambda p: (lambda a: "children_under_13" if a < 13 else "teens_13_15" if a < 16 else "teens_16_17" if a < 18 else "adults_18_plus")(p["values"].get("min_user_age", 18))}


PLANNER_FILLS = {
    "data_field": {"special_category": "none"},
    "integration": {"account_scope": "app_account"},
    "area_privacy_legal": {"special_category_data": "none"},
    "area_reliability": {"availability_slos": "99.5% monthly for web + API"},
    "area_observability": {"alert_rules": "SLO burn, job failures, provider errors"},
}


def apply_defaults(plan):
    for n in plan.nodes:
        for k, v in PLANNER_FILLS.get(n["type"], {}).items():
            n["values"].setdefault(k, v)
        if n["type"] == "data_entity" and not n["values"].get("contains_personal_data"):
            n["values"].setdefault("retention_period", "not needed")
        if n["type"] == "action":
            op = n["values"].get("operation")
            n["values"].setdefault("http_method", "GET" if op in ("read_one", "list", "search") else "POST")
    for n in plan.nodes:
        for s in SLOTS_BY_TYPE[n["type"]]:
            key = s["id"].split(".", 1)[1]
            if key in n["values"] or key == "kind":
                continue
            if s["id"] in DERIVE:
                n["values"][key] = DERIVE[s["id"]](n); continue
            if s.get("default_policy") != "default_accept" or s.get("default_value") is None:
                continue
            if not evalc(s.get("applies_when_ast"), plan, n):
                continue
            n["values"][key] = s["default_value"]


def run(plan):
    fired_on = collections.defaultdict(list)
    for _ in range(30):
        apply_defaults(plan)
        added = False
        fired_on = collections.defaultdict(list)
        plan.unset_fired = set()
        slots = set()
        unmet = []
        for r in R.values():
            w, rq = r["when"], r["requires"]
            for n in list(plan.nodes):
                if n["type"] != w["node_type"]:
                    continue
                if w.get("kind") and n["kind"] != w["kind"]:
                    continue
                if not evalc(r.get("when_ast"), plan, n):
                    continue
                if r.get("when_ast") and not evalc_strict(r.get("when_ast"), plan, n):
                    plan.unset_fired.add(r["id"])
                fired_on[r["id"]].append(n["name"])
            if r["id"] not in fired_on:
                continue
            rid = r["id"]
            if rq.get("slot"):
                slots.add(rq["slot"])
                t = rq["slot"].split(".")[0]
                if t.startswith("area_") and not plan.find(t, t):
                    plan.add(t, t, src="rule:" + rid, by=rid)
                    added = True
                continue
            t = rq["node_type"]
            if t in ("milestone", "check"):
                continue
            if t.startswith("area_"):
                if not plan.find(t, t):
                    plan.add(t, t, src="rule:" + rid, by=rid); added = True
                continue
            if t == "feature" and rq.get("kind"):
                ex = [x for x in plan.nodes if x["type"] == "feature" and x["kind"] == rq["kind"]]
                if ex:
                    if rid not in ex[0]["implied_by"]:
                        ex[0]["implied_by"].append(rid)
                else:
                    nm = rq["kind"].replace("_", " ").capitalize().replace("Mfa", "MFA").replace("Api ", "API ")
                    plan.add("feature", nm, rq["kind"], src="rule:" + rid, by=rid)
                    added = True
                continue
            # generic node type: satisfied only by a node tagged with this rule
            if any(rid in x["implied_by"] for x in plan.nodes if x["type"] == t):
                continue
            if rid == "CR-DATA-037":
                ex = [x for x in plan.nodes if x["type"] == "background_job" and x["values"].get("job_kind") == "import_export"]
                if ex:
                    ex[0]["implied_by"].append(rid); continue
            g = GENERIC.get(rid)
            if g and g[0] == t:
                vals = dict(g[2]) if g[2] else dict(EMAIL_PROVIDER)
                if rid == "CR-NOT-023":
                    # provider by channel of any non in-app notification without a provider
                    chans = {x["values"].get("channel") for x in plan.nodes if x["type"] == "notification"}
                    if "email" not in chans and ("push_mobile" in chans or "push_web" in chans):
                        name, vals = "Push provider (APNs/FCM)", dict(GENERIC["CR-FK-007"][2])
                    else:
                        name = g[1]
                else:
                    name = g[1]
                plan.add(t, name, src="rule:" + rid, by=rid, **vals)
                added = True
            else:
                unmet.append((rid, t, r["name"]))
        if not added:
            break
    return fired_on, slots, unmet


def areas(plan):
    out = []
    for a in AREAS:
        aw = NT[a].get("applies_when")
        if aw and not evalc(cond.parse(aw), plan, None):
            continue
        n = plan.find(a, a)
        nn = n and (n.get("not_needed") or n["values"].get("not_needed"))
        out.append(a + (" (planner: not needed)" if nn else ""))
    return out


def summarize(plan, fired_on, slots, unmet):
    def lst(t):
        return [x for x in plan.nodes if x["type"] == t]
    def src(x):
        if x["src"].startswith("rule:"):
            return x["src"][5:]
        return x["src"]
    area_slots = collections.defaultdict(list)
    for s in sorted(slots):
        t, k = s.split(".", 1)
        if t.startswith("area_"):
            area_slots[t].append(k)
    ar = areas(plan)
    trace = sorted(r for r in fired_on if r.startswith("CR-TRACE"))
    return {
        "app": plan.app,
        "product_triggers": plan.triggers,
        "features": [{"name": x["name"], "kind": x["kind"], "from": src(x)} for x in lst("feature")],
        "roles": [{"name": x["name"], "kind": x["values"]["kind"], "from": src(x)} for x in lst("user_role")],
        "screens": [x["name"] + ("" if x["src"] in ("one_liner", "obvious", "planner") else f" [{src(x)}]") for x in lst("screen")],
        "entities": [x["name"] + ("" if x["src"] in ("one_liner", "obvious", "planner") else f" [{src(x)}]") for x in lst("data_entity")],
        "integrations": [f"{x['name']} ({x['values'].get('category')})" + ("" if not x["src"].startswith("rule:") else f" [{src(x)}]") for x in lst("integration")],
        "notifications": [f"{x['name']} ({x['values'].get('channel')}/{x['values'].get('purpose_class')})" + ("" if not x["src"].startswith("rule:") else f" [{src(x)}]") for x in lst("notification")],
        "jobs": [f"{x['name']} ({x['values'].get('job_kind')})" + ("" if not x["src"].startswith("rule:") else f" [{src(x)}]") for x in lst("background_job")],
        "ai_features": [x["name"] for x in lst("ai_feature")],
        "key_actions": [f"{x['name']} ({x['values'].get('kind')})" for x in lst("action")],
        "areas": ar,
        "area_slots_demanded_by_rules": {k: v for k, v in sorted(area_slots.items())},
        "rules_fired": sorted(r for r in fired_on if not r.startswith("CR-TRACE")),
        "trace_rules_fired": len(trace),
        "rules_fired_only_because_a_slot_was_unset": sorted(getattr(plan, "unset_fired", set())),
        "unmet_generic_requirements": [f"{a} needs {b}: {c}" for a, b, c in unmet],
        "gaps": plan.gaps,
        "counts": {"features": len(lst("feature")), "rules_fired": len([r for r in fired_on if not r.startswith('CR-TRACE')])},
    }


if __name__ == "__main__":
    pdir, out = sys.argv[2], sys.argv[3]
    spec = importlib.util.spec_from_file_location("plans", os.path.join(pdir, "plans.py"))
    plans = importlib.util.module_from_spec(spec)
    sys.modules["engine"] = sys.modules[__name__]
    spec.loader.exec_module(plans)
    want = sys.argv[4:]
    mode = "a"
    for app, fn in plans.APPS:
        if want and app not in want:
            continue
        p = Plan(app)
        fn(p)
        res = summarize(p, *run(p))
        with open(out, mode) as f:
            f.write("---\n")
            yaml.safe_dump(res, f, sort_keys=False, width=140, allow_unicode=True)
        print(app, res["counts"], "unmet:", len(res["unmet_generic_requirements"]))
