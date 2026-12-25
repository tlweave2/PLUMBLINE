import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, handleMilestones, handleMilestoneCheck, handleCheckReport, latestAgentReports, runUrlChecks, validateCheckUrl, type GithubApi } from "../src/index.js";
import { parsePlan } from "@onplan/core";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const PLAN = `# Word count

## Goal
A small tool that counts words.

## Design

- **S1** Shows the word count for a file in one line.
- **S2** Prints a clear error when the file is missing.

## Milestones

- [ ] **M1** Count words — owner: agent — delivers: S1 — check: \`npm test\` — done when: the count prints
- [ ] **M2** Missing file — owner: agent — delivers: S2 — check: \`npm test\` — done when: the error prints

## Decisions

- **D1** (2026-12-22) Plain Node.

## Out of scope

- Counting lines

## Open questions

## Agent log
`;

async function setup(plan = PLAN) {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team, token } = await hub.createTeam("Milestones", "acme/ms");
  await hub.pushPlan(team, plan);
  return { hub, team, token };
}

const auth = (token?: string): Record<string, string> => (token ? { authorization: `Bearer ${token}` } : {});
const post = (hub: Hub, body: unknown, token?: string, deps = {}) =>
  handleMilestoneCheck(hub, new Request("http://x/api/milestone-check", { method: "POST", headers: { "content-type": "application/json", ...auth(token) }, body: JSON.stringify(body) }), deps);

test("milestones endpoints need a valid agent token and the project's linked repo", async () => {
  const { hub, team, token } = await setup();
  assert.equal((await handleMilestones(hub, new Request("http://x/api/milestones"))).status, 401);
  const list = await handleMilestones(hub, new Request("http://x/api/milestones", { headers: auth(token) }));
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), { milestones: [{ id: "M1", title: "Count words", check: "npm test" }, { id: "M2", title: "Missing file", check: "npm test" }] });
  assert.equal((await post(hub, { repo: "acme/ms", commit: "a", results: [{ milestone: "M1", passed: true }] })).status, 401);
  assert.equal((await post(hub, { repo: "acme/other", commit: "a", results: [{ milestone: "M1", passed: true }] }, token)).status, 400);
  assert.equal((await post(hub, { repo: "acme/ms", commit: "a", results: [{ milestone: "M9", passed: true }] }, token)).status, 400);
  assert.equal((await post(hub, { repo: "acme/ms", commit: "a", results: [{ milestone: "M1" }] }, token)).status, 400);
  assert.equal(team.repo, "acme/ms");
});

test("a commit not on the default branch is refused when the App is installed", async () => {
  const { hub, team, token } = await setup();
  await hub.setInstallation(team.id, 9);
  const gh = {
    async getFile() { return undefined; },
    async getRepo() { return { defaultBranch: "main" }; },
    async getBranchHead() { return { sha: "headsha" }; },
    async compareStatus(_r: string, b: string) { return b === "othersha" ? "diverged" : "ahead"; },
  } as unknown as GithubApi;
  const bad = await post(hub, { repo: "acme/ms", commit: "othersha", results: [{ milestone: "M1", passed: true }] }, token, { github: gh });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /default branch/);
  const good = await post(hub, { repo: "acme/ms", commit: "headsha", results: [{ milestone: "M1", passed: true }] }, token, { github: gh });
  assert.equal(good.status, 200);
  assert.deepEqual(await good.json(), { stored: 1 });
});

test("a pass ticks a milestone only when its Design items exist, releases claims and logs; a fail stores the output tail", async () => {
  const { hub, team, token } = await setup(PLAN.replace("- **S2** Prints a clear error when the file is missing.\n", ""));
  await hub.db.query(`insert into claims (team_id, milestone, claimant, claimed_at, expires_at) values ($1,'M1','ana','2026-12-22T00:00:00Z','2026-12-23T00:00:00Z')`, [team.id]);
  const tail = "x".repeat(2500) + "BOOM-END";
  const r = await post(hub, { repo: "acme/ms", commit: "abc1234", results: [{ milestone: "M1", passed: true }, { milestone: "M2", passed: true }] }, token);
  assert.equal(r.status, 200);
  let fresh = (await hub.teamById(team.id))!;
  let plan = parsePlan(fresh.planMd);
  const m1 = plan.milestones.find((m) => m.id === "M1")!;
  assert.equal(m1.done, true);
  assert.equal(m1.checkPassed, true);
  assert.equal(m1.checkAt, hub.today());
  const m2 = plan.milestones.find((m) => m.id === "M2")!;
  assert.equal(m2.done, false, "M2 delivers S2 which does not exist, so it stays open");
  const logs = await hub.db.query(`select summary, milestone from log_entries where team_id = $1 and summary like 'Check passed%'`, [team.id]);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].summary, "Check passed for M1 at abc1234");
  const claim = (await hub.db.query(`select released_at from claims where team_id = $1`, [team.id]))[0];
  assert.ok(claim.released_at, "claim released");

  const fail = await post(hub, { repo: "acme/ms", commit: "def5678", results: [{ milestone: "M2", passed: false, outputTail: tail }] }, token);
  assert.equal(fail.status, 200);
  fresh = (await hub.teamById(team.id))!;
  plan = parsePlan(fresh.planMd);
  const failed = plan.milestones.find((m) => m.id === "M2")!;
  assert.equal(failed.done, false);
  assert.equal(failed.checkPassed, false);
  assert.equal(failed.checkOutput, tail.slice(-2000));
  assert.match(failed.checkOutput!, /BOOM-END$/);
});

test("URL checks refuse localhost and private addresses and pass on 2xx", async () => {
  for (const bad of ["http://localhost/x", "http://127.0.0.1/x", "http://10.0.0.5/x", "http://172.16.1.1/x", "http://192.168.1.1/x", "http://169.254.169.254/latest", "http://[::1]/x"]) {
    assert.throws(() => validateCheckUrl(bad), /public host/, bad);
  }
  const plan = PLAN.replace("check: `npm test` — done when: the count prints", "check: https://example.com/health — done when: the count prints").replace("check: `npm test` — done when: the error prints", "check: http://localhost:3000/health — done when: the error prints");
  const { hub, team } = await setup(plan);
  const called: string[] = [];
  const results = await runUrlChecks(hub, team.id, { fetchImpl: (async (url: any) => { called.push(String(url)); return new Response("ok", { status: 200 }); }) as typeof fetch });
  assert.deepEqual(called, ["https://example.com/health"]);
  assert.equal(results.find((r) => r.milestone === "M1")?.passed, true);
  assert.equal(results.find((r) => r.milestone === "M2")?.passed, false);
  const fresh = (await hub.teamById(team.id))!;
  const m1 = parsePlan(fresh.planMd).milestones.find((m) => m.id === "M1")!;
  assert.equal(m1.done, true);
});

test("agent-reported check results (report_check and /api/check-report) never tick a milestone", async () => {
  const { hub, team, token } = await setup();
  const postReport = (body: unknown, t?: string) => handleCheckReport(hub, new Request("http://x/api/check-report", { method: "POST", headers: { "content-type": "application/json", ...auth(t) }, body: JSON.stringify(body) }));
  assert.equal((await postReport({ milestone: "M1", command: "npm test", passed: true })).status, 401);
  assert.equal((await postReport({ milestone: "M1", passed: true }, token)).status, 400);
  assert.equal((await postReport({ milestone: "M1", command: "npm test", passed: true }, token)).status, 200);
  assert.equal((await postReport({ milestone: "M1", command: "npm test", passed: false, outputTail: "oops" }, token)).status, 200);
  const reports = await latestAgentReports(hub, team.id);
  assert.equal(reports.M1.passed, false);
  assert.equal(reports.M1.outputTail, "oops");
  assert.equal(reports.M1.source, "hook");
  const fresh = (await hub.teamById(team.id))!;
  assert.equal(parsePlan(fresh.planMd).milestones.find((m) => m.id === "M1")!.done, false);
});
