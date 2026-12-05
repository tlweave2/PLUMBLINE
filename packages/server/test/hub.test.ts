import test, { after } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SKELETON, parsePlan } from "@plumbline/core";
import { openPglite, migrate, Hub, handleMcp, handlePlanApi } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

async function hub() {
  const db = await openPglite();
  dbs.push(db);
  await migrate(db);
  return new Hub(db, () => new Date("2026-12-05T12:00:00Z"));
}

test("two laptops, one team: logs and questions land in one merged plan", async () => {
  const h = await hub();
  const { team, token } = await h.createTeam("Capstone A", "acme/app");
  await h.pushPlan(team, SKELETON("Capstone A"));
  const fetchImpl = ((input: any, init: any) => handleMcp(h, new Request(input, init))) as typeof fetch;

  const connect = async () => {
    const c = new Client({ name: "laptop", version: "0" });
    await c.connect(new StreamableHTTPClientTransport(new URL("http://x/mcp"), { fetch: fetchImpl, requestInit: { headers: { authorization: `Bearer ${token}` } } }));
    return c;
  };
  const [a, b] = [await connect(), await connect()];
  await a.callTool({ name: "log_change", arguments: { summary: "from laptop A", milestone: "M1", author: "ana/claude" } });
  await b.callTool({ name: "log_change", arguments: { summary: "from laptop B", author: "ben/cursor" } });
  await b.callTool({ name: "raise_question", arguments: { question: "Which host?", author: "ben/cursor" } });
  const r: any = await a.callTool({ name: "get_plan", arguments: {} });
  const plan = parsePlan(r.content[0].text.split("\n---\n")[1]);
  assert.deepEqual(plan.log.map((e) => e.author), ["ana/claude", "ben/cursor"]);
  assert.equal(plan.questions[0].text, "Which host?");
  assert.equal(plan.questions[0].raisedBy, "ben/cursor");
});

test("wrong or missing token is rejected and teams are isolated", async () => {
  const h = await hub();
  const one = await h.createTeam("One");
  const two = await h.createTeam("Two");
  await h.pushPlan(one.team, SKELETON("One"));
  await h.pushPlan(two.team, SKELETON("Two"));
  const no = await handleMcp(h, new Request("http://x/mcp", { method: "POST", body: "{}" }));
  assert.equal(no.status, 401);
  const bad = await handleMcp(h, new Request("http://x/mcp", { method: "POST", body: "{}", headers: { authorization: "Bearer plm_nope" } }));
  assert.equal(bad.status, 401);
  await h.backendFor(one.team).logChange({ time: "t", author: "a", summary: "only one", files: [] });
  assert.equal((await h.merged((await h.teamById(two.team.id))!)).plan.log.length, 0);
  assert.equal((await h.merged((await h.teamById(one.team.id))!)).plan.log.length, 1);
});

test("push imports locally-written log entries once, and pull returns the merge", async () => {
  const h = await hub();
  const { team, token } = await h.createTeam("T");
  const local = SKELETON("T") + "\n- [2026-12-05T09:00:00Z] **ana/claude** M1 — local entry (files: a.ts)\n";
  const put = (md: string) => handlePlanApi(h, new Request("http://x/api/plan", { method: "PUT", body: md, headers: { authorization: `Bearer ${token}` } }));
  const r1: any = await (await put(local)).json();
  assert.equal(r1.imported.log, 1);
  const r2: any = await (await put(local)).json();
  assert.equal(r2.imported.log, 0);
  await h.backendFor(team).logChange({ time: "2026-12-05T10:00:00Z", author: "ben/cursor", summary: "remote entry", files: [] });
  const got = await (await handlePlanApi(h, new Request("http://x/api/plan", { headers: { authorization: `Bearer ${token}` } }))).text();
  assert.equal(parsePlan(got).log.length, 2);
  const junk = await put("hello");
  assert.equal(junk.status, 400);
});

test("get_plan before any push gives a helpful error", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Empty");
  await assert.rejects(() => h.backendFor(team).read(), /plumbline-mcp push/);
});

test("concurrent raise_question calls get distinct numbers", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Q");
  await h.pushPlan(team, SKELETON("Q"));
  const b = h.backendFor(team);
  const qs = await Promise.all(["a", "b", "c", "d"].map((t) => b.raiseQuestion(t, "x", "d")));
  assert.equal(new Set(qs.map((q) => q.number)).size, 4);
});
