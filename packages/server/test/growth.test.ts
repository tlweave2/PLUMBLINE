import test, { after } from "node:test";
import assert from "node:assert/strict";
import { parsePlan } from "@onplan/core";
import {
  openPglite, migrate, Hub, signUp, logIn, createProject, projectsFor,
  authorizeUrl, exchangeCode, fetchProfile, signInWithGithub, githubToken, sealToken, openToken, userRepos,
  firstReport, ensureDemo, DEMO_SLUG, buildDigest, sendDigest, sendAllDigests, validWebhook, type GithubApi,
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

/* ------------------------------ first report ------------------------------ */

test("first drift report checks recent PRs against the new plan, stores results, comments nowhere", async () => {
  const h = await hub();
  const { team } = await h.createTeam("T", "acme/todo");
  await h.pushPlan(team, PLAN);
  let commented = 0;
  const gh = {
    listRecentPulls: async () => [{ number: 3, title: "M1: Add login", merged: true }, { number: 2, title: "M1: Persist items", merged: true }, { number: 1, title: "init", merged: true }],
    getPull: async (_r: string, n: number) => ({ title: n === 3 ? "M1: Add login" : "M1: Persist items", body: "", files: [{ filename: "src/a.ts", status: "modified", additions: 40, deletions: 2, patch: "+code" }] }),
    upsertComment: async () => { commented++; return "1"; },
  } as unknown as GithubApi;
  const llm = async (_s: string, user: string) => user.includes("Add login")
    ? JSON.stringify({ verdict: "out_of_scope", decision: null, confidence: "high", reason: "Logins are out of scope." })
    : JSON.stringify({ verdict: "ok", decision: null, confidence: "high", reason: "Matches M2." });
  const r = await firstReport(h, team, llm, gh, 2);
  assert.deepEqual({ checked: r.checked, flagged: r.flagged }, { checked: 2, flagged: 1 });
  assert.equal(commented, 0);
  const view = await h.teamView((await h.teamById(team.id))!.slug);
  assert.equal(view!.driftFlags.length, 1);
  assert.equal(view!.checked, 2);
  assert.equal((await firstReport(h, team, llm, gh, 2)).checked, 1); // already-checked PRs are not repeated; PR #1 is next
  assert.equal((await firstReport(h, (await h.createTeam("Bare"))!.team, llm, gh)).note, "No repo linked");
  const none = { listRecentPulls: async () => [] } as unknown as GithubApi;
  assert.match((await firstReport(h, team, llm, none)).note!, /No pull requests/);
  const broken = { listRecentPulls: async () => { throw new Error("GitHub pulls 404"); } } as unknown as GithubApi;
  assert.match((await firstReport(h, team, llm, broken)).note!, /404/);
});

/* --------------------------------- demo --------------------------------- */

test("the public demo project is a complete, believable, read-only sample that refreshes itself", async () => {
  const h = await hub();
  const d = await ensureDemo(h);
  assert.equal(d.slug, DEMO_SLUG);
  const v = (await h.teamView(DEMO_SLUG))!;
  const plan = parsePlan((await h.teamById(d.id))!.planMd);
  assert.equal(plan.milestones.length, 4);
  assert.equal(v.claims[0].milestone, "M2");
  assert.equal(v.driftFlags.length, 1); // the flagged PR; the other check came back ok
  assert.equal(v.checked, 2);
  assert.ok(v.recent.length >= 3);
  assert.equal((await h.db.query(`select 1 from memberships where team_id = $1`, [d.id])).length, 0); // nobody owns it
  assert.equal((await ensureDemo(h)).id, d.id);
  assert.equal((await h.db.query(`select count(*)::int n from log_entries where team_id = $1`, [d.id]))[0].n, 3); // no duplicates
  clock.t = new Date("2026-12-05T17:00:00Z"); // 5h later: claims lapsed, log looks old -> refresh
  await ensureDemo(h);
  assert.equal((await h.teamView(DEMO_SLUG))!.claims.length, 1);
  assert.equal((await h.db.query(`select count(*)::int n from log_entries where team_id = $1`, [d.id]))[0].n, 3);
  clock.t = new Date("2026-12-05T12:00:00Z");
});

/* --------------------------------- digest --------------------------------- */

test("digest reports what moved, what drifted and who is waiting, from facts only", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Todo", "acme/todo");
  await h.pushPlan(team, PLAN);
  await h.db.query(`insert into drift_checks (team_id, repo, pr_number, title, verdict, decision, confidence, reason, rating_token, created_at) values ($1,'acme/todo',3,'Add login','out_of_scope','Out of scope','high','Logins are out of scope.','tok','2026-12-05T11:00:00Z')`, [team.id]);
  const d = await buildDigest(h, (await h.teamById(team.id))!, new Date("2026-12-04T12:00:00Z"), "https://plm.example/");
  assert.match(d.text, /Todo: 0\/2 milestones done/);
  assert.match(d.text, /What moved \(1 change\):\n- ben\/cursor: M2 Added schema/);
  assert.match(d.text, /Possible drift \(1\):\n- acme\/todo#3 Add login: Out of scope/);
  assert.match(d.text, /Waiting on an answer:\n- Q1 \(ben\): Public lists or private\?/);
  assert.match(d.text, /https:\/\/plm\.example\/t\//);
  assert.equal(d.quiet, false);
  assert.match(d.subject, /1 change, 1 to review/);
});

test("digest goes to Slack and email once a day, skips quiet days, never sends without a channel", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Todo", "acme/todo");
  const mine = await signUp(h, "ana@example.com", "correct horse battery");
  await h.db.query(`insert into memberships (user_id, team_id, role) values ($1,$2,'owner')`, [mine.id, team.id]);
  await h.pushPlan(team, PLAN);
  const calls: { url: string; body: any; auth?: string }[] = [];
  const deps = {
    baseUrl: "https://plm.example", resendKey: "re_key", from: "onplan <digest@plm.example>",
    fetchImpl: (async (url: any, init: any) => { calls.push({ url: String(url), body: JSON.parse(init.body), auth: init.headers.authorization }); return json({ ok: true }); }) as typeof fetch,
  };
  assert.equal((await sendDigest(h, (await h.teamById(team.id))!, deps)).skipped, "no digest channel is set up");
  await h.setDigest(team.id, "https://hooks.slack.com/services/T0/B0/xyz", true);
  const r1 = await sendDigest(h, (await h.teamById(team.id))!, deps);
  assert.deepEqual(r1.sent, ["slack", "email"]);
  assert.equal(calls[0].url, "https://hooks.slack.com/services/T0/B0/xyz");
  assert.match(calls[0].body.text, /Todo/);
  assert.equal(calls[1].url, "https://api.resend.com/emails");
  assert.deepEqual(calls[1].body.to, ["ana@example.com"]);
  assert.equal(calls[1].auth, "Bearer re_key");
  assert.equal((await sendDigest(h, (await h.teamById(team.id))!, deps)).skipped, "already sent in the last 20 hours");
  clock.t = new Date("2026-12-06T12:00:00Z");
  assert.equal((await sendDigest(h, (await h.teamById(team.id))!, deps)).skipped, undefined); // next day: Q1 is still waiting
  // a quiet project (complete plan, nothing happened) is skipped, unless forced
  const quiet = (await h.createTeam("Quiet")).team;
  await h.pushPlan(quiet, "# Q\n\n## Goal\n\nDo one small thing well and ship it.\n\n## Milestones\n\n- [x] **M1** Done — owner: a — done when: shipped\n\n## Decisions\n\n- **D1** (2026-12-01) Keep it small.\n\n## Out of scope\n\n- Everything else\n");
  await h.setDigest(quiet.id, "https://hooks.slack.com/services/T0/B0/q", false);
  const before = calls.length;
  assert.equal((await sendDigest(h, (await h.teamById(quiet.id))!, deps)).skipped, "nothing to report");
  assert.equal(calls.length, before);
  assert.deepEqual((await sendDigest(h, (await h.teamById(quiet.id))!, deps, true)).sent, ["slack"]);
  clock.t = new Date("2026-12-05T12:00:00Z");
});

test("digest refuses non-Slack URLs, reports failures, and does not mark a failed send as sent", async () => {
  assert.equal(validWebhook("https://hooks.slack.com/services/T/B/x"), true);
  assert.equal(validWebhook("http://169.254.169.254/latest"), false);
  assert.equal(validWebhook("https://evil.example/https://hooks.slack.com/services/x"), false);
  assert.equal(validWebhook("https://chat.example/hook", ["https://chat.example/"]), true);
  const h = await hub();
  const { team } = await h.createTeam("T", "acme/todo");
  await h.pushPlan(team, PLAN);
  await h.setDigest(team.id, "http://169.254.169.254/latest", false);
  const deps = { baseUrl: "https://x", fetchImpl: (async () => { throw new Error("must not be called"); }) as typeof fetch };
  assert.equal((await sendDigest(h, (await h.teamById(team.id))!, deps)).skipped, "no digest channel is set up");
  await h.setDigest(team.id, "https://hooks.slack.com/services/T/B/x", false);
  const failing = { baseUrl: "https://x", fetchImpl: (async () => new Response("no", { status: 500 })) as typeof fetch };
  const r = await sendDigest(h, (await h.teamById(team.id))!, failing);
  assert.deepEqual(r.sent, []);
  assert.match(r.errors[0], /500/);
  assert.equal((await h.teamById(team.id))!.lastDigestAt, null);
  assert.equal((await sendAllDigests(h, failing)).length, 1);
});
