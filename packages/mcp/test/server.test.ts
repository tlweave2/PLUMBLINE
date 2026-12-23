import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SKELETON, parsePlan } from "@onplan/core";
import { PlanStore } from "@onplan/core/store";
import { createServer } from "../src/server.js";

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, SKELETON("Demo"));
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent", now: () => new Date("2026-12-05T10:00:00.123Z") });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, file, dir };
}
const textOf = (r: any) => r.content[0].text as string;

test("lists the three tools", async () => {
  const { client } = await setup();
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["get_plan", "log_change", "raise_question", "report_check"]);
});

test("get_plan returns summary and markdown", async () => {
  const { client } = await setup();
  const r = await client.callTool({ name: "get_plan", arguments: {} });
  assert.match(textOf(r), /Demo: 0\/1 milestones/);
  assert.match(textOf(r), /## Out of scope/);
});

test("log_change appends to BUILD.md and validates milestone", async () => {
  const { client, file } = await setup();
  const ok = await client.callTool({ name: "log_change", arguments: { summary: "Added thing", milestone: "M1", files: ["a.ts"] } });
  assert.ok(!ok.isError);
  const plan = parsePlan(await readFile(file, "utf8"));
  assert.deepEqual(plan.log[0], { time: "2026-12-05T10:00:00Z", author: "tester/agent", milestone: "M1", summary: "Added thing", files: ["a.ts"] });
  const bad = await client.callTool({ name: "log_change", arguments: { summary: "x", milestone: "M9" } });
  assert.equal(bad.isError, true);
  assert.equal(parsePlan(await readFile(file, "utf8")).log.length, 1);
});

test("raise_question adds a numbered question", async () => {
  const { client, file } = await setup();
  await client.callTool({ name: "raise_question", arguments: { question: "Which database?", author: "ana/claude" } });
  const q = parsePlan(await readFile(file, "utf8")).questions[0];
  assert.equal(q.id, "Q1");
  assert.equal(q.raisedBy, "ana/claude");
});

test("real stdio process end to end (the way an agent runs it)", async () => {
  const { file, dir } = await setup();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve("dist/src/cli.js"), "--file", file],
    env: { ...(process.env as Record<string, string>), ONPLAN_AUTHOR: "stdio/agent" },
    cwd: dir,
  });
  const client = new Client({ name: "t", version: "0" });
  await client.connect(transport);
  await client.callTool({ name: "log_change", arguments: { summary: "via stdio" } });
  await client.close();
  assert.equal(parsePlan(await readFile(file, "utf8")).log[0].author, "stdio/agent");
});

test("local get_plan includes the Agent files line when findings are passed", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, SKELETON("Demo"));
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent", agentFiles: [{ level: "block", code: "A1", message: "Add a test command." }] });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const text = textOf(await client.callTool({ name: "get_plan", arguments: {} }));
  assert.match(text, /Agent files: 1 blocking problems/);
  assert.match(text, /- A1 Add a test command\./);
  await client.close();
});

test("local get_plan starts with the not-locked warning when planNotLocked is set", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, SKELETON("Demo"));
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent", planNotLocked: true });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const text = textOf(await client.callTool({ name: "get_plan", arguments: {} }));
  assert.match(text, /^Plan not locked: don't start building yet\./);
  await client.close();
});

test("get_plan returns the next failing check or unbuilt design item, and log_change says what is still left", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-design-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, "# Demo\n\n## Goal\n\nA tiny todo app that students can host for free.\n\n## Design\n\n- **S1** Shows a list of todos on one screen.\n- **S2** A restart keeps every saved item.\n\n## Milestones\n\n- [ ] **M1** List UI — owner: ana — delivers: S1 — check: `npm test` — done when: items render\n- [ ] **M2** Save — owner: ben — delivers: S2 — check: `npm test` — done when: items persist\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite.\n\n## Out of scope\n\n- Login\n");
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const gp = textOf(await client.callTool({ name: "get_plan", arguments: {} }));
  assert.match(gp, /Next: Milestone M1 List UI: check npm test has not passed/);
  assert.match(gp, /Design: 0\/2 items built\./);
  const lc = textOf(await client.callTool({ name: "log_change", arguments: { summary: "started the list", milestone: "M1" } }));
  assert.match(lc, /Still left: Milestone M1 List UI: check npm test has not passed/);
  assert.match(lc, /Still unbuilt Design items: S1, S2/);
  await client.close();
});

test("get_plan Next and log_change Still left include the last failing output tail", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-tail-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, "# Demo\n\n## Goal\n\nA tiny todo app for students.\n\n## Design\n\n- **S1** Shows a list of todos on one screen.\n\n## Milestones\n\n- [ ] **M1** List UI — owner: ana — delivers: S1 — check: `npm test` — check result: fail (2026-12-22) — check output: TypeError: boom at list.ts:3 — done when: items render\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite.\n\n## Out of scope\n\n- Login\n");
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const gp = textOf(await client.callTool({ name: "get_plan", arguments: {} }));
  assert.match(gp, /Next: Milestone M1 List UI: check npm test has not passed.*Last output: TypeError: boom at list\.ts:3/);
  const lc = textOf(await client.callTool({ name: "log_change", arguments: { summary: "tried", milestone: "M1" } }));
  assert.match(lc, /Still left: Milestone M1 List UI: check npm test has not passed.*Last output: TypeError: boom at list\.ts:3/);
  await client.close();
});

test("an old plan without a Design section keeps working and says how to add one", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-old-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, "# Old\n\n## Milestones\n\n- [ ] **M1** Old — owner: x — done when: y\n\n## Decisions\n\n- **D1** (2026-12-01) Keep it.\n");
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const gp = textOf(await client.callTool({ name: "get_plan", arguments: {} }));
  assert.match(gp, /Design: no Design section yet/);
  assert.match(gp, /Next: Milestone M1 Old/);
  const lc = textOf(await client.callTool({ name: "log_change", arguments: { summary: "work" } }));
  assert.match(lc, /Still left: Milestone M1 Old/);
  await client.close();
});

test("get_plan starts with a work order for the next milestone and cuts a huge plan at 30 KB", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-work-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, "# Demo\n\n## Goal\n\nA tiny todo app for students.\n\n## Design\n\n- **S1** Shows a list of todos on one screen (D1).\n\n## Milestones\n\n- [ ] **M1** List UI — owner: ana — delivers: S1 — check: `npm test` — done when: items render\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite.\n\n## Out of scope\n\n- Login\n");
  const server = createServer(new PlanStore(file), { defaultAuthor: "tester/agent" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const text = textOf(await client.callTool({ name: "get_plan", arguments: {} }));
  assert.match(text, /^## Work order\nMilestone: M1 List UI/);
  assert.match(text, /Delivers Design items:\n- S1: Shows a list of todos/);
  assert.match(text, /Check: npm test/);
  assert.match(text, /Decisions:\n- D1: Use SQLite\./);
  assert.match(text, /Out of scope:\n- Login/);
  assert.match(text, /Write M1 to \.onplan\/current-milestone/);
  assert.match(text, /The PR title starts with "M1:"/);
  assert.match(text, /\n---\n/);
  await client.close();

  const big = "# Demo\n\n## Goal\n\n" + "x".repeat(35_000) + "\n";
  const file2 = path.join(dir, "BIG.md");
  await writeFile(file2, big);
  const server2 = createServer(new PlanStore(file2), { defaultAuthor: "tester/agent" });
  const [c, d] = InMemoryTransport.createLinkedPair();
  const client2 = new Client({ name: "t2", version: "0" });
  await Promise.all([server2.connect(c), client2.connect(d)]);
  const text2 = textOf(await client2.callTool({ name: "get_plan", arguments: {} }));
  assert.match(text2, /cut at 30 KB/);
  assert.ok(text2.length < 35_000);
  await client2.close();
});

test("report_check records an agent-reported result and never ticks a milestone", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "plm-report-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, "# Demo\n\n## Goal\n\nA tiny todo app for students.\n\n## Design\n\n- **S1** Shows a list of todos on one screen.\n\n## Milestones\n\n- [ ] **M1** List UI — owner: ana — delivers: S1 — check: `npm test` — done when: items render\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite.\n\n## Out of scope\n\n- Login\n");
  const seen: any[] = [];
  const backend = {
    read: async () => { const md = await readFile(file, "utf8"); return { md, plan: parsePlan(md) }; },
    logChange: async (e: any) => e,
    raiseQuestion: async (t: string, by: string, date: string) => ({ id: "Q1", number: 1, status: "open" as const, text: t, raisedBy: by, date }),
    reportCheck: async (r: any) => { seen.push(r); },
  };
  const server = createServer(backend as any, { defaultAuthor: "tester/agent" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name: "report_check", arguments: { milestone: "M1", command: "npm test", passed: true, outputTail: "ok" } });
  assert.match(textOf(r), /agent says pass for M1/);
  assert.deepEqual(seen, [{ milestone: "M1", command: "npm test", passed: true, outputTail: "ok" }]);
  const bad = await client.callTool({ name: "report_check", arguments: { milestone: "M9", command: "npm test", passed: true } });
  assert.equal(bad.isError, true);
  assert.equal(parsePlan(await readFile(file, "utf8")).milestones[0].done, false);
  await client.close();
});
