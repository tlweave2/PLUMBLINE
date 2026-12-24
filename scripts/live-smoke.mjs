#!/usr/bin/env node
// One command that shows what works on a live onplan deployment, from sign-up to an MCP call.
// Usage: node scripts/live-smoke.mjs BASE_URL
import { randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!base) { console.error("usage: node scripts/live-smoke.mjs <base-url>"); process.exit(2); }

let failed = 0;
const ok = (m) => console.log(`ok    ${m}`);
const fail = (m) => { failed++; console.log(`FAIL  ${m}`); };
const skip = (m) => console.log(`skipped: needs ${m}`);
const check = (cond, good, bad) => (cond ? ok(good) : fail(bad ?? good));

let cookie = "";
const req = async (path, o = {}) => {
  const r = await fetch(base + path, { redirect: "manual", ...o, headers: { origin: base, cookie, ...(o.headers ?? {}) } });
  for (const c of r.headers.getSetCookie?.() ?? []) {
    const kv = c.split(";")[0];
    if (!kv.endsWith("=")) cookie = [cookie, kv].filter(Boolean).join("; ");
  }
  return r;
};
const form = (o) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });

const stamp = Math.floor(Date.now() / 1000);
const email = `smoke-${stamp}@example.com`;
const password = randomBytes(12).toString("hex");
const projectName = `smoke ${stamp}`;

// 1. health
let healthOk = false;
try {
  const h = await (await fetch(`${base}/api/health`)).json();
  healthOk = h.ok === true;
  check(healthOk, "GET /api/health ok", `GET /api/health failed: ${JSON.stringify(h).slice(0, 120)}`);
} catch (e) {
  fail(`GET /api/health unreachable: ${e instanceof Error ? e.message : e}`);
}

// 2. sign up
let r = await req("/api/auth/signup", form({ email, password, next: "/dashboard" }));
check(r.status === 303 && cookie.includes("plm_session"), "sign up creates a session", `sign up failed: HTTP ${r.status}`);

// 3. create project
r = await req("/api/projects", form({ name: projectName }));
const manage = r.headers.get("location") ?? "";
const teamId = manage.match(/\/(t_[^?]+)/)?.[1];
check(!!teamId, "create a project", `create project failed: ${manage}`);

// 4. agent token from the one-time cookie
const token = decodeURIComponent((cookie.match(/plm_flash=([^;]+)/) ?? [])[1] ?? "").split(".").pop();
check(token.startsWith("plm_"), "agent token issued", "agent token missing from plm_flash cookie");

// 5. give the project a minimal plan so the MCP tools have something to read (existing plan API)
const planMd = `# ${projectName}\n\n## Goal\n\nSmoke test project.\n\n## Milestones\n\n- [ ] **M1** Smoke — owner: live-smoke — done when: the smoke test passes\n\n## Decisions\n\n- **D1** (2026-12-21) Created by live-smoke.\n\n## Out of scope\n\n- Nothing yet\n\n## Open questions\n\n## Agent log\n`;
if (token.startsWith("plm_")) {
  const put = await fetch(`${base}/api/plan`, { method: "PUT", headers: { authorization: `Bearer ${token}`, "content-type": "text/markdown" }, body: planMd });
  check(put.ok, "push a minimal plan with the agent token", `plan push failed: HTTP ${put.status}`);
} else skip("an agent token to push a plan");

// 6. MCP call
let client;
try {
  client = new Client({ name: "live-smoke", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  const gp = await client.callTool({ name: "get_plan", arguments: {} });
  const txt = gp.content?.[0]?.text ?? "";
  check(txt.includes(projectName) || txt.includes("Goal") || txt.includes("# "), "MCP get_plan answers", `MCP get_plan failed: ${txt.slice(0, 100)}`);
  const lc = await client.callTool({ name: "log_change", arguments: { summary: "live smoke check", author: "live-smoke" } });
  check(!lc.isError, "MCP log_change works", `MCP log_change failed: ${lc.content?.[0]?.text ?? ""}`);
} catch (e) {
  fail(`MCP call failed: ${e instanceof Error ? e.message : e}`);
} finally {
  await client?.close().catch(() => {});
}

// 6. public team page
if (teamId) {
  const dash = await (await req(`/p/${teamId}/settings`)).text();
  const slug = dash.match(/\/t\/([\w-]+)/)?.[1];
  if (slug) {
    const page = await fetch(`${base}/t/${slug}`);
    check(page.status === 200, `team page /t/${slug} answers`, `team page /t/${slug} returned HTTP ${page.status}`);
  } else fail("team page slug not found on the project page");
} else skip("a created project to read its team page");

// 7. delete the project
if (teamId) {
  r = await req(`/api/projects/${teamId}/delete`, form({ confirm: projectName }));
  check(r.status === 303 || r.status === 302, "delete the smoke project", `delete failed: HTTP ${r.status}`);
} else skip("a created project to delete");

process.exit(failed ? 1 : 0);
