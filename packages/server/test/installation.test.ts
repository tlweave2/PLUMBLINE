import test, { after } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { openPglite, migrate, Hub, signUp, createProject, linkInstallation } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });
const privateKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();

async function setup(push: boolean, installStatus = 200) {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const u = await signUp(hub, "a@example.com", "a long password");
  const { team } = await createProject(hub, u.id, "App", "acme/app");
  const calls: string[] = [];
  const fetchImpl = (async (url: string, init: any) => {
    const path = new URL(url).pathname;
    calls.push(`${path} ${init.headers.authorization === "Bearer user-token" ? "user" : "app"}`);
    if (path === "/repos/acme/app") return Response.json({ permissions: { push } });
    return Response.json({ id: 77 }, { status: installStatus });
  }) as unknown as typeof fetch;
  const link = (userToken?: string) => linkInstallation(hub, { appId: "1", privateKey, fetchImpl }, { teamId: team.id, repo: "acme/app", userToken });
  return { hub, team, calls, link };
}

test("setting a repo stores the App installation when the person can push to it", async () => {
  const s = await setup(true);
  assert.equal(await s.link("user-token"), "linked");
  assert.deepEqual(s.calls, ["/repos/acme/app user", "/repos/acme/app/installation app"]);
  assert.equal((await s.hub.teamById(s.team.id))!.installationId, 77);
});

test("typing someone else's repo never gets the App's access to it", async () => {
  const s = await setup(false);
  assert.equal(await s.link("user-token"), "not verified");
  assert.equal(await s.link(undefined), "not verified");
  assert.deepEqual(s.calls, ["/repos/acme/app user"]);
  assert.equal((await s.hub.teamById(s.team.id))!.installationId, null);
});

test("a repo without the App stays unlinked, and a GitHub failure is an error", async () => {
  const none = await setup(true, 404);
  assert.equal(await none.link("user-token"), "not installed");
  assert.equal((await none.hub.teamById(none.team.id))!.installationId, null);
  await assert.rejects((await setup(true, 500)).link("user-token"), /installation lookup 500/);
});

test("changing a project's repo forgets the old repo's installation", async () => {
  const s = await setup(true);
  await s.link("user-token");
  await s.hub.setRepo(s.team.id, "acme/app");
  assert.equal((await s.hub.teamById(s.team.id))!.installationId, 77);
  await s.hub.setRepo(s.team.id, "acme/other");
  assert.equal((await s.hub.teamById(s.team.id))!.installationId, null);
});
