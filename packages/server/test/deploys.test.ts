import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openPglite, migrate, Hub, readCoolifyDeployment, readGithubDeployments, saveDeploySetting, handleCoolifyNotification, teamCoolifyConfig, openToken, type GithubApi } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("Coolify adapter reads the application and its latest deployment", async () => {
  const seen: { url: string; auth: string | null }[] = [];
  const fetchImpl: typeof fetch = async (input, init = {}) => {
    const url = String(input);
    const headers = init.headers as Record<string, string>;
    seen.push({ url, auth: headers.authorization ?? null });
    if (url.endsWith("/api/v1/applications/app1")) return Response.json({ uuid: "app1", name: "onplan" });
    if (url.endsWith("/api/v1/deployments?uuid=app1")) return Response.json([{ commit: "abc123", status: "finished", finished_at: "2026-12-21T10:00:00Z", created_at: "2026-12-21T09:50:00Z" }]);
    return new Response("no", { status: 404 });
  };
  const d = await readCoolifyDeployment({ url: "https://coolify.example.com/", token: "tok", appUuid: "app1" }, { fetchImpl });
  assert.equal(d.environment, "onplan");
  assert.equal(d.commit, "abc123");
  assert.equal(d.status, "finished");
  assert.equal(d.deployedAt, "2026-12-21T10:00:00Z");
  assert.equal(d.behindBy, 0);
  assert.ok(seen.every((s) => s.auth === "Bearer tok"));
  assert.ok(seen.some((s) => s.url.includes("/api/v1/applications/app1")));
});

test("GitHub Deployments adapter reads environment, commit, status and behind-by count", async () => {
  const gh = {
    async listDeployments() { return [{ id: "1", environment: "production", sha: "dep1", createdAt: "2026-12-20T00:00:00Z" }]; },
    async getDeploymentStatus() { return { state: "success", createdAt: "2026-12-20T00:10:00Z" }; },
    async compareAhead() { return 4; },
  } as unknown as GithubApi;
  const out = await readGithubDeployments({ owner: "acme", repo: "app" }, { github: gh });
  assert.deepEqual(out, [{ environment: "production", commit: "dep1", deployedAt: "2026-12-20T00:10:00Z", status: "success", behindBy: 4 }]);
});

test("the Coolify token is stored sealed and the notification token is hashed", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Deploy", "acme/deploy");
  const secret = "session-secret-for-tests-123456";
  const { hookToken } = await saveDeploySetting(hub, team.id, { kind: "coolify", url: "https://coolify.example.com/", token: "cool-token", appUuid: "app1" }, secret);
  const fresh = (await hub.teamById(team.id))!;
  assert.equal(fresh.deployKind, "coolify");
  assert.equal(fresh.coolifyUrl, "https://coolify.example.com");
  assert.notEqual(fresh.coolifyTokenEnc, "cool-token");
  assert.equal(openToken(fresh.coolifyTokenEnc!, secret), "cool-token");
  assert.match(hookToken!, /^[0-9a-f]{64}$/);
  assert.equal(fresh.coolifyHookHash, createHash("sha256").update(hookToken!).digest("hex"));
  assert.equal(teamCoolifyConfig(fresh, secret)?.token, "cool-token");
});

test("a Coolify notification with a wrong token is 404 and the right token marks the repo state stale", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Notify", "acme/notify");
  const { hookToken } = await saveDeploySetting(hub, team.id, { kind: "coolify", url: "https://coolify.example.com", token: "t", appUuid: "a" }, "secret-secret-secret-1234");
  await hub.db.query(`insert into repo_state (team_id, data, fetched_at) values ($1,'{}','2026-12-21T00:00:00Z')`, [team.id]);
  assert.equal(await handleCoolifyNotification(hub, "wrong"), false);
  assert.equal((await hub.db.query(`select 1 from repo_state where team_id = $1`, [team.id])).length, 1);
  let called = 0;
  const fetchImpl: typeof fetch = async () => (called++, Response.json({ name: "x" }));
  assert.equal(await handleCoolifyNotification(hub, hookToken!, { fetchImpl, sessionSecret: "secret-secret-secret-1234" }), true);
  assert.equal((await hub.db.query(`select 1 from repo_state where team_id = $1`, [team.id])).length, 0);
  assert.ok(called >= 1);
});
