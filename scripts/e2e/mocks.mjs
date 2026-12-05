import http from "node:http"; import fs from "node:fs";
const PLAN = `# Todo App

## Goal

A tiny todo app students can host for free, with persistence.

## Milestones

- [ ] **M1** List UI — owner: unassigned — done when: items render
- [ ] **M2** Persistence — owner: unassigned — done when: items survive a restart

## Decisions

- **D1** (2026-12-05) Use SQLite, no external database.

## Out of scope

- User accounts and login
- Mobile app

## Open questions

## Agent log
`;
const comments = []; const seen = [];
http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const send = (code, obj, raw) => { res.writeHead(code, { "content-type": raw ? "text/plain" : "application/json" }); res.end(raw ?? JSON.stringify(obj)); };
  const u = req.url;
  if (u === "/__seen") return send(200, seen);
  if (u.startsWith("/app/installations/")) return send(201, { token: "ghs_x", expires_at: new Date(Date.now() + 3600e3).toISOString() });
  if (u === "/repos/acme/app") return send(200, { default_branch: "main" });
  if (u.startsWith("/repos/acme/app/git/trees/")) return send(200, { tree: [{ type: "blob", path: "package.json" }, { type: "blob", path: "src/index.ts" }, { type: "blob", path: "README.md" }] });
  if (u.startsWith("/repos/acme/app/contents/package.json")) return send(200, null, '{"name":"todo","dependencies":{"better-sqlite3":"9"}}');
  if (u.startsWith("/repos/acme/app/contents/README.md")) return send(200, null, "# Todo\nA todo app.");
  if (u.startsWith("/repos/acme/app/contents/BUILD.md")) return send(200, null, PLAN);
  if (u.startsWith("/repos/acme/app/commits")) return send(200, [{ commit: { message: "init todo app\n\nbody" } }]);
  if (/\/pulls\/6$/.test(u)) return send(200, { title: "Render the todo list", body: "", user: { login: "ana" }, merged: true });
  if (/\/pulls\/6\/files/.test(u)) return send(200, [{ filename: "src/List.tsx", status: "added", additions: 70, deletions: 0, patch: "+export const List = () => null" }]);
  if (u === "/v1/messages") {
    const j = JSON.parse(body); seen.push({ system: j.system.slice(0, 40), user: j.messages[0].content.slice(0, 2000) });
    if (j.system.includes("You write BUILD.md")) return send(200, { content: [{ type: "text", text: PLAN }] });
    if (j.system.includes("MISSING")) return send(200, { content: [{ type: "text", text: JSON.stringify({ items: [{ kind: "milestone", text: "Deploy the todo app to a free host", done_when: "a public URL serves the app" }] }) }] });
    if (j.system.includes("was just merged")) return send(200, { content: [{ type: "text", text: '{"milestone":"M1","completes_milestone":true,"decision":null,"question":null,"confidence":"high","reason":"The list now renders items."}' }] });
    return send(200, { content: [{ type: "text", text: '{"verdict":"ok","confidence":"high","reason":"fine"}' }] });
  }
  send(404, { error: u });
}).listen(3222, () => console.log("mocks up"));
