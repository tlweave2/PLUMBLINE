import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { openPglite, migrate, Hub, recordUsage, spentThisMonth, assertBudget, meteredLlm, budgetUsd, priceFor, handleGithubWebhook, type GithubApi, type Llm } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

async function hub(): Promise<Hub> {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  return new Hub(db);
}

test("recordUsage prices tokens, sums the month and honors ONPLAN_PRICES", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Usage", "acme/usage");
  assert.deepEqual(priceFor("claude-sonnet-5-6", {}), { input: 2, output: 10 });
  const usd = await recordUsage(h, team.id, "claude-sonnet-5-6", { inputTokens: 1_000_000, outputTokens: 1_000_000 }, "generate", {});
  assert.equal(usd, 12);
  await recordUsage(h, team.id, "claude-haiku-5-5", { inputTokens: 2_000_000, outputTokens: 1_000_000 }, "drift", {});
  assert.equal(await spentThisMonth(h, team.id), 12 + 7);
  const row = (await h.db.query(`select * from llm_usage where team_id = $1 order by id limit 1`, [team.id]))[0];
  assert.equal(row.source, "generate");
  assert.equal(Number(row.input_tokens), 1_000_000);
  const custom = { ONPLAN_PRICES: JSON.stringify({ "claude-sonnet-5-6": { input: 1, output: 2 } }) };
  assert.deepEqual(priceFor("claude-sonnet-5-6", custom), { input: 1, output: 2 });
  assert.equal(await recordUsage(h, team.id, "claude-sonnet-5-6", { inputTokens: 1_000_000, outputTokens: 1_000_000 }, "review", custom), 3);
});

test("assertBudget refuses over the monthly limit and meteredLlm records usage with its source", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Budget", "acme/budget");
  assert.equal(budgetUsd({}), 25);
  const fake: Llm = async (_s, _u, o) => {
    o?.onUsage?.({ model: "claude-sonnet-5-6", inputTokens: 1000, outputTokens: 500 });
    return "ok";
  };
  const llm = meteredLlm(h, team.id, "generate", fake, {});
  assert.equal(await llm("s", "u"), "ok");
  const row = (await h.db.query(`select * from llm_usage where team_id = $1`, [team.id]))[0];
  assert.equal(row.source, "generate");
  assert.equal(Number(row.input_tokens), 1000);
  assert.equal(Number(row.output_tokens), 500);
  assert.ok(Math.abs(Number(row.usd) - (1000 * 2 + 500 * 10) / 1_000_000) < 1e-12);
  await recordUsage(h, team.id, "claude-sonnet-5-6", { inputTokens: 0, outputTokens: 0 }, "seed", {});
  await h.db.query(`update llm_usage set usd = 30 where team_id = $1`, [team.id]);
  await assert.rejects(() => assertBudget(h, team.id, {}), /This project has used its \$25 AI budget for this month\./);
  await assert.rejects(() => llm("s", "u"), /This project has used its \$25 AI budget for this month\./);
});

test("a PR drift check skips the model call when the project is over budget and logs an event", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Drift budget", "acme/demo");
  const plan = "# Demo\n\n## Goal\n\nx\n\n## Milestones\n\n- [ ] **M1** A — owner: x\n\n## Decisions\n\n- **D1** (2026-12-01) Use SQLite — because simple.\n\n## Out of scope\n\n- Login\n\n## Open questions\n\n## Agent log\n";
  await h.pushPlan(team, plan);
  await h.setSourceOfTruth(team.id, "hosted");
  await recordUsage(h, team.id, "claude-haiku-5-5", { inputTokens: 0, outputTokens: 0 }, "seed", {});
  await h.db.query(`update llm_usage set usd = 30 where team_id = $1`, [team.id]);
  let called = 0;
  const gh: GithubApi = {
    async getFile() { return undefined; },
    async getPull() { return { title: "M1: Change", body: "", files: [{ filename: "src/a.ts", status: "modified", additions: 40, deletions: 0, patch: "+code" }] }; },
    async upsertComment() { return "1"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "x"; },
  };
  const llm: Llm = async () => { called++; return '{"verdict":"ok","confidence":"high","reason":"fine"}'; };
  const raw = JSON.stringify({ action: "opened", installation: { id: 7 }, repository: { full_name: "acme/demo" }, pull_request: { number: 1, draft: false, user: { type: "User" }, base: { ref: "main", sha: "b" }, head: { ref: "f", sha: "h" } } });
  const res = await handleGithubWebhook(h, new Request("http://x/api/github", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(raw).digest("hex") } }), { secret: "whsec", baseUrl: "https://pl.test", llm, github: () => gh });
  assert.deepEqual(await res.json(), { skipped: "budget" });
  assert.equal(called, 0);
  const events = await h.db.query(`select type from events where team_id = $1 and type = 'drift_budget_skipped'`, [team.id]);
  assert.equal(events.length, 1);
});
