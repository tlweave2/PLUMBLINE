import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, getRepoState, buildMissionRows, saveDeploySetting, type GithubApi } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

function fakeGh(over: Partial<GithubApi> = {}, runs: Record<string, { status: string; conclusion: string | null }[]> = {}) {
  const calls = { repo: 0 };
  const gh: GithubApi = {
    async getFile() { return undefined; },
    async getPull() { return { title: "", body: "", files: [] }; },
    async upsertComment() { return "1"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "x"; },
    async getRepo() { calls.repo++; return { defaultBranch: "main" }; },
    async getBranchHead() { return { sha: "head1" }; },
    async listBranches() { return ["main"]; },
    async listOpenPulls() {
      const day = 86400000;
      const now = Date.now();
      return [
        { number: 1, headSha: "sha1", updatedAt: new Date(now - 8 * day).toISOString() },
        { number: 2, headSha: "sha2", updatedAt: new Date(now).toISOString() },
        { number: 3, headSha: "sha3", updatedAt: new Date(now).toISOString() },
        { number: 4, headSha: "sha4", updatedAt: new Date(now).toISOString() },
      ];
    },
    async getPullMeta(_r, n) { return { mergeableState: n === 1 ? "dirty" : n === 3 ? "blocked" : "clean" }; },
    async getCheckRuns(_r, sha) { return runs[sha] ?? []; },
    ...over,
  };
  return { gh, calls };
}

test("getRepoState classifies stale, unmergeable, failing CI and drift", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("M", "acme/m");
  await hub.db.query(`insert into drift_checks (team_id, repo, pr_number, verdict, rating_token, created_at) values ($1,'acme/m',1,'contradiction','tok1','2026-12-21T00:00:00Z')`, [team.id]);
  const { gh } = fakeGh({}, {
    sha1: [{ status: "completed", conclusion: "failure" }],
    sha2: [{ status: "in_progress", conclusion: null }],
    sha3: [{ status: "completed", conclusion: "success" }],
  });
  const st = await getRepoState(team.id, { owner: "acme", repo: "m" }, { hub, github: gh, now: new Date() });
  assert.equal(st.defaultBranch, "main");
  assert.equal(st.headSha, "head1");
  assert.equal(st.openPrs, 4);
  assert.equal(st.stale, 1);
  assert.equal(st.unmergeable, 2);
  assert.equal(st.failingCi, 1);
  assert.equal(st.drift, 1);
  assert.ok(st.fetchedAt);
});

test("each failing conclusion counts and pending or passing does not", async () => {
  for (const conclusion of ["failure", "timed_out", "cancelled"]) {
    const db = await openPglite(); dbs.push(db); await migrate(db);
    const hub = new Hub(db);
    const { team } = await hub.createTeam("C", "acme/c");
    const { gh } = fakeGh({ async listOpenPulls() { return [{ number: 1, headSha: "s1", updatedAt: new Date().toISOString() }]; } }, { s1: [{ status: "completed", conclusion }] });
    const st = await getRepoState(team.id, { owner: "acme", repo: "c" }, { hub, github: gh });
    assert.equal(st.failingCi, 1, conclusion);
  }
  for (const run of [[{ status: "in_progress", conclusion: null }], [{ status: "completed", conclusion: "success" }], []]) {
    const db = await openPglite(); dbs.push(db); await migrate(db);
    const hub = new Hub(db);
    const { team } = await hub.createTeam("P", "acme/p");
    const { gh } = fakeGh({ async listOpenPulls() { return [{ number: 1, headSha: "s1", updatedAt: new Date().toISOString() }]; } }, { s1: run });
    const st = await getRepoState(team.id, { owner: "acme", repo: "p" }, { hub, github: gh });
    assert.equal(st.failingCi, 0);
  }
});

test("repo state is cached for 5 minutes, refreshed after, and served stale on GitHub errors", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Cache", "acme/cache");
  const t0 = new Date("2026-12-21T12:00:00Z");
  const { gh, calls } = fakeGh({ async listOpenPulls() { return []; } });
  const s1 = await getRepoState(team.id, { owner: "acme", repo: "cache" }, { hub, github: gh, now: t0 });
  assert.equal(calls.repo, 1);
  const s2 = await getRepoState(team.id, { owner: "acme", repo: "cache" }, { hub, github: gh, now: new Date(t0.getTime() + 60_000) });
  assert.equal(calls.repo, 1);
  assert.equal(s2.fetchedAt, s1.fetchedAt);
  const s3 = await getRepoState(team.id, { owner: "acme", repo: "cache" }, { hub, github: gh, now: new Date(t0.getTime() + 6 * 60_000) });
  assert.equal(calls.repo, 2);
  assert.notEqual(s3.fetchedAt, s1.fetchedAt);
  const failing = fakeGh({ async getRepo() { throw new Error("GitHub repo 500"); } });
  const s4 = await getRepoState(team.id, { owner: "acme", repo: "cache" }, { hub, github: failing.gh, now: new Date(t0.getTime() + 12 * 60_000), force: true });
  assert.equal(s4.fetchedAt, s3.fetchedAt);
});

test("buildMissionRows lists the user's projects with repo state, live deployments and agent files", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ('u_m','m@example.com','x','2026-12-01T00:00:00Z')`);
  const { team } = await hub.createTeam("Mission", "acme/m");
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ('u_m', $1, 'owner')`, [team.id]);
  const { gh } = fakeGh({
    async listOpenPulls() { return [{ number: 1, headSha: "sha1", updatedAt: new Date().toISOString() }]; },
    async getPullMeta() { return { mergeableState: "dirty" }; },
    async listDeployments() { return [{ id: "d1", environment: "production", sha: "dep1", createdAt: "2026-12-20T00:00:00Z" }]; },
    async getDeploymentStatus() { return { state: "success", createdAt: "2026-12-20T00:05:00Z" }; },
    async compareAhead() { return 2; },
  });
  await hub.setDeployConfig(team.id, { deployKind: "github" });
  const now = new Date("2026-12-21T12:00:00Z");
  let rows = await buildMissionRows("u_m", { hub, githubFor: () => gh, now });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].project, "Mission");
  assert.match(rows[0].defaultBranch, /main head1/);
  assert.equal(rows[0].openPrs, 1);
  assert.equal(rows[0].unmergeable, 1);
  assert.equal(rows[0].live[0].commit, "dep1");
  assert.equal(rows[0].live[0].behindBy, 2);
  assert.equal(rows[0].agentFiles, "ready");
  assert.ok(rows[0].updated);

  const secret = "secret-secret-secret-1234";
  await saveDeploySetting(hub, team.id, { kind: "coolify", url: "https://coolify.example.com", token: "tok", appUuid: "app1" }, secret);
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/api/v1/applications/app1")) return Response.json({ name: "onplan-prod" });
    if (url.endsWith("/api/v1/deployments?uuid=app1")) return Response.json([{ commit: "abc1234", status: "finished", finished_at: "2026-12-21T10:00:00Z" }]);
    return new Response("no", { status: 404 });
  };
  await hub.storeAgentCheck(team.id, { repo: "acme/m", ref: "main", commitSha: "s", findings: [{ level: "block", code: "F1", message: "x" }] });
  rows = await buildMissionRows("u_m", { hub, githubFor: () => gh, now, secret, fetchImpl });
  assert.equal(rows[0].live[0].commit, "abc1234");
  assert.equal(rows[0].live[0].environment, "onplan-prod");
  assert.equal(rows[0].agentFiles, "1 blocking");
});
