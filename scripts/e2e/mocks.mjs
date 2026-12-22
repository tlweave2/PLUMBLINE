import http from "node:http"; import fs from "node:fs";
const PLAN = `# Todo App

## Goal

A tiny todo app students can host for free, with persistence.

## Design

- **S1** Shows a list of todo items on one screen, stored in SQLite.
- **S2** A restart keeps every saved item.

## Milestones

- [ ] **M1** List UI — owner: unassigned — delivers: S1 — check: \`npm test\` — done when: items render
- [ ] **M2** Persistence — owner: unassigned — delivers: S2 — check: \`npm test\` — done when: items survive a restart

## Decisions

- **D1** (2026-12-05) Use SQLite, no external database.

## Out of scope

- User accounts and login
- Mobile app

## Open questions

## Agent log
`;
const comments = []; const seen = []; const slack = []; const writes = [];
const DRAFT_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\"}";
const IMPORT_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\", \"interpretations\": []}";
const CHOICES_ANSWER = "{\"choices\": [{\"id\": \"C1\", \"question\": \"Which layout should the app use?\", \"steps\": [1], \"group\": \"ui\", \"kind\": \"person\", \"options\": [{\"label\": \"Simple\", \"decision\": \"Use the simple layout.\", \"changes\": \"look\"}, {\"label\": \"Fancy\", \"decision\": \"Use the fancy layout.\", \"changes\": \"look\"}], \"recommended\": 0, \"reason\": \"simple and quick\"}]}";
const REVISE_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\", \"changes\": []}";
const STRANGER_ANSWER = "{\"could_build\": true, \"gaps\": []}";
const OUTLINE_ANSWER = "{\"steps\": [{\"step\": 1, \"files\": [\"src/a.ts\"], \"approach\": \"Write the app.\", \"assumptions\": []}]}";
const OUTDIFF_ANSWER = "{\"differences\": []}";
const ACCEPTANCE_ANSWER = "{\"criteria\": [{\"given\": \"a repo\", \"when\": \"the test runs\", \"then\": \"it passes\"}], \"schema\": \"\", \"api\": [], \"open_choices\": []}";

http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const send = (code, obj, raw) => { res.writeHead(code, { "content-type": raw ? "text/plain" : "application/json" }); res.end(raw ?? JSON.stringify(obj)); };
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
  if (u === "/repos/acme/app") return send(200, { default_branch: "main" });
  if (u === "/repos/acme/agents") return send(200, { default_branch: "main" });
  if (u.startsWith("/repos/acme/agents/git/trees/")) return send(200, { tree: [{ type: "blob", path: "AGENTS.md" }] });
  if (u.startsWith("/repos/acme/agents/contents/AGENTS.md")) return send(200, null, "# Agents\n");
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
    const j = JSON.parse(body); seen.push({ system: j.system.slice(0, 40), user: j.messages[0].content.slice(0, 2000) });
    const tag = (t) => j.system.startsWith(`[onplan:${t}]`);
    if ((tag("draft") || tag("revise") || tag("import")) && !(Number(j.max_tokens) >= 16000)) {
      return send(400, { type: "error", error: { type: "invalid_request_error", message: `max_tokens ${j.max_tokens} is too small for ${j.system.slice(0, 24)}` } });
    }
    if (tag("import")) return send(200, { content: [{ type: "text", text: IMPORT_ANSWER }] });
    if (tag("draft")) return send(200, { content: [{ type: "text", text: DRAFT_ANSWER }] });
    if (tag("choices")) return send(200, { content: [{ type: "text", text: CHOICES_ANSWER }] });
    if (tag("revise")) return send(200, { content: [{ type: "text", text: REVISE_ANSWER }] });
    if (tag("stranger")) return send(200, { content: [{ type: "text", text: STRANGER_ANSWER }] });
    if (tag("outline-diff")) return send(200, { content: [{ type: "text", text: OUTDIFF_ANSWER }] });
    if (tag("outline")) return send(200, { content: [{ type: "text", text: OUTLINE_ANSWER }] });
    if (tag("acceptance")) return send(200, { content: [{ type: "text", text: ACCEPTANCE_ANSWER }] });
    if (j.system.includes("You draft the Design section")) {
      const answered = j.messages[0].content.includes("ANSWERS TO EARLIER QUESTIONS");
      return send(200, { content: [{ type: "text", text: JSON.stringify({ design: [{ text: "Shows a list of todo items on one screen, stored in SQLite." }, { text: "A restart keeps every saved item." }], questions: answered ? [] : ["Which database should store the todos?"] }) }] });
    }
    if (j.system.includes("You write BUILD.md")) return send(200, { content: [{ type: "text", text: PLAN }] });
    if (j.system.includes("MISSING")) return send(200, { content: [{ type: "text", text: JSON.stringify({ items: [{ kind: "milestone", text: "Deploy the todo app to a free host", done_when: "a public URL serves the app" }] }) }] });
    if (j.system.includes("was just merged")) return send(200, { content: [{ type: "text", text: '{"milestone":"M1","decision":"Render lists with plain DOM, no framework","question":null,"confidence":"high","reason":"The list now renders items."}' }] });
    return send(200, { content: [{ type: "text", text: '{"verdict":"ok","confidence":"high","reason":"fine"}' }] });
  }
  send(404, { error: u });
}).listen(3222, () => console.log("mocks up"));
