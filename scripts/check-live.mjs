#!/usr/bin/env node
// Checks a running onplan deployment and says exactly what is working and what still needs an account or key.
//   node scripts/check-live.mjs https://your-deployment.example.com [agent-token]
import { createHash, randomBytes } from "node:crypto";

const warned = new Set();
const readEnv = (name) => {
  const value = process.env[`ONPLAN_${name}`];
  if (value !== undefined && value !== "") return value;
  const legacyKey = `PLUMBLINE_${name}`;
  const legacy = process.env[legacyKey];
  if (legacy !== undefined && legacy !== "") {
    if (!warned.has(legacyKey)) { warned.add(legacyKey); console.warn(`onplan: ${legacyKey} is deprecated; use ONPLAN_${name} instead.`); }
    return legacy;
  }
  return value;
};
const base = (process.argv[2] ?? readEnv("URL") ?? "").replace(/\/$/, "");
const token = process.argv[3] ?? readEnv("TOKEN");
if (!base) { console.error("usage: node scripts/check-live.mjs <base-url> [agent-token]"); process.exit(2); }

const rows = [];
const add = (status, name, detail = "") => { rows.push([status, name, detail]); };
const j = async (r) => r.json().catch(() => ({}));

try {
  const h = await j(await fetch(`${base}/api/health`));
  add(h.ok ? "PASS" : "FAIL", "server is up", `database: ${h.database}, commit: ${h.commit ?? "unknown"}`);
  add(h.database === "postgres" ? "PASS" : "TODO", "Postgres connected", h.database === "postgres" ? "" : "set DATABASE_URL (local PGlite is for development only; data is lost on serverless hosts)");
  add(h.sessionSecret ? "PASS" : "TODO", "ONPLAN_SESSION_SECRET set", h.sessionSecret ? "" : "needed for sign-in in production");
  add(h.publicUrl ? "PASS" : "TODO", "ONPLAN_PUBLIC_URL set", h.publicUrl ? "" : "links and OAuth metadata use it behind a proxy");
  add("PASS", "Planning AI", h.serverAi ? "onplan plans with its own AI (PLAN_WITH_SERVER_AI is on)" : "people plan with their own AI; onplan runs none");
  add(h.githubApp ? "PASS" : "TODO", "GitHub App configured", h.githubApp ? "" : "needs GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, GITHUB_WEBHOOK_SECRET");
  add(h.secondModel ? "PASS" : "TODO", "Second outline model configured", h.secondModel ? "" : "needs ONPLAN_SECOND_MODEL, ONPLAN_SECOND_BASE_URL, ONPLAN_SECOND_API_KEY");
  add(h.githubSignIn ? "PASS" : "TODO", "Sign in with GitHub configured", h.githubSignIn ? "" : "needs GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET");
} catch (e) {
  add("FAIL", "server is up", `cannot reach ${base}: ${e.message}`);
}

// Claude connector requirements
const mcp = await fetch(`${base}/mcp`, { method: "POST", body: "{}" }).catch(() => undefined);
const challenge = mcp?.headers.get("www-authenticate") ?? "";
add(mcp?.status === 401 && challenge.includes("resource_metadata") ? "PASS" : "FAIL", "/mcp answers 401 with an OAuth challenge", challenge);
const prm = await j(await fetch(`${base}/.well-known/oauth-protected-resource`));
add(prm.resource === `${base}/mcp` ? "PASS" : "FAIL", "protected-resource metadata points at /mcp", prm.resource ?? "missing; check ONPLAN_PUBLIC_URL");
const asm = await j(await fetch(`${base}/.well-known/oauth-authorization-server`));
add(asm.code_challenge_methods_supported?.includes("S256") && asm.registration_endpoint ? "PASS" : "FAIL", "authorization-server metadata (PKCE S256, dynamic registration)");
add(base.startsWith("https://") ? "PASS" : "TODO", "served over HTTPS", base.startsWith("https://") ? "" : "Claude's connector needs a public https URL (localhost won't work)");
const reg = await fetch(asm.registration_endpoint ?? `${base}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "check-live", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }) });
add(reg.status === 201 ? "PASS" : "FAIL", "dynamic client registration works", `HTTP ${reg.status}`);
if (reg.status === 201) {
  const c = await j(reg);
  const v = randomBytes(32).toString("base64url");
  const q = new URLSearchParams({ response_type: "code", client_id: c.client_id, redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_challenge: createHash("sha256").update(v).digest("base64url"), code_challenge_method: "S256", state: "x" });
  const a = await fetch(`${base}/oauth/authorize?${q}`, { redirect: "manual" });
  add([302, 303].includes(a.status) && (a.headers.get("location") ?? "").includes("/login") ? "PASS" : "FAIL", "authorize sends a logged-out user to login", `HTTP ${a.status}`);
}

// webhook: unsigned requests must be refused (401) when configured, 503 when not
const wh = await fetch(`${base}/api/github`, { method: "POST", body: "{}" }).catch(() => undefined);
add(wh?.status === 401 ? "PASS" : wh?.status === 503 ? "TODO" : "FAIL", "GitHub webhook endpoint", wh?.status === 401 ? "rejects unsigned requests" : wh?.status === 503 ? "not configured: needs the GitHub App variables" : `HTTP ${wh?.status}`);

if (token) {
  const r = await fetch(`${base}/mcp`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  const names = (await j(r)).result?.tools?.map((t) => t.name).join(", ");
  add(r.ok && names ? "PASS" : "FAIL", "agent token works on /mcp", names ?? `HTTP ${r.status}`);
} else add("INFO", "agent token not given", "pass one as the 2nd argument to test /mcp with it");

add("INFO", "needs a human with a GitHub account", "install the GitHub App on a repo and open a PR: that is the one step this script cannot do");
add("INFO", "needs a human with a Claude account", "add the connector in Claude (docs/CONNECTOR.md) and complete the login");

const w = Math.max(...rows.map((r) => r[1].length));
for (const [s, n, d] of rows) console.log(`${s.padEnd(5)} ${n.padEnd(w)}  ${d}`);
const bad = rows.filter((r) => r[0] === "FAIL").length;
console.log(`\n${bad ? `${bad} failing` : "no failures"}; ${rows.filter((r) => r[0] === "TODO").length} item(s) still need your accounts or keys`);
process.exit(bad ? 1 : 0);
