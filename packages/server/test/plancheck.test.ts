import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, handlePlanCheck } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const report = {
  repo: "acme/app",
  commit: "abc1234",
  summary: "1 disagreement(s): export 1",
  findings: [{ check: "export", update: "either", where: "BUILD_STEPS.md: step 1", text: "Step 1's Interfaces line names count, but the file does not export it." }],
};

test("POST /api/plan-check needs a valid agent token, validates the body and stores the report", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team, token } = await hub.createTeam("Check", "acme/app");
  const post = (body: unknown, auth?: string) => handlePlanCheck(hub, new Request("http://x/api/plan-check", { method: "POST", headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify(body) }));
  assert.equal((await post(report)).status, 401);
  assert.equal((await post(report, "plm_wrong")).status, 401);
  assert.equal((await post({ repo: "acme/app" }, token)).status, 400);
  assert.equal((await post({ ...report, findings: [{ check: "export" }] }, token)).status, 400);
  assert.equal((await post({ ...report, repo: "acme/other" }, token)).status, 400);
  const ok = await post(report, token);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { stored: true });
  const latest = await hub.latestPlanCheck(team.id);
  assert.equal(latest?.repo, "acme/app");
  assert.equal(latest?.commit, "abc1234");
  assert.equal(latest?.summary, report.summary);
  assert.equal(latest?.findings[0].check, "export");
  assert.equal(await hub.latestPlanCheck((await hub.createTeam("Other", "acme/other")).team.id), undefined);
});
