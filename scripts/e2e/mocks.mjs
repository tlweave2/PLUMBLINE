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
const failedOnce = new Set(); const made = {}; const comments = []; const seen = []; const slack = []; const writes = [];
const DRAFT_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\"}";
const IMPORT_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\", \"interpretations\": []}";
const CHOICES_ANSWER = "{\"choices\": [{\"id\": \"C1\", \"question\": \"Which layout should the app use?\", \"steps\": [1], \"group\": \"ui\", \"kind\": \"person\", \"options\": [{\"label\": \"Simple\", \"decision\": \"Use the simple layout.\", \"changes\": \"look\"}, {\"label\": \"Fancy\", \"decision\": \"Use the fancy layout.\", \"changes\": \"look\"}], \"recommended\": 0, \"reason\": \"simple and quick\"}]}";
const REVISE_ANSWER = "{\"spec_md\": \"# Demo spec\\n\\nLast reviewed: 2026-12-21\\n\\n## Purpose\\n\\nThis product helps a small team keep one shared build plan that every coding agent follows reliably and checks against.\\n\\n## Requirements\\n\\n- **R1** The app runs and logs work \\u2014 check: `test/a.test.ts`.\\n\\n## Out of scope\\n\\n- Billing\\n\\n## Decisions\\n\\n- **D1** (2026-12-21) Use plain Node and plain CSS \\u2014 because it is simple.\\n\\n## Tech stack\\n\\n- Node 22 and TypeScript. Hosting and deploy target: Coolify.\\n\", \"build_steps_md\": \"# Build steps\\n\\n## Step 1: Build the app\\n- **Goal:** a working app with tests.\\n- **Covers:** R1\\n- **Decisions:** none\\n- **Files:** `src/a.ts`, `test/a.test.ts`\\n- **Interfaces:** `run(): string`\\n- **Do:** write the app and its test.\\n- **Check:** `npm test`\\n- **Tests:** `test/a.test.ts`\\n- **Safe to repeat:** yes.\\n- **Needs a person:** none.\\n\", \"agents_md\": \"# Demo\\n\\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\\n\\n## Commands\\n- Test: `npm test`\\n- One test: `node --test test/a.test.ts`\\n- Build: `npm run build`\\n- Lint: `npm run lint`\\n\\n## Done means\\n- `npm test` passes.\\n\\n## Never\\n- Never commit secrets.\\n\", \"changes\": []}";
const STRANGER_ANSWER = "{\"could_build\": true, \"gaps\": []}";
const OUTLINE_ANSWER = "{\"steps\": [{\"step\": 1, \"files\": [\"src/a.ts\"], \"approach\": \"Write the app.\", \"assumptions\": []}]}";
const OUTDIFF_ANSWER = "{\"differences\": []}";
const ACCEPTANCE_ANSWER = "{\"criteria\": [{\"given\": \"a repo\", \"when\": \"the test runs\", \"then\": \"it passes\"}], \"schema\": \"\", \"api\": [], \"open_choices\": []}";
const PLANNER_SPEC = `# demo spec

## Purpose
A command-line tool that counts words in a file.

## Requirements
- **R1** Prints the word count of a file — check: \`test/count.test.ts\`. (S1, E1)

## Interfaces
- \`countWords(text: string): number\` in \`src/count.ts\`.

## Exact strings
- Output: "words: N" followed by a newline.

## Data shapes
- \`Count\`: \`{ words: number }\`

## Edge cases and failure modes
- An empty file prints "words: 0".
`;
const PLANNER_STEPS = `# Build steps

## Step 1: Count words
- **Goal:** \`countWords\` exists and the CLI prints the count.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`package.json\`, \`package-lock.json\`, \`.gitignore\`, \`tsconfig.json\`, \`src/count.ts\`, \`test/count.test.ts\`
- **Interfaces:** \`countWords(text: string): number\` in \`src/count.ts\`
- **Do:** write \`src/count.ts\` and its test.
- **Check:** \`npm test\` passes
- **Tests:** \`test/count.test.ts\` (E1, E2, E3)
- **Safe to repeat:** yes
- **Needs a person:** none
`;
const PLANNER_AGENTS = `# demo

## Commands
- Test: \`npm test\`
`;
const PLANNER_DECISIONS = `# demo build decisions

## Open questions (answer before the run)

None.
`;
const PLANNER_INTENT = JSON.stringify({ playback: { for_whom: "Writers", problem: "Knowing a file's length", flows: ["Count the words in a file"], out_of_scope: ["Counting lines"], assumptions: ["Words are split on whitespace", "Output goes to stdout", "Files are UTF-8"] }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow: "Count the words in a file", kind: n === 3 ? "error" : "normal", given: `file ${n}`, then: `words: ${n}` })) });
const PLANNER_PREVIEW = JSON.stringify({ previews: [1, 2, 3].map((n) => ({ example: `E${n}`, output: `words: ${n}` })), screens: [{ id: "SCR1", name: "Word count", examples: ["E1"], layout: { type: "header", label: "Word counter", children: [{ type: "form", label: "Choose a file", children: [{ type: "field", label: "File" }, { type: "button", label: "Count words" }] }, { type: "text", label: "words: 1" }] } }] });
const PLANNER_LOOK = JSON.stringify({ look_md: "# Look\n\n- Layout: one column\n- Colours: #112233 background, #fafafa text\n- Type: system sans\n- Spacing: 8px scale\n- Component style: plain buttons\n- Copy from reference: calm spacing\n- Not copy: Notion branding\n- [NOT PINNED: hover colours]" });
const PLANNER_GENERALIZE = JSON.stringify({ additions: [{ type: "cli", id: "cli_missing_input_code", question: "Which exit code does a missing input file give?", why: "Asked in an outline round." }] });
const plannerOutlineCalls = {};
function plannerOutlineAnswer(model, id) {
  const n = (plannerOutlineCalls[model] = (plannerOutlineCalls[model] ?? 0) + 1);
  const guesses = n === 1 && model.includes("haiku") ? [{ what: "Exit code when the file is missing", assumed: "1" }] : [];
  return JSON.stringify({ model, could_build: true, steps: [{ step: 1, files: ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/count.ts", "test/count.test.ts"], libraries: [{ name: "typescript", version: "5.7.2" }], data: [], routes_or_commands: ["demo FILE"], interfaces: [{ name: "countWords", signature: "countWords(text: string): number" }], tests: [{ file: "test/count.test.ts", asserts: "counts" }], guesses }], missing: [], examples: [1, 2, 3].map((n2) => ({ id: `E${n2}`, satisfied: true, output: `words: ${n2}` })) });
}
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
    if (tag("look")) return reply(PLANNER_LOOK);
    if (tag("intent")) return reply(PLANNER_INTENT);
    if (tag("preview")) return reply(PLANNER_PREVIEW);
    if (tag("generalize")) return reply(PLANNER_GENERALIZE);
    if (tag("draft") || tag("import")) {
      const ids = [...userText.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
      const keep = [...userText.matchAll(/^- \*\*DEC-\d+\*\*.*$/gm)].map((m) => m[0]);
      const decisions_md = keep.length ? `# Decisions\n\n## Stated by the person at intake (2026-12-22)\n\n${keep.join("\n")}\n` : PLANNER_DECISIONS;
      const ui = new Set(["pages", "design_source", "accessibility", "browsers", "styling", "device_features", "controls"]);
      const catalog = ids.map((q) => (q === "product.name" ? { id: q, status: "answered", answer: userText.includes("NAMEME") ? "Lap Counter" : "", where: "recommended" } : q === "product.paid" ? { id: q, status: "answered", answer: "no", where: "recommended" } : q === "versions" ? { id: q, status: "open", where: "the idea leaves this open" } : q === "styling" ? { id: q, status: "answered", answer: "x", where: "idea" } : ui.has(q) ? { id: q, status: "answered", answer: "x", where: "LOOK.md" } : { id: q, status: "answered", answer: "x", where: "idea" }));
      return reply(JSON.stringify({ spec_md: PLANNER_SPEC, build_steps_md: PLANNER_STEPS, agents_md: PLANNER_AGENTS, decisions_md, catalog }));
    }
    if (tag("sort")) {
      const items = [...userText.matchAll(/^- (I\d+) \[/gm)].map((m) => m[1]);
      if (items.length >= 2) {
        return reply(JSON.stringify({ choices: [
          { item_ids: [items[0]], question: "Which TypeScript version?", steps: [1], topic: "stack", kind: "default", proposed_decision: "Pin typescript 5.7.2.", reason: "Newest stable." },
          { item_ids: items.slice(1), question: "Which test framework?", steps: [1], topic: "other", kind: "person", options: [{ label: "node:test", decision: "Use node:test.", changes: "Built in." }, { label: "Vitest", decision: "Use Vitest.", changes: "Extra dependency." }], recommended: 0, reason: "No new dependency." },
        ] }));
      }
      return reply(JSON.stringify({ choices: [{ item_ids: items, question: "Which exit code for a missing file?", steps: [1], topic: "other", kind: "person", options: [{ label: "1", decision: "Exit 1 when the file is missing.", changes: "Same as problems found." }, { label: "2", decision: "Exit 2 when the file is missing.", changes: "Bad usage." }], recommended: 0, reason: "Simple." }] }));
    }
    if (tag("revise")) return reply(JSON.stringify({ spec_md: PLANNER_SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: PLANNER_STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"), agents_md: PLANNER_AGENTS, changes: [] }));
    if (tag("outline")) return reply(plannerOutlineAnswer(String(j.model ?? ""), String(j.model ?? "")));
    if (tag("outline-diff")) return reply(OUTDIFF_ANSWER);
    if (tag("acceptance")) return reply(ACCEPTANCE_ANSWER);
    if (tag("choices")) return reply(CHOICES_ANSWER);
    if (tag("stranger")) return reply(STRANGER_ANSWER);
    if (tag("revise")) return reply(REVISE_ANSWER);
    if (j.system.includes("You draft the Design section")) {
      const answered = userText.includes("ANSWERS TO EARLIER QUESTIONS");
      return reply(JSON.stringify({ design: [{ text: "Shows a list of todo items on one screen, stored in SQLite." }, { text: "A restart keeps every saved item." }], questions: answered ? [] : ["Which database should store the todos?"] }));
    }
    if (j.system.includes("You write BUILD.md")) return reply(PLAN);
    if (j.system.includes("MISSING")) return reply(JSON.stringify({ items: [{ kind: "milestone", text: "Deploy the todo app to a free host", done_when: "a public URL serves the app" }] }));
    if (j.system.includes("was just merged")) return reply('{"milestone":"M1","decision":"Render lists with plain DOM, no framework","question":null,"confidence":"high","reason":"The list now renders items."}');
    return reply('{"verdict":"ok","confidence":"high","reason":"fine"}');
  }
  send(404, { error: u });
}).listen(Number(process.env.MOCK_PORT ?? 3222), () => console.log("mocks up"));
