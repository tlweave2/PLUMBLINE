import test, { after } from "node:test";
import assert from "node:assert/strict";
import { parsePlan } from "@onplan/core";
import {
  openPglite, migrate, Hub, signUp, logIn, createProject, projectsFor,
  authorizeUrl, exchangeCode, fetchProfile, signInWithGithub, githubToken, sealToken, openToken, userRepos,
  type GithubApi,
} from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });
const clock = { t: new Date("2026-12-05T12:00:00Z") };
async function hub() {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  return new Hub(db, () => clock.t);
}
const PLAN = `# Todo

## Goal

A tiny todo app.

## Milestones

- [ ] **M1** List UI — owner: ana — done when: items render
- [ ] **M2** Persistence — owner: ben — done when: items survive restart

## Decisions

- **D1** (2026-12-01) Use SQLite.

## Out of scope

- Logins

## Open questions

- **Q1** [open] Public lists or private? (raised by ben, 2026-12-04)

## Agent log

- [2026-12-05T10:00:00Z] **ben/cursor** M2 — Added schema (files: db.ts)
`;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const SECRET = "test-secret-test-secret";

/* ----------------------------- GitHub sign-in ----------------------------- */

const cfg = (routes: Record<string, (req: Request) => Response>) => ({
  clientId: "Iv1.abc", clientSecret: "shh", webUrl: "http://gh.test", apiUrl: "http://api.test",
  fetchImpl: (async (url: any, init: any) => {
    const u = String(url); const hit = Object.keys(routes).find((k) => u.includes(k));
    return hit ? routes[hit](new Request(u, init)) : json({}, 404);
  }) as typeof fetch,
});

test("authorize URL, code exchange and profile (only a verified primary email is trusted)", async () => {
  assert.match(authorizeUrl(cfg({}), "https://app/cb", "st"), /^http:\/\/gh\.test\/login\/oauth\/authorize\?client_id=Iv1\.abc&redirect_uri=https%3A%2F%2Fapp%2Fcb&state=st/);
  let sent: any;
  const c = cfg({
    "/login/oauth/access_token": (r) => { r.json().then((b) => (sent = b)); return json({ access_token: "ghu_x", expires_in: 28800 }); },
    "/user/emails": () => json([{ email: "Other@x.com", primary: false, verified: true }, { email: "Ana@Example.com", primary: true, verified: true }]),
    "/user": () => json({ id: 77, login: "ana-dev" }),
  });
  assert.deepEqual(await exchangeCode(c, "code1", "https://app/cb"), { token: "ghu_x", expiresInSec: 28800 });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(sent.client_secret, "shh");
  assert.deepEqual(await fetchProfile(c, "ghu_x"), { id: "77", login: "ana-dev", email: "ana@example.com" });
  const unverified = cfg({ "/user/emails": () => json([{ email: "a@b.com", primary: true, verified: false }]), "/user": () => json({ id: 1, login: "x" }) });
  assert.equal((await fetchProfile(unverified, "t")).email, undefined);
  await assert.rejects(exchangeCode(cfg({ "/login/oauth/access_token": () => json({ error: "bad_verification_code", error_description: "The code passed is incorrect" }) }), "bad", "u"), /incorrect/);
});

test("signing in with GitHub creates an account, then finds it again; no password login for it", async () => {
  const h = await hub();
  const u1 = await signInWithGithub(h, { id: "77", login: "Ana-Dev" }, "ghu_tok", 28800, SECRET);
  assert.match(u1.email, /^77\+ana-dev@users\.noreply\.github\.com$/);
  assert.equal((await signInWithGithub(h, { id: "77", login: "ana-dev" }, "ghu_tok2", 28800, SECRET)).id, u1.id);
  assert.equal(await logIn(h, u1.email, "anything at all"), undefined);
  assert.equal(await githubToken(h, u1.id, SECRET), "ghu_tok2");
  assert.equal(await githubToken(h, u1.id, "another-secret"), undefined); // sealed under the server secret
  clock.t = new Date("2026-12-05T21:00:00Z"); // past the 8h expiry
  assert.equal(await githubToken(h, u1.id, SECRET), undefined);
  clock.t = new Date("2026-12-05T12:00:00Z");
});

test("a verified GitHub email links to the existing email account instead of creating a second one", async () => {
  const h = await hub();
  const mine = await signUp(h, "ana@example.com", "correct horse battery");
  const { team } = await createProject(h, mine.id, "Mine");
  const u = await signInWithGithub(h, { id: "5", login: "ana", email: "ana@example.com" }, "t", 3600, SECRET);
  assert.equal(u.id, mine.id);
  assert.equal((await projectsFor(h, u.id))[0].id, team.id);
  assert.ok(await logIn(h, "ana@example.com", "correct horse battery")); // email login still works
  // an unverified/absent email never links
  const other = await signInWithGithub(h, { id: "6", login: "mallory" }, "t", 3600, SECRET);
  assert.notEqual(other.id, mine.id);
});

test("token sealing round-trips and rejects tampering; repo picker lists only App-installed repos", async () => {
  const s = sealToken("ghu_secret", SECRET);
  assert.equal(openToken(s, SECRET), "ghu_secret");
  assert.equal(openToken(s.slice(0, -2) + "AA", SECRET), undefined);
  assert.ok(!s.includes("ghu_secret"));
  const c = cfg({
    "/user/installations/9/repositories": () => json({ repositories: [{ full_name: "acme/b" }, { full_name: "acme/a" }] }),
    "/user/installations": () => json({ installations: [{ id: 9 }] }),
  });
  assert.deepEqual(await userRepos(c, "t"), ["acme/a", "acme/b"]);
  assert.deepEqual(await userRepos(cfg({}), "t"), []);
});


