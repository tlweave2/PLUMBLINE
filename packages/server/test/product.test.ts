import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { parsePlan, setMilestoneCheck, SKELETON, type Llm } from "@onplan/core";
import {
  openPglite, migrate, Hub, signUp, logIn, makeSession, readSession, createProject, projectsFor, isMember, rotateToken,
  registerClient, checkAuthorize, approve, tokenEndpoint, signConsent, readConsent, handleMcp, authServerMetadata, resourceMetadata,
  generateProjectPlan, writebackPlan, handleMerged, validateAdvice, handleGithubWebhook, type GithubApi,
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

A tiny todo app students can host for free.

## Design

- **S1** Shows a list of todo items on one screen, stored in SQLite.
- **S2** A restart keeps every saved item.

## Milestones

- [ ] **M1** List UI — owner: ana — delivers: S1 — check: \`npm test\` — done when: items render
- [ ] **M2** Persistence — owner: ben — delivers: S2 — check: \`npm test\` — done when: items survive restart

## Decisions

- **D1** (2026-12-01) Use SQLite.

## Out of scope

- Logins
- Mobile app

## Open questions

## Agent log
`;

/* ------------------------------- accounts ------------------------------- */

test("sign up, log in, wrong password, duplicate email, weak password", async () => {
  const h = await hub();
  const u = await signUp(h, " Ana@Example.com ", "correct horse battery");
  assert.equal(u.email, "ana@example.com");
  assert.equal((await logIn(h, "ana@example.com", "correct horse battery"))?.id, u.id);
  assert.equal(await logIn(h, "ana@example.com", "wrong password!!"), undefined);
  assert.equal(await logIn(h, "nobody@example.com", "whatever whatever"), undefined);
  await assert.rejects(() => signUp(h, "ana@example.com", "another long password"), /already exists/);
  await assert.rejects(() => signUp(h, "b@example.com", "short"), /at least 10/);
  await assert.rejects(() => signUp(h, "not-an-email", "long enough password"), /valid email/);
  const stored = (await h.db.query("select pass_hash from users"))[0].pass_hash;
  assert.ok(stored.startsWith("scrypt$") && !stored.includes("correct horse"));
});

test("sessions are signed, expire, and reject tampering", () => {
  const v = makeSession("u_1", "secret", 1_000_000);
  assert.equal(readSession(v, "secret", 1_000_000), "u_1");
  assert.equal(readSession(v, "other", 1_000_000), undefined);
  assert.equal(readSession(v.replace("u_1", "u_2"), "secret", 1_000_000), undefined);
  assert.equal(readSession(v, "secret", 1_000_000 + 15 * 86_400_000), undefined);
  assert.equal(readSession(undefined, "secret"), undefined);
});

test("projects belong to members; token rotation kills the old token", async () => {
  const h = await hub();
  const a = await signUp(h, "a@example.com", "long enough password");
  const b = await signUp(h, "b@example.com", "long enough password");
  const { team, token } = await createProject(h, a.id, "Proj", "acme/todo");
  assert.equal((await projectsFor(h, a.id)).length, 1);
  assert.equal((await projectsFor(h, b.id)).length, 0);
  assert.equal(await isMember(h, b.id, team.id), false);
  assert.ok(await h.teamByToken(token));
  const fresh = await rotateToken(h, team.id);
  assert.equal(await h.teamByToken(token), undefined);
  assert.ok(await h.teamByToken(fresh));
});

/* ---------------------- Claude custom connector OAuth ---------------------- */

const b64 = (b: Buffer) => b.toString("base64url");

test("full connector flow as Claude does it: 401 challenge, discovery, register, authorize+PKCE, token, MCP call, refresh", async () => {
  const h = await hub();
  const base = "https://pl.example.com";
  const user = await signUp(h, "tim@example.com", "long enough password");
  const { team } = await createProject(h, user.id, "My project");
  await h.pushPlan(team, PLAN);

  // 1. unauthenticated MCP call -> 401 pointing at the resource metadata
  const r401 = await handleMcp(h, new Request(`${base}/mcp`, { method: "POST", body: "{}" }), { baseUrl: base });
  assert.equal(r401.status, 401);
  assert.equal(r401.headers.get("www-authenticate"), `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`);

  // 2. discovery documents
  assert.equal(resourceMetadata(base).resource, `${base}/mcp`);
  assert.deepEqual(resourceMetadata(base).authorization_servers, [base]);
  const meta = authServerMetadata(base);
  assert.deepEqual(meta.code_challenge_methods_supported, ["S256"]);
  assert.equal(meta.registration_endpoint, `${base}/oauth/register`);

  // 3. dynamic client registration with Claude's callback
  const cb = "https://claude.ai/api/mcp/auth_callback";
  const reg = await registerClient(h, { client_name: "Claude", redirect_uris: [cb] });
  assert.equal(reg.status, 201);
  const clientId = reg.json.client_id as string;
  assert.equal((await registerClient(h, { redirect_uris: ["http://evil.example.com/cb"] })).status, 400);
  assert.equal((await registerClient(h, { redirect_uris: [] })).status, 400);

  // 4. authorize: PKCE required, redirect must be registered
  const verifier = b64(randomBytes(32));
  const challenge = b64(createHash("sha256").update(verifier).digest());
  const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: cb, state: "xyz", code_challenge: challenge, code_challenge_method: "S256" });
  const chk = await checkAuthorize(h, q);
  assert.ok(chk.ok);
  const noPkce = new URLSearchParams(q); noPkce.delete("code_challenge");
  const bad = await checkAuthorize(h, noPkce);
  assert.ok(!bad.ok && bad.redirect?.includes("error=invalid_request"));
  const wrongRedirect = new URLSearchParams(q); wrongRedirect.set("redirect_uri", "https://evil.example.com/cb");
  const bad2 = await checkAuthorize(h, wrongRedirect);
  assert.ok(!bad2.ok && !bad2.redirect); // never redirect to an unregistered address

  // 5. consent blob can't be forged or retargeted
  const blob = signConsent("sess", chk.ok ? chk.params : (null as any));
  assert.ok(readConsent("sess", blob));
  assert.equal(readConsent("other", blob), undefined);
  assert.equal(readConsent("sess", blob, Date.now() + 3_600_000), undefined);

  // 6. user approves for their project; a non-member cannot
  const stranger = await signUp(h, "eve@example.com", "long enough password");
  await assert.rejects(() => approve(h, stranger.id, team.id, (chk as any).params), /not a member/);
  const redirect = new URL(await approve(h, user.id, team.id, (chk as any).params));
  assert.equal(redirect.origin + redirect.pathname, cb);
  assert.equal(redirect.searchParams.get("state"), "xyz");
  const code = redirect.searchParams.get("code")!;

  // 7. token exchange: wrong verifier fails, right one works once
  const form = (o: Record<string, string>) => new URLSearchParams({ client_id: clientId, ...o });
  const wrong = await tokenEndpoint(h, form({ grant_type: "authorization_code", code, redirect_uri: cb, code_verifier: "x".repeat(43) }));
  assert.equal(wrong.status, 400);
  // the failed attempt consumed the code, so a second try with the right verifier must also fail (no brute force)
  assert.equal((await tokenEndpoint(h, form({ grant_type: "authorization_code", code, redirect_uri: cb, code_verifier: verifier }))).status, 400);

  const redirect2 = new URL(await approve(h, user.id, team.id, (chk as any).params));
  const code2 = redirect2.searchParams.get("code")!;
  const ok = await tokenEndpoint(h, form({ grant_type: "authorization_code", code: code2, redirect_uri: cb, code_verifier: verifier }));
  assert.equal(ok.status, 200);
  const access = ok.json.access_token as string;
  assert.ok(access.startsWith("plmat_"));
  assert.equal(ok.json.token_type, "Bearer");
  assert.equal((await tokenEndpoint(h, form({ grant_type: "authorization_code", code: code2, redirect_uri: cb, code_verifier: verifier }))).status, 400); // replay

  // 8. the access token works on /mcp and sees ONLY that project
  const mcp = (token: string, body: unknown) => handleMcp(h, new Request(`${base}/mcp`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify(body) }), { baseUrl: base });
  const init = await mcp(access, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "claude", version: "1" } } });
  assert.equal(init.status, 200);
  const list: any = await (await mcp(access, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.deepEqual(list.result.tools.map((t: any) => t.name).sort(), ["claim_milestone", "get_plan", "log_change", "raise_question", "report_check"]);
  const got: any = await (await mcp(access, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_plan", arguments: {} } })).json();
  assert.match(got.result.content[0].text, /Todo: 0\/2 milestones/);
  assert.equal((await mcp("plmat_forged", { jsonrpc: "2.0", id: 4, method: "tools/list" })).status, 401);

  // 9. refresh rotates: old refresh token dies, new access token works
  const rt = ok.json.refresh_token as string;
  const ref = await tokenEndpoint(h, form({ grant_type: "refresh_token", refresh_token: rt }));
  assert.equal(ref.status, 200);
  assert.equal((await tokenEndpoint(h, form({ grant_type: "refresh_token", refresh_token: rt }))).status, 400);
  assert.equal((await mcp(ref.json.access_token as string, { jsonrpc: "2.0", id: 5, method: "tools/list" })).status, 200);

  // 10. expiry
  clock.t = new Date(clock.t.getTime() + 2 * 3600_000);
  assert.equal((await mcp(ref.json.access_token as string, { jsonrpc: "2.0", id: 6, method: "tools/list" })).status, 401);
  clock.t = new Date("2026-12-05T12:00:00Z");
});

test("confidential client must present its secret; unknown clients are rejected", async () => {
  const h = await hub();
  const reg = await registerClient(h, { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "client_secret_post" });
  const id = reg.json.client_id as string;
  assert.ok(reg.json.client_secret);
  const f = (extra: Record<string, string> = {}) => new URLSearchParams({ client_id: id, grant_type: "refresh_token", refresh_token: "x", ...extra });
  assert.equal((await tokenEndpoint(h, f())).status, 401);
  assert.equal((await tokenEndpoint(h, f({ client_secret: "wrong" }))).status, 401);
  assert.equal((await tokenEndpoint(h, f({ client_secret: reg.json.client_secret as string }))).status, 400); // client ok, token bogus
  assert.equal((await tokenEndpoint(h, new URLSearchParams({ client_id: "nope", grant_type: "refresh_token" }))).status, 401);
});

/* --------------------------------- claims --------------------------------- */

test("two agents cannot hold one milestone; release, expiry and done work", async () => {
  const h = await hub();
  const { team } = await h.createTeam("C");
  await h.pushPlan(team, PLAN);
  const b = h.backendFor(team);
  assert.equal((await b.claim!("M1", "ana/claude", "claim")).ok, true);
  const clash = await b.claim!("M1", "ben/cursor", "claim");
  assert.equal(clash.ok, false);
  assert.match(clash.message, /claimed by ana\/claude/);
  assert.equal((await b.claim!("M1", "ANA/claude", "claim")).ok, true); // same person, case-insensitive: extend
  assert.equal((await b.claim!("M2", "ben/cursor", "claim")).ok, true);
  assert.equal((await b.claim!("M9", "ben/cursor", "claim")).ok, false);
  assert.equal((await b.claim!("M1", "ben/cursor", "release")).ok, false); // can't release someone else's
  assert.equal((await b.read()).extras?.includes("M1 — ana/claude"), true);
  assert.equal((await b.claim!("M1", "ana/claude", "release")).ok, true);
  assert.equal((await b.claim!("M1", "ben/cursor", "claim")).ok, true);

  // expiry frees it
  clock.t = new Date(clock.t.getTime() + 5 * 3600_000);
  assert.equal((await b.claim!("M1", "ana/claude", "claim")).ok, true);
  // log_change on the milestone keeps a claim alive
  clock.t = new Date(clock.t.getTime() + 3 * 3600_000);
  await b.logChange({ time: "t", author: "ana/claude", milestone: "M1", summary: "work", files: [] });
  clock.t = new Date(clock.t.getTime() + 3 * 3600_000);
  assert.equal((await b.claim!("M1", "ben/cursor", "claim")).ok, false);
  clock.t = new Date("2026-12-05T12:00:00Z");
});

test("racing claims: exactly one winner", async () => {
  const h = await hub();
  const { team } = await h.createTeam("R");
  await h.pushPlan(team, PLAN);
  const b = h.backendFor(team);
  const rs = await Promise.all(["a", "b", "c", "d"].map((w) => b.claim!("M2", w, "claim")));
  assert.equal(rs.filter((r) => r.ok).length, 1);
});

/* ------------------------- AI plan, health, merges ------------------------- */

test("generate a plan from a description and from a repo; refuses to overwrite", async () => {
  const h = await hub();
  const { team } = await h.createTeam("G", "acme/todo");
  let prompt = "";
  const llm: Llm = async (_s, u) => ((prompt = u), PLAN);
  const gh = { getRepoSnapshot: async () => ({ tree: ["package.json", "src/a.ts"], files: { "package.json": '{"name":"todo"}' }, commits: ["init todo app"] }) } as unknown as GithubApi;
  const r = await generateProjectPlan(h, team, llm, { description: "a todo app", fromRepo: true, github: gh });
  assert.equal(r.attempts, 1);
  assert.match(prompt, /package\.json/);
  assert.match(prompt, /init todo app/);
  assert.equal(parsePlan((await h.teamById(team.id))!.planMd).milestones.length, 2);
  await assert.rejects(() => generateProjectPlan(h, team, llm, { description: "again" }), /already has a plan/);
  assert.ok(await generateProjectPlan(h, team, llm, { description: "again", overwrite: true }));
  const none = (await h.createTeam("NoRepo")).team;
  await assert.rejects(() => generateProjectPlan(h, none, llm, { fromRepo: true, github: gh }), /Link a GitHub repo/);
});

test("a repo can be linked to only one project", async () => {
  const h = await hub();
  const a = (await h.createTeam("A", "acme/one")).team;
  await assert.rejects(() => h.createTeam("B", "ACME/one"), /already linked/);
  const b = (await h.createTeam("B")).team;
  await assert.rejects(() => h.setRepo(b.id, "acme/one"), /already linked/);
  await h.setRepo(a.id, "acme/one"); // relinking your own repo is fine
});

test("team view reports plan health and open proposals", async () => {
  const h = await hub();
  const { team } = await h.createTeam("H");
  await h.pushPlan(team, "# T\n\n## Milestones\n\n- [ ] **M1** Thing\n\n## Decisions\n\n- **D1** x\n");
  const v = await h.teamView(team.slug);
  const codes = v!.health.map((f) => f.code);
  for (const c of ["goal", "owner:M1", "done:M1", "scope"]) assert.ok(codes.includes(c), c);
});

test("validateAdvice drops anything it cannot verify", () => {
  const plan = parsePlan(PLAN);
  assert.deepEqual(validateAdvice("garbage", plan).proposals, []);
  assert.deepEqual(validateAdvice('{"milestone":"M1","completes_milestone":true,"confidence":"low","reason":"x"}', plan).proposals, []);
  assert.equal(validateAdvice('{"milestone":"M9","completes_milestone":true,"confidence":"high","reason":"x"}', plan).proposals.length, 0);
  const good = validateAdvice('{"milestone":"M1","completes_milestone":true,"decision":"Use Vite for the build","question":null,"confidence":"high","reason":"List renders"}', plan);
  assert.equal(good.milestone, "M1");
  assert.deepEqual(good.proposals.map((p) => p.kind), ["add_decision"]); // a model never marks a milestone done

});

test("a merged PR logs itself, files proposals, dedupes redelivery, and a human applies them", async () => {
  const h = await hub();
  const { team } = await h.createTeam("M", "acme/todo");
  await h.pushPlan(team, PLAN);
  const plan = parsePlan(PLAN);
  const pr = { title: "Render the todo list", body: "", author: "ana", files: [{ filename: "src/List.tsx", additions: 60, deletions: 0, patch: "+x" }] };
  const llm: Llm = async () => '{"milestone":"M1","completes_milestone":true,"decision":"Render lists with plain DOM, no framework","question":"Should completed items be hidden?","confidence":"high","reason":"List UI is in."}';
  const r = await handleMerged(h, team, plan, pr, 7, llm);
  assert.deepEqual(r, { logged: true, proposals: 2 });
  assert.deepEqual(await handleMerged(h, team, plan, pr, 7, llm), { logged: false, proposals: 0 });

  const merged = (await h.merged((await h.teamById(team.id))!)).plan;
  assert.equal(merged.log[0].summary, "Merged PR #7: Render the todo list");
  assert.equal(merged.log[0].milestone, "M1");
  assert.equal(merged.log[0].author, "ana/github");
  assert.equal(merged.milestones[0].done, false); // NOT auto-applied

  await h.claim(team, "M1", "ana/claude", "claim");
  const props = await h.openProposals(team.id);
  assert.equal(props.length, 2);
  for (const p of props) await h.applyProposal(team.id, p.id);
  const after2 = (await h.merged((await h.teamById(team.id))!)).plan;
  assert.equal(after2.milestones[0].done, false);
  assert.equal(after2.decisions.at(-1)!.id, "D2");
  assert.equal(after2.questions[0].text, "Should completed items be hidden?");
  await assert.rejects(() => h.applyProposal(team.id, props[0].id), /no longer open/);

  // A person can apply a complete proposal only after the milestone's runnable check has passed.
  await h.addProposal(team.id, "complete_milestone", { milestone: "M1" }, "check passed", "test");
  const cp = (await h.openProposals(team.id)).find((p) => p.kind === "complete_milestone")!;
  await assert.rejects(() => h.applyProposal(team.id, cp.id), /not done yet/);
  const passed = setMilestoneCheck((await h.teamById(team.id))!.planMd, "M1", true, "2026-12-05");
  await h.db.query(`update teams set plan_md = $2 where id = $1`, [team.id, passed]);
  await h.applyProposal(team.id, cp.id);
  const after3 = (await h.merged((await h.teamById(team.id))!)).plan;
  assert.equal(after3.milestones[0].done, true);
  assert.equal((await h.activeClaims(team.id)).length, 0); // finishing a milestone releases its claim

  const more = await handleMerged(h, team, plan, { ...pr }, 8, async () => '{"decision":"Render lists with plain DOM, no framework","confidence":"high"}');
  assert.equal(more.proposals, 1);
  const p2 = (await h.openProposals(team.id))[0];
  assert.equal(await h.dismissProposal(team.id, p2.id), true);
  assert.equal((await h.openProposals(team.id)).length, 0);
});

test("merge webhook end to end (signed), and a model outage still logs", async () => {
  const h = await hub();
  const { team } = await h.createTeam("W", "acme/todo");
  await h.pushPlan(team, PLAN);
  const gh = {
    getFile: async () => PLAN,
    getPull: async () => ({ title: "M1: Persist todos", body: "", author: "ben", files: [{ filename: "src/db.ts", additions: 80, deletions: 0, patch: "+x" }] }),
  } as unknown as GithubApi;
  const deps = { secret: "s", baseUrl: "https://x", llm: (async () => { throw new Error("503"); }) as Llm, github: () => gh };
  const raw = JSON.stringify({ action: "closed", installation: { id: 77 }, repository: { full_name: "acme/todo" }, pull_request: { number: 3, merged: true, user: { type: "User" }, base: { ref: "main" }, head: { sha: "a" } } });
  const res = await handleGithubWebhook(h, new Request("http://x", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }), deps);
  assert.deepEqual(await res.json(), { merged: true, logged: true, proposals: 0 });
  assert.equal((await h.teamById(team.id))!.installationId, 77);
  const closedUnmerged = raw.replace('"merged":true', '"merged":false');
  const r2 = await handleGithubWebhook(h, new Request("http://x", { method: "POST", body: closedUnmerged, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(closedUnmerged).digest("hex") } }), deps);
  assert.equal(((await r2.json()) as any).ignored, "closed");
});

test("write-back is off by default, opens a PR (never a direct push) when enabled", async () => {
  const h = await hub();
  const { team } = await h.createTeam("WB", "acme/todo");
  await h.pushPlan(team, PLAN);
  let call: any;
  const gh = { proposePlanPr: async (...a: any[]) => ((call = a), "https://github.com/acme/todo/pull/9") } as unknown as GithubApi;
  await assert.rejects(() => writebackPlan(h, team, gh), /off/);
  await h.setWriteback(team.id, true);
  assert.equal(await writebackPlan(h, (await h.teamById(team.id))!, gh), "https://github.com/acme/todo/pull/9");
  assert.equal(call[0], "acme/todo");
  assert.match(call[2], /## Milestones/);
  void SKELETON;
});

/* ------------------- teammates, feed, review, deletion ------------------- */
import { createInvite, inviteInfo, acceptInvite, listMembers, removeMember, deleteProject, isOwner, reviewProject, validateReview, renderAtom } from "../src/index.js";
import { addMilestone } from "@onplan/core";

test("invite a teammate: one-time link, member access, owner-only controls, removal revokes connector tokens", async () => {
  const h = await hub();
  const owner = await signUp(h, "owner@example.com", "long enough password");
  const mate = await signUp(h, "mate@example.com", "long enough password");
  const { team } = await createProject(h, owner.id, "Shared");
  await assert.rejects(() => createInvite(h, mate.id, team.id), /Only the project owner/);
  const token = await createInvite(h, owner.id, team.id);
  assert.equal((await inviteInfo(h, token))?.teamName, "Shared");
  assert.equal(await inviteInfo(h, "plminv_bogus"), undefined);
  const joined = await acceptInvite(h, mate.id, token);
  assert.equal(joined.id, team.id);
  const third = await signUp(h, "x@example.com", "long enough password");
  await assert.rejects(() => acceptInvite(h, third.id, token), /invalid, expired or already used/);
  assert.equal(await isMember(h, mate.id, team.id), true);
  assert.equal(await isOwner(h, mate.id, team.id), false);
  assert.deepEqual((await listMembers(h, team.id)).map((m) => m.role).sort(), ["member", "owner"]);
  assert.equal((await projectsFor(h, mate.id)).length, 1);

  // a member's connector token dies when they're removed
  const reg = await registerClient(h, { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] });
  const cid = reg.json.client_id as string;
  const v = b64(randomBytes(32));
  const chk: any = await checkAuthorize(h, new URLSearchParams({ response_type: "code", client_id: cid, redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_challenge: b64(createHash("sha256").update(v).digest()), code_challenge_method: "S256" }));
  const code = new URL(await approve(h, mate.id, team.id, chk.params)).searchParams.get("code")!;
  const tok = await tokenEndpoint(h, new URLSearchParams({ grant_type: "authorization_code", client_id: cid, code, redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_verifier: v }));
  const call = () => handleMcp(h, new Request("https://x/mcp", { method: "POST", headers: { authorization: `Bearer ${tok.json.access_token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }));
  assert.equal((await call()).status, 200);
  await assert.rejects(() => removeMember(h, mate.id, team.id, owner.id), /Only the project owner/);
  await assert.rejects(() => removeMember(h, owner.id, team.id, owner.id), /can't be removed/);
  await removeMember(h, owner.id, team.id, mate.id);
  assert.equal(await isMember(h, mate.id, team.id), false);
  assert.equal((await call()).status, 401);
});

test("deleting a project removes everything about it; only the owner can", async () => {
  const h = await hub();
  const owner = await signUp(h, "o@example.com", "long enough password");
  const other = await signUp(h, "p@example.com", "long enough password");
  const { team, token } = await createProject(h, owner.id, "Doomed", "acme/doomed");
  await h.pushPlan(team, PLAN);
  await h.backendFor(team).logChange({ time: "t", author: "a", summary: "s", files: [] });
  await h.claim(team, "M1", "a", "claim");
  await h.addProposal(team.id, "add_decision", { text: "x" }, "r", "s");
  await assert.rejects(() => deleteProject(h, other.id, team.id), /Only the project owner/);
  await deleteProject(h, owner.id, team.id);
  assert.equal(await h.teamById(team.id), undefined);
  assert.equal(await h.teamByToken(token), undefined);
  for (const t of ["log_entries", "claims", "proposals", "memberships", "events"]) assert.equal((await h.db.query(`select count(*)::int n from ${t} where team_id = $1`, [team.id]))[0].n, 0, t);
  assert.ok(await h.createTeam("again", "acme/doomed")); // repo is free again
});

test("activity feed and get_plan recent activity keep everyone current", async () => {
  const h = await hub();
  const { team } = await h.createTeam("F");
  await h.pushPlan(team, PLAN);
  const b = h.backendFor(team);
  await b.logChange({ time: "2026-12-05T11:00:00Z", author: "ana/claude", milestone: "M1", summary: "built the list", files: [] });
  await b.raiseQuestion("Which host?", "ben/cursor", "2026-12-05");
  const act = await h.activity(team.id);
  assert.deepEqual(act.map((a) => a.kind).sort(), ["log", "question"]);
  const read = await b.read();
  assert.match(read.extras!, /Recent activity/);
  assert.match(read.extras!, /ana\/claude on M1: built the list/);
  const xml = renderAtom("Team <A>", "https://x/t/s", "https://x/t/s/feed.xml", act);
  assert.match(xml, /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom">/);
  assert.match(xml, /Team &lt;A&gt;/); // escaped
  assert.equal((xml.match(/<entry>/g) ?? []).length, 2);
});

test("AI plan review proposes only genuinely missing items, and a human applies them", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Rv", "acme/todo");
  await h.pushPlan(team, PLAN);
  const plan = parsePlan(PLAN);
  const raw = JSON.stringify({ items: [
    { kind: "milestone", text: "Deploy to a free host", done_when: "the app is reachable on the internet" },
    { kind: "milestone", text: "Persistence", done_when: "dup of M2" },          // already in plan
    { kind: "decision", text: "Use SQLite" },                                    // already D1
    { kind: "question", text: "Who is the first user?" },
    { kind: "decision", text: "x" },                                              // too short
  ] });
  assert.deepEqual(validateReview(raw, plan).map((i) => i.kind), ["add_milestone", "raise_question"]);
  assert.deepEqual(validateReview("nonsense", plan), []);
  const r = await reviewProject(h, team, async () => raw, { getRepoSnapshot: async () => ({ tree: ["a.ts"], files: {}, commits: [] }) } as unknown as GithubApi);
  assert.equal(r.proposed, 2);
  assert.equal((await reviewProject(h, team, async () => raw)).proposed, 0); // idempotent
  assert.equal(parsePlan((await h.teamById(team.id))!.planMd).milestones.length, 2); // not applied yet
  for (const p of await h.openProposals(team.id)) await h.applyProposal(team.id, p.id);
  const after2 = parsePlan((await h.teamById(team.id))!.planMd);
  assert.equal(after2.milestones[2].id, "M3");
  assert.equal(after2.milestones[2].doneWhen, "the app is reachable on the internet");
  assert.equal(addMilestone("# T\n", "First").milestone.id, "M1");
});

test("hosted plan, not the repo's stale BUILD.md, is what merges and PRs are judged against", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Src", "acme/todo");
  await h.setSourceOfTruth(team.id, "hosted");
  await h.pushPlan(team, PLAN);
  let seen = "";
  const gh = {
    getFile: async () => "# Stale\n\n## Milestones\n\n- [ ] **M1** Wrong thing — owner: x — done when: y\n\n## Decisions\n\n- **D9** nonsense\n",
    getPull: async () => ({ title: "M1: Persist", body: "", files: [{ filename: "a.ts", additions: 90, deletions: 0, patch: "+x" }] }),
    upsertComment: async () => "1",
  } as unknown as GithubApi;
  const raw = JSON.stringify({ action: "opened", installation: { id: 5 }, repository: { full_name: "acme/todo" }, pull_request: { number: 1, base: { ref: "main" }, head: { sha: "a" }, user: { type: "User" } } });
  await handleGithubWebhook(h, new Request("http://x", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }),
    { secret: "s", baseUrl: "https://x", llm: async (_s, u) => ((seen = u), '{"verdict":"ok","confidence":"high","reason":"x"}'), github: () => gh });
  assert.match(seen, /D1: Use SQLite/);
  assert.doesNotMatch(seen, /D9/);
});

test("installing the App on a linked repo records the installation", async () => {
  const h = await hub();
  const { team } = await h.createTeam("I", "acme/todo");
  const raw = JSON.stringify({ action: "created", installation: { id: 314, account: { login: "acme" } }, repositories: [{ full_name: "acme/todo" }, { full_name: "acme/other" }] });
  const res = await handleGithubWebhook(h, new Request("http://x", { method: "POST", body: raw, headers: { "x-github-event": "installation", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }),
    { secret: "s", baseUrl: "https://x", llm: async () => "", github: () => ({}) as GithubApi });
  assert.equal(res.status, 200);
  assert.equal((await h.teamById(team.id))!.installationId, 314);
});
