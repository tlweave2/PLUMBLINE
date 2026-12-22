import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, handleRaceUpload } from "../src/index.js";
import type { RaceResult } from "@plumbline/mcp";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const result = (i: number): RaceResult => ({ step: 1, agent: `agent-${i}`, passed: i % 2 === 0, seconds: i, costUsd: 0.01, inputTokens: 10, outputTokens: 2, files: ["a.ts"], added: 3, removed: 1, branch: `race/step-1-agent-${i}`, exitCode: 0, timedOut: false });

test("POST /api/races needs a valid agent token, validates the body and stores results", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team, token } = await hub.createTeam("Race", "acme/race");
  const post = (body: unknown, auth?: string) => handleRaceUpload(hub, new Request("http://x/api/races", { method: "POST", headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify(body) }));
  assert.equal((await post({ results: [result(1)] })).status, 401);
  assert.equal((await post({ results: [result(1)] }, "plm_wrong")).status, 401);
  assert.equal((await post({ results: "nope" }, token)).status, 400);
  assert.equal((await post({ results: [{ step: 1 }] }, token)).status, 400);
  const ok = await post({ results: [result(1), result(2)] }, token);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { stored: 2 });
  const rows = await hub.recentRaceResults(team.id);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].agent, "agent-2");
  assert.equal(rows[0].passed, true);
  assert.equal(rows[1].agent, "agent-1");
});

test("the Scoreboard keeps the last 20 results", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Many", "acme/many");
  await hub.storeRaceResults(team.id, Array.from({ length: 22 }, (_, i) => result(i + 1)));
  const rows = await hub.recentRaceResults(team.id);
  assert.equal(rows.length, 20);
  assert.equal(rows[0].agent, "agent-22");
  assert.equal(rows[19].agent, "agent-3");
});
