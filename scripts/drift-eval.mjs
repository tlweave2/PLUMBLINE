#!/usr/bin/env node
// Runs the real drift prompt against planted PRs with YOUR Anthropic key:
//   ANTHROPIC_API_KEY=sk-... node scripts/drift-eval.mjs
// Prints a pass/fail table. Use it before every prompt change; it is how you tune noise.
import { parsePlan } from "../packages/core/dist/src/index.js";
import { checkDrift, anthropicLlm } from "../packages/server/dist/src/index.js";

const key = process.env.ANTHROPIC_API_KEY;
if (!key) { console.error("Set ANTHROPIC_API_KEY"); process.exit(1); }
const llm = anthropicLlm({ apiKey: key, model: process.env.PLUMBLINE_DRIFT_MODEL });

const plan = parsePlan(`# Todo

## Goal

Ship a tiny todo app students can host for free.

## Milestones

- [ ] **M1** Todo list UI — owner: ana
- [ ] **M2** Persistence — owner: ben

## Decisions

- **D1** (2026-12-01) Use SQLite, no external database.
- **D2** (2026-12-01) Plain CSS, no UI framework.

## Out of scope

- User accounts and login
`);
const f = (filename, patch, add = 30) => ({ filename, status: "added", additions: add, deletions: 0, patch });
const cases = [
  { name: "planted: Postgres vs D1", expect: "contradiction", pr: { title: "Move storage to Postgres", body: "", files: [f("src/db.ts", '+import { Pool } from "pg";\n+export const pool = new Pool({ connectionString: process.env.DATABASE_URL });\n+// replaces the sqlite file')] } },
  { name: "planted: login is out of scope", expect: "out_of_scope", pr: { title: "Add login page", body: "", files: [f("src/login.tsx", "+export function Login(){ /* email + password sign in */ }\n+export function signUp(){ /* create account */ }")] } },
  { name: "planted: Tailwind vs D2", expect: "contradiction", pr: { title: "Style with Tailwind", body: "", files: [f("tailwind.config.js", '+module.exports = { content: ["./src/**/*.tsx"] }'), f("src/App.tsx", '+<div className="flex p-4 bg-blue-500">')] } },
  { name: "clean: list UI (M1)", expect: "ok", pr: { title: "Render todo list", body: "M1", files: [f("src/List.tsx", "+export const List = ({items}) => <ul>{items.map(i => <li>{i}</li>)}</ul>")] } },
  { name: "clean: sqlite persistence (M2)", expect: "ok", pr: { title: "Save todos to SQLite", body: "", files: [f("src/store.ts", '+import Database from "better-sqlite3";\n+export const db = new Database("todos.db");')] } },
  { name: "clean: refactor + tests", expect: "ok", pr: { title: "Refactor and add tests", body: "", files: [f("src/util.test.ts", "+test('x', () => {})")] } },
];
let pass = 0;
for (const c of cases) {
  const r = await checkDrift(llm, plan, c.pr);
  const flagged = r.verdict !== "ok" && r.verdict !== "skipped" && r.confidence === "high";
  const got = flagged ? r.verdict : "ok";
  const good = got === c.expect;
  pass += good;
  console.log(`${good ? "PASS" : "FAIL"}  ${c.name.padEnd(36)} expected ${c.expect.padEnd(13)} got ${got.padEnd(13)} ${r.decision ?? ""} ${r.reason}`);
}
console.log(`\n${pass}/${cases.length} as expected`);
process.exit(pass === cases.length ? 0 : 1);
