import test, { after } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createHmac } from "node:crypto";
import sodium from "libsodium-wrappers";
import {
  openPglite, migrate, Hub, signUp, createProject, createPrivateRepo, giveAppAccess, repoNameFrom, RepoRefused, githubApp, lockPlan, shareAgentToken,
  savePlanSession, planLockState, handleGithubWebhook, signInWithGithub, githubToken,
} from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });
const privateKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();

/** A GitHub that remembers: one user (ana), the App on her account for selected repos, and what is in the repo. */
async function github(o: { installed?: boolean; secrets?: boolean; create?: { status: number; body: unknown }; branches?: string[]; add?: number; emptyIs409?: boolean } = {}) {
  await sodium.ready;
  const keys = sodium.crypto_box_keypair();
  const calls: { call: string; as: string; body: any }[] = [];
  let reach = false;
  let branches = o.branches ?? [];
  const files: Record<string, string> = {};
  const secrets: Record<string, string> = {};
  const fetchImpl = (async (url: string, init: any = {}) => {
    const u = new URL(url);
    const call = `${init.method ?? "GET"} ${u.pathname}`;
    const as = init.headers?.authorization === "Bearer ghu_ana" ? "ana" : init.headers?.authorization === "Bearer ghs_app" ? "installation" : "app";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ call, as, body });
    const json = (b: unknown, status = 200) => (status === 204 || status === 304 ? new Response(null, { status }) : Response.json(b, { status }));
    if (call === "POST /user/repos") return o.create ? json(o.create.body, o.create.status) : json({ id: 501, full_name: `ana/${body.name}` }, 201);
    if (call === "GET /repos/ana/todo/installation") return reach ? json({ id: 9 }) : json({ message: "Not Found" }, 404);
    if (call === "GET /users/ana/installation") return o.installed === false ? json({ message: "Not Found" }, 404) : json({ id: 9 });
    if (call === "PUT /user/installations/9/repositories/501") { reach = !o.add; return json({}, o.add ?? 204); }
    if (call === "POST /app/installations/9/access_tokens") return json({ token: "ghs_app", expires_at: new Date(Date.now() + 3600e3).toISOString() }, 201);
    if (as !== "installation") return json({ message: "Not Found" }, 404);
    if (call === "GET /repos/ana/todo") return json({ default_branch: "main" });
    if (call === "GET /repos/ana/todo/branches") return o.emptyIs409 && !branches.length ? json({ message: "Git Repository is empty." }, 409) : json(branches.map((name) => ({ name })));
    if (call.startsWith("PUT /repos/ana/todo/contents/")) { files[decodeURIComponent(u.pathname.split("/contents/")[1])] = Buffer.from(body.content, "base64").toString(); branches = ["main"]; return json({ commit: { sha: "c1", tree: { sha: "t1" } } }, 201); }
    if (/^POST .*\/git\//.test(call) && !branches.length) return json({ message: "Git Repository is empty." }, 409);
    if (call === "GET /repos/ana/todo/git/ref/heads/main") return json({ object: { sha: "c1" } });
    if (call === "GET /repos/ana/todo/git/commits/c1") return json({ tree: { sha: "t1" } });
    if (call === "POST /repos/ana/todo/git/blobs") return json({ sha: "b1" }, 201);
    if (call === "POST /repos/ana/todo/git/trees") { for (const t of body.tree) if (t.content !== undefined) files[t.path] = t.content; return json({ sha: "t2" }, 201); }
    if (call === "POST /repos/ana/todo/git/commits") return json({ sha: "c2" }, 201);
    if (call === "PATCH /repos/ana/todo/git/refs/heads/main") return json({});
    if (call === "POST /repos/ana/todo/git/refs") return json({}, 201);
    if (call === "POST /repos/ana/todo/pulls") return json({ html_url: "https://github.com/ana/todo/pull/1" }, 201);
    if (call === "GET /repos/ana/todo/actions/secrets/public-key") return o.secrets === false ? json({ message: "Resource not accessible by integration" }, 403) : json({ key: sodium.to_base64(keys.publicKey, sodium.base64_variants.ORIGINAL), key_id: "k1" });
    if (call.startsWith("PUT /repos/ana/todo/actions/secrets/")) { secrets[u.pathname.split("/").pop()!] = sodium.to_string(sodium.crypto_box_seal_open(sodium.from_base64(body.encrypted_value, sodium.base64_variants.ORIGINAL), keys.publicKey, keys.privateKey)); return json({}, 201); }
    return json({ message: "Not Found" }, 404);
  }) as unknown as typeof fetch;
  const app = { appId: "1", privateKey, fetchImpl };
  return { calls, files, secrets, app, client: githubApp({ ...app, installationId: 9 }) };
}

async function project() {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const u = await signUp(hub, "ana@example.com", "a long password");
  const { team, token } = await createProject(hub, u.id, "Todo");
  return { hub, u, team, token };
}
const PLAN = { "BUILD.md": "# Todo\n", "SPEC.md": "# Spec\n", ".claude/settings.json": "{}" };

test("a new repo: created private, added to the App, the plan as its first commits, the agent token as a secret", async () => {
  const { hub, team, token: old } = await project();
  const gh = await github();
  const repo = await createPrivateRepo(gh.app, "ghu_ana", "todo");
  assert.deepEqual(gh.calls[0], { call: "POST /user/repos", as: "ana", body: { name: "todo", private: true, auto_init: false } });
  await hub.setRepo(team.id, repo.fullName);
  assert.equal(await giveAppAccess(gh.app, { userToken: "ghu_ana", login: "ana", repo }), 9);
  assert.equal(gh.calls.find((c) => c.call.startsWith("PUT /user/installations"))!.as, "ana");

  await savePlanSession(hub, team.id, { state: "checked" });
  const r = await lockPlan(team.id, PLAN, { hub, github: gh.client });
  assert.deepEqual(r, { prUrl: "https://github.com/ana/todo/commit/c2", committed: true, version: 1 });
  assert.deepEqual(Object.keys(gh.files).sort(), [".claude/settings.json", ".github/workflows/onplan.yml", "BUILD.md", "SPEC.md"]);
  assert.ok(!gh.calls.some((c) => c.call.endsWith("/pulls")), "no pull request for an empty repo");
  assert.equal(gh.calls.find((c) => c.call.startsWith("PATCH"))!.body.force, false);

  const shared = await shareAgentToken(hub, team.id, gh.client);
  assert.equal(shared.stored, true);
  assert.equal(gh.secrets.ONPLAN_TOKEN, shared.token, "GitHub can open the sealed token");
  assert.notEqual(shared.token, old);
  assert.ok((await hub.teamById(team.id))!.secretSetAt);
  assert.ok(!JSON.stringify(gh.calls).includes(shared.token!), "the token never travels in the clear");
});

test("a repo that already has commits gets a pull request and never a commit on its default branch", async () => {
  const { hub, team } = await project();
  await hub.setRepo(team.id, "ana/todo");
  const gh = await github({ branches: ["main"] });
  const r = await lockPlan(team.id, PLAN, { hub, github: gh.client });
  assert.equal(r.committed, false);
  assert.equal(r.prUrl, "https://github.com/ana/todo/pull/1");
  assert.ok(!gh.calls.some((c) => c.call.includes("/contents/") || c.call.startsWith("PATCH")));
  await assert.rejects(gh.client.firstCommit!("ana/todo", PLAN, "x"), /already has commits/);
});

test("refusals are explained: name taken, not allowed, signed out", async () => {
  const refused = async (status: number, body: unknown) => {
    const e = await createPrivateRepo((await github({ create: { status, body } })).app, "ghu_ana", "todo").then(() => undefined, (x) => x);
    assert.ok(e instanceof RepoRefused);
    return e.message;
  };
  assert.match(await refused(422, { message: "Repository creation failed.", errors: [{ message: "name already exists on this account" }] }), /already have a repo called todo/);
  assert.match(await refused(403, { message: "Resource not accessible by integration" }), /doesn't let onplan create repos for you yet.*Resource not accessible/);
  assert.match(await refused(401, { message: "Bad credentials" }), /Sign in with GitHub again/);
  assert.match(await refused(422, { message: "Blocked by policy" }), /It said: "Blocked by policy"/);
});

test("no installation, or GitHub won't add the repo: the person gives access by hand", async () => {
  const repo = { id: 501, fullName: "ana/todo" };
  const none = await github({ installed: false });
  assert.equal(await giveAppAccess(none.app, { userToken: "ghu_ana", login: "ana", repo }), undefined);
  assert.ok(!none.calls.some((c) => c.call.startsWith("PUT")));
  assert.equal(await giveAppAccess((await github({ add: 403 })).app, { userToken: "ghu_ana", login: "ana", repo }), undefined);
});

test("without the Secrets permission the agent token is left alone", async () => {
  const { hub, team } = await project();
  await hub.setRepo(team.id, "ana/todo");
  const hash = async () => (await hub.db.query(`select token_hash from teams where id = $1`, [team.id]))[0].token_hash;
  const before = await hash();
  assert.deepEqual(await shareAgentToken(hub, team.id, (await github({ secrets: false })).client), { stored: false });
  assert.equal(await hash(), before);
});

test("merging onplan's own plan PR locks the plan, though GitHub calls its author a bot", async () => {
  const { hub, team } = await project();
  await hub.setRepo(team.id, "ana/todo");
  await savePlanSession(hub, team.id, { state: "checked" });
  await lockPlan(team.id, PLAN, { hub, github: (await github({ branches: ["main"] })).client });
  assert.equal((await planLockState(hub, team.id)).state, "pr");
  const merge = (url: string) => {
    const raw = JSON.stringify({ action: "closed", number: 1, installation: { id: 9 }, repository: { full_name: "ana/todo" }, pull_request: { merged: true, html_url: url, user: { type: "Bot" }, base: { ref: "main" } } });
    const headers = { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") };
    return handleGithubWebhook(hub, new Request("http://x/api/github", { method: "POST", headers, body: raw }), { secret: "s", baseUrl: "https://x", llm: (async () => "") as any, github: () => ({}) as any });
  };
  await merge("https://github.com/ana/todo/pull/2");
  assert.equal((await planLockState(hub, team.id)).state, "pr", "another bot's PR changes nothing");
  await merge("https://github.com/ana/todo/pull/1");
  assert.equal((await planLockState(hub, team.id)).state, "locked");
  assert.equal((await planLockState(hub, team.id, { id: "run_2", createdAt: "2999-01-01T00:00:00Z" })).state, "none", "a newer run still has to be saved");
});

test("repo names come from project names", () => {
  assert.equal(repoNameFrom("Café Chess Clock!"), "cafe-chess-clock");
  assert.equal(repoNameFrom("???"), "my-project");
});

test("GitHub is added to the account that is signed in, and never moves another account's GitHub", async () => {
  const { hub, u } = await project();
  const got = await signInWithGithub(hub, { id: "7", login: "ana-gh" }, "ghu_ana", 3600, "secret", u.id);
  assert.equal(got.id, u.id);
  assert.equal(await githubToken(hub, u.id, "secret"), "ghu_ana");
  const bob = await signUp(hub, "bob@example.com", "a long password");
  await assert.rejects(signInWithGithub(hub, { id: "7", login: "ana-gh" }, "t", 3600, "secret", bob.id), /already has its own onplan account/);
});

test("a GitHub that answers 409 for an empty repo's branches still gets the plan as its first commits", async () => {
  const { hub, team } = await project();
  await hub.setRepo(team.id, "ana/todo");
  const gh = await github({ emptyIs409: true });
  assert.deepEqual(await gh.client.listBranches!("ana/todo"), []);
  const r = await lockPlan(team.id, PLAN, { hub, github: gh.client });
  assert.equal(r.committed, true);
  assert.ok(gh.files["BUILD.md"]);
});

test("a GitHub sign-in never replaces a different GitHub account that is already linked", async () => {
  const { hub, u } = await project();
  const row = async () => (await hub.db.query(`select github_id, github_login from users where id = $1`, [u.id]))[0];
  const users = async () => Number((await hub.db.query(`select count(*)::int n from users`))[0].n);
  // Not linked yet: a signed-in person links, and a matching verified email links.
  assert.equal((await signInWithGithub(hub, { id: "7", login: "ana-gh" }, "one", 3600, "secret", u.id)).id, u.id);
  const eve = await signUp(hub, "eve@example.com", "a long password");
  assert.equal((await signInWithGithub(hub, { id: "20", login: "eve-gh", email: "eve@example.com" }, "e", 3600, "secret")).id, eve.id);
  const count = await users();

  // Signed in, but with another GitHub account: one nobody uses yet, and one that belongs to eve.
  for (const p of [{ id: "8", login: "ana-work" }, { id: "20", login: "eve-gh" }])
    await assert.rejects(signInWithGithub(hub, p, "two", 3600, "secret", u.id), /This onplan account is already linked to another GitHub account/);
  // Signed out, with another GitHub account that has the same verified email.
  await assert.rejects(signInWithGithub(hub, { id: "8", login: "ana-work", email: "ana@example.com" }, "two", 3600, "secret"), /already linked to another GitHub account/);
  assert.deepEqual(await row(), { github_id: "7", github_login: "ana-gh" });
  assert.equal(await githubToken(hub, u.id, "secret"), "one");
  assert.equal(await users(), count, "no second account was made");

  // The same GitHub account still signs in, signed in or not, and its token is refreshed.
  assert.equal((await signInWithGithub(hub, { id: "7", login: "ana-gh" }, "three", 3600, "secret", u.id)).id, u.id);
  assert.equal((await signInWithGithub(hub, { id: "7", login: "ana-gh", email: "ana@example.com" }, "four", 3600, "secret")).id, u.id);
  assert.equal(await githubToken(hub, u.id, "secret"), "four");
});

test("an empty repo's first commit holds no agent file, so onplan never checks a repo that is half filled", async () => {
  const gh = await github();
  await gh.client.firstCommit!("ana/todo", { "SPEC.md": "# Spec", "AGENTS.md": "# Rules", "INTENT.md": "# Intent", ".github/workflows/onplan.yml": "name: x" }, "Plan");
  const first = gh.calls.filter((c) => c.call.includes("/contents/")).map((c) => c.call);
  assert.deepEqual(first, ["PUT /repos/ana/todo/contents/INTENT.md"]);
  assert.deepEqual(Object.keys(gh.files).sort(), [".github/workflows/onplan.yml", "AGENTS.md", "INTENT.md", "SPEC.md"]);
});
