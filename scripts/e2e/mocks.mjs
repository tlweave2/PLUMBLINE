import http from "node:http"; import fs from "node:fs";
import { PLAN } from "./plan.mjs"; import { planAnswer } from "./plan-answers.mjs";
const failedOnce = new Set(); const made = {}; const comments = []; const seen = []; const slack = []; const writes = [];
const DRAFT_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\"}";
const IMPORT_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\", \"interpretations\": []}";
const CHOICES_ANSWER = "{\"choices\": [{\"id\": \"C1\", \"question\": \"Which layout should the app use?\", \"steps\": [1], \"group\": \"ui\", \"kind\": \"person\", \"options\": [{\"label\": \"Simple\", \"decision\": \"Use the simple layout.\", \"changes\": \"look\"}, {\"label\": \"Fancy\", \"decision\": \"Use the fancy layout.\", \"changes\": \"look\"}], \"recommended\": 0, \"reason\": \"simple and quick\"}]}";
const REVISE_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\", \"changes\": []}";
const STRANGER_ANSWER = "{\"could_build\": true, \"gaps\": []}";
const OUTLINE_ANSWER = "{\"steps\": [{\"step\": 1, \"files\": [\"src/a.ts\"], \"approach\": \"Write the app.\", \"assumptions\": []}]}";
const OUTDIFF_ANSWER = "{\"differences\": []}";
const ACCEPTANCE_ANSWER = "{\"criteria\": [{\"given\": \"a repo\", \"when\": \"the test runs\", \"then\": \"it passes\"}], \"schema\": \"\", \"api\": [], \"open_choices\": []}";
function sse(text, model) {
  const chunks = [];
  const push = (event, data) => chunks.push(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  push("message_start", { type: "message_start", message: { id: "msg_e2e", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
  push("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
  push("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } });
  push("content_block_stop", { type: "content_block_stop", index: 0 });
  push("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 20 } });
  push("message_stop", { type: "message_stop" });
  return chunks.join("");
}


http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const send = (code, obj, raw) => { res.writeHead(code, { "content-type": raw ? "text/plain" : "application/json" }); res.end(raw ?? JSON.stringify(obj)); };
  if (body.includes("SLOWAI")) await new Promise((r) => setTimeout(r, 6000));
  let u = req.url.replace("/repos/acme/app2", "/repos/acme/app");
  if (req.method !== "GET" && u !== "/__seen" && u !== "/__slack") writes.push({ method: req.method, url: req.url, body });
  if (u === "/__seen") return send(200, seen);
  if (u === "/api/v1/applications/app1") return send(200, { uuid: "app1", name: "onplan-prod" });
  if (u === "/api/v1/deployments?uuid=app1") return send(200, [{ commit: "abc1234", status: "finished", finished_at: "2026-12-21T10:00:00Z", created_at: "2026-12-21T09:50:00Z" }]);
  if (u === "/__slack") return send(200, slack);
  if (u === "/__writes") return send(200, writes);
  if (u.startsWith("/slack/")) { slack.push(JSON.parse(body)); return send(200, null, "ok"); }
  if (u === "/login/oauth/access_token") return send(200, { access_token: "ghu_e2e", expires_in: 28800 });
  if (u === "/user/emails") return send(200, [{ email: "octo-e2e@example.com", primary: true, verified: true }]);
  if (u === "/user/installations/9/repositories?per_page=100") return send(200, { repositories: [{ full_name: "acme/app2" }, { full_name: "acme/app" }] });
  if (u === "/user/installations?per_page=30") return send(200, { installations: [{ id: 9 }] });
  if (u === "/user") return send(200, { id: 4242, login: "octo-e2e" });
  if (u.startsWith("/repos/acme/app/pulls?")) return send(200, [{ number: 6, title: "Render the todo list", merged_at: "2026-12-01T00:00:00Z" }]);
  if (u.startsWith("/app/installations/")) return send(201, { token: "ghs_x", expires_at: new Date(Date.now() + 3600e3).toISOString() });
  // octo-e2e's own repos: made through the API, empty until the first commit. "taken" is refused.
  if (u === "/user/repos" && req.method === "POST") {
    const { name } = JSON.parse(body);
    if (name === "taken") return send(422, { message: "Repository creation failed.", errors: [{ message: "name already exists on this account" }] });
    made[name] = { branches: [] };
    return send(201, { id: 700, full_name: `octo-e2e/${name}` });
  }
  if (u === "/users/octo-e2e/installation") return send(200, { id: 9 });
  if (u === "/user/installations/9/repositories/700" && req.method === "PUT") return send(204, null, "");
  const own = /^\/repos\/octo-e2e\/([\w.-]+)(\/.*)?$/.exec(u);
  if (own && made[own[1]]) {
    const [repo, rest] = [made[own[1]], own[2] ?? ""];
    if (rest === "") return send(200, { default_branch: "main", permissions: { push: true } });
    if (rest.startsWith("/branches")) return send(200, repo.branches);
    if (rest.startsWith("/contents/") && req.method === "PUT") { repo.branches = [{ name: "main" }]; return send(201, { commit: { sha: "first1", tree: { sha: "t1" } } }); }
    if (rest.startsWith("/git/") && !repo.branches.length) return send(409, { message: "Git Repository is empty." });
    if (rest === "/git/trees" || rest === "/git/commits") return send(201, { sha: "first2" });
    if (rest === "/git/refs/heads/main") return send(200, {});
    if (rest === "/check-runs/77/annotations?per_page=100") return send(200, [{ annotation_level: "notice", title: "onplan milestone checks", message: "M1 pass" }]);
    if (rest === "/check-runs/78/annotations?per_page=100") return send(200, [{ annotation_level: "notice", title: "onplan plan check", message: "1 problem: the code has drifted from the plan." }, { annotation_level: "warning", title: "files / BUILD_STEPS.md", message: "Step 1: src/extra.ts is not in the plan" }]);
    if (rest === "/commits/main") return send(200, { sha: "first2", commit: { author: { date: "2026-12-24T00:00:00Z" }, message: "plan" } });
    if (rest === "/actions/secrets/public-key") return send(200, { key: "2Sg8iYjAxxmI2LvUXpJjkYrMxURPc8r+dB7TJyvvcCU=", key_id: "k1" });
    if (rest === "/actions/secrets/ONPLAN_TOKEN") return send(201, {});
    return send(404, { message: "Not Found" });
  }
  if (u === "/repos/acme/app") return send(200, { default_branch: "main", permissions: { push: true } });
  if (u === "/repos/acme/app/installation") return send(200, { id: 9 });
  if (u === "/repos/acme/agents") return send(200, { default_branch: "main" });
  if (u.startsWith("/repos/acme/agents/git/trees/")) return send(200, { tree: [{ type: "blob", path: "AGENTS.md" }] });
  if (u.startsWith("/repos/acme/agents/contents/AGENTS.md")) return send(200, null, "# Agents\n");
  if (u === "/repos/acme/agents/commits/main") return send(200, { sha: "agents1", commit: { author: { date: "2026-12-21T00:00:00Z" }, message: "main" } });
  if (u === "/repos/acme/agents/git/ref/heads/main") return send(200, { object: { sha: "agents1" } });
  if (u === "/repos/acme/agents/git/commits/agents1") return send(200, { tree: { sha: "tree1" } });
  if (u === "/repos/acme/agents/git/blobs") return send(201, { sha: "blob1" });
  if (u === "/repos/acme/agents/git/trees") return send(201, { sha: "tree2" });
  if (u === "/repos/acme/agents/git/commits") return send(201, { sha: "commit2" });
  if (u === "/repos/acme/agents/git/refs") return send(201, { ref: "refs/heads/onplan/fix-agent-files-e2e" });
  if (u === "/repos/acme/agents/pulls") return send(201, { html_url: "https://github.com/acme/agents/pull/1" });
  if (u.startsWith("/repos/acme/agents/branches?per_page=100")) return send(200, [{ name: "main" }]);
  if (u.startsWith("/repos/acme/agents/pulls?state=open&per_page=50")) return send(200, [{ number: 4, title: "Open mission PR", updated_at: new Date().toISOString(), head: { sha: "agents1" } }]);
  if (u === "/repos/acme/agents/pulls/4") return send(200, { mergeable_state: "clean" });
  if (u.startsWith("/repos/acme/agents/commits/") && u.endsWith("/pulls")) return send(200, []);
  if (u.startsWith("/repos/acme/agents/commits/") && u.endsWith("/check-runs")) return send(200, { check_runs: [] });
  if (u.startsWith("/repos/acme/agents/commits/")) return send(200, { sha: "agents1", commit: { author: { date: "2026-12-21T00:00:00Z" }, message: "agents" } });
  if (u.startsWith("/repos/acme/app/commits/") && u.endsWith("/pulls")) return send(200, []);
  if (u.startsWith("/repos/acme/app/commits/") && u.endsWith("/check-runs")) return send(200, { check_runs: [] });
  if (u.startsWith("/repos/acme/app/git/trees/")) return send(200, { tree: [{ type: "blob", path: "package.json" }, { type: "blob", path: "src/index.ts" }, { type: "blob", path: "README.md" }] });
  if (u.startsWith("/repos/acme/app/contents/package.json")) return send(200, null, '{"name":"todo","dependencies":{"better-sqlite3":"9"}}');
  if (u.startsWith("/repos/acme/app/contents/README.md")) return send(200, null, "# Todo\nA todo app.");
  if (u.startsWith("/repos/acme/app/contents/BUILD.md")) return send(200, null, PLAN);
  if (u.startsWith("/repos/acme/app/commits")) return send(200, [{ commit: { message: "init todo app\n\nbody" } }]);
  if (/\/pulls\/6$/.test(u)) return send(200, { title: "Render the todo list", body: "", user: { login: "ana" }, merged: true });
  if (/\/pulls\/6\/files/.test(u)) return send(200, [{ filename: "src/List.tsx", status: "added", additions: 70, deletions: 0, patch: "+export const List = () => null" }]);
  if (u === "/v1/messages") {
    const once = /FAILONCE-\w+/.exec(body)?.[0];
    if (once && !failedOnce.has(once)) { failedOnce.add(once); return send(400, { type: "error", error: { type: "invalid_request_error", message: "The mock refused this once" } }); }
    const j = JSON.parse(body);
    const userText = typeof j.messages?.[0]?.content === "string" ? j.messages[0].content : (j.messages?.[0]?.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
    seen.push({ system: String(j.system ?? "").slice(0, 40), user: userText.slice(0, 2000), model: j.model });
    const tag = (t) => String(j.system ?? "").startsWith(`[onplan:${t}]`);
    if ((tag("draft") || tag("revise") || tag("import")) && !(Number(j.max_tokens) >= 16000)) {
      return send(400, { type: "error", error: { type: "invalid_request_error", message: `max_tokens ${j.max_tokens} is too small for ${String(j.system).slice(0, 24)}` } });
    }
    const reply = (text) => {
      if (j.stream) { res.writeHead(200, { "content-type": "text/event-stream" }); return res.end(sse(text, j.model ?? "claude-haiku-5-5")); }
      return send(200, { content: [{ type: "text", text }], usage: { input_tokens: 10, output_tokens: 20 }, stop_reason: "end_turn", model: j.model });
    };
    const planned = planAnswer(/^\[onplan:([\w-]+)\]/.exec(String(j.system ?? ""))?.[1], userText, String(j.model ?? ""));
    if (planned) return reply(planned);
    if (tag("outline-diff")) return reply(OUTDIFF_ANSWER);
    if (tag("acceptance")) return reply(ACCEPTANCE_ANSWER);
    if (tag("choices")) return reply(CHOICES_ANSWER);
    if (tag("stranger")) return reply(STRANGER_ANSWER);
    if (tag("revise")) return reply(REVISE_ANSWER);
    if (j.system.includes("MISSING")) return reply(JSON.stringify({ items: [{ kind: "milestone", text: "Deploy the todo app to a free host", done_when: "a public URL serves the app" }] }));
    if (j.system.includes("was just merged")) return reply('{"milestone":"M1","decision":"Render lists with plain DOM, no framework","question":null,"confidence":"high","reason":"The list now renders items."}');
    return reply('{"verdict":"ok","confidence":"high","reason":"fine"}');
  }
  send(404, { error: u });
}).listen(Number(process.env.MOCK_PORT ?? 3222), () => console.log("mocks up"));
