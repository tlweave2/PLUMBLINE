import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { openPglite, migrate, Hub, handleGithubWebhook, savePlan, writebackPlan, type GithubApi, type Llm } from "../src/index.js";

const planMd = (decision: string) => `# Demo

## Goal

Ship a tiny todo app.

## Milestones

- [ ] **M1** Todo list UI — owner: ana

## Decisions

- **D1** (2026-12-01) ${decision}.

## Out of scope

- Login

## Open questions

## Agent log
`;

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("new projects default to repo and existing projects stay hosted after migration", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("New", "acme/new");
  assert.equal(team.sourceOfTruth, "repo");
  await db.query(`insert into teams (id, name, slug, token_hash, created_at) values ('t_old','Old','old', 'h', '2026-12-01T00:00:00Z')`);
  const old = (await hub.teamById("t_old"))!;
  assert.equal(old.sourceOfTruth, "hosted");
});

test("PR check reads BUILD.md from the base branch in repo mode and the hosted copy in hosted mode", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Demo", "acme/demo");
  await hub.pushPlan(team, planMd("Hosted decision"));
  let seenPrompt = "";
  let fileReads = 0;
  const gh: GithubApi = {
    async getFile(_r, path, ref) { fileReads++; return path === "BUILD.md" && ref === "main" ? planMd("Repo decision") : undefined; },
    async getPull() { return { title: "M1: Change", body: "", files: [{ filename: "src/a.ts", status: "modified", additions: 30, deletions: 0, patch: "+code" }] }; },
    async upsertComment() { return "1"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "x"; },
  };
  const deps = { secret: "whsec", baseUrl: "https://pl.test", llm: (async (_s: string, u: string) => ((seenPrompt = u), '{"verdict":"ok","confidence":"high","reason":"fine"}')) as Llm, github: () => gh };
  const send = async () => {
    const raw = JSON.stringify({ action: "opened", installation: { id: 7 }, repository: { full_name: "acme/demo" }, pull_request: { number: 1, draft: false, user: { type: "User" }, base: { ref: "main", sha: "b" }, head: { ref: "f", sha: "h" } } });
    return handleGithubWebhook(hub, new Request("http://x/api/github", { method: "POST", body: raw, headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(raw).digest("hex") } }), deps);
  };
  await send();
  assert.match(seenPrompt, /Repo decision/);
  assert.doesNotMatch(seenPrompt, /Hosted decision/);
  assert.equal(fileReads, 1);
  await hub.setSourceOfTruth(team.id, "hosted");
  await send();
  assert.match(seenPrompt, /Hosted decision/);
  assert.doesNotMatch(seenPrompt, /Repo decision/);
  assert.equal(fileReads, 1, "hosted content is authoritative, so BUILD.md is not fetched");
});

test("plan proposals target the repository's default branch", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Trunk", "acme/trunk");
  await hub.setInstallation(team.id, 7);
  let seenBase = "";
  const gh: GithubApi = {
    async getFile() { return undefined; },
    async getPull() { return { title: "", body: "", files: [] }; },
    async upsertComment() { return "1"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "x"; },
    async getRepo() { return { defaultBranch: "trunk" }; },
    async proposeFilesPr(_repo, base) { seenBase = base; return "https://github.com/acme/trunk/pull/1"; },
  };
  await savePlan(hub, (await hub.teamById(team.id))!, planMd("Default branch"), gh);
  assert.equal(seenBase, "trunk");
  await hub.setWriteback(team.id, true);
  await hub.pushPlan((await hub.teamById(team.id))!, planMd("Default branch"));
  await writebackPlan(hub, (await hub.teamById(team.id))!, { ...gh, proposePlanPr: async (_r, base, md) => { seenBase = base; return "https://github.com/acme/trunk/pull/2"; } });
  assert.equal(seenBase, "trunk");
});

test("savePlan: repo mode opens a PR when it can, else saves here only; hosted mode saves the hosted copy", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Demo", "acme/demo");
  await hub.setInstallation(team.id, 7);
  let prArgs: any;
  const gh: GithubApi = {
    async getFile() { return undefined; },
    async getPull() { return { title: "", body: "", files: [] }; },
    async upsertComment() { return "1"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "x"; },
    async proposeFilesPr(repo, base, files, title) { prArgs = { repo, base, files, title }; return "https://github.com/acme/demo/pull/3"; },
  };
  const r1 = await savePlan(hub, team, planMd("New"), gh);
  assert.equal(r1.prUrl, "https://github.com/acme/demo/pull/3");
  assert.equal(prArgs.repo, "acme/demo");
  assert.match(prArgs.files["BUILD.md"], /New/);
  assert.equal((await hub.teamById(team.id))!.planMd, "");

  // No App installation: saves hosted copy and says so.
  await hub.setInstallation(team.id, 0 as any);
  const t2 = (await hub.teamById(team.id))!;
  await hub.db.query(`update teams set installation_id = null where id = $1`, [team.id]);
  const r2 = await savePlan(hub, (await hub.teamById(team.id))!, planMd("Here only"), gh);
  assert.equal(r2.prUrl, undefined);
  assert.match(r2.message, /^Saved here only: link a repo and give the App Contents: write/);
  assert.match((await hub.teamById(team.id))!.planMd, /Here only/);

  await hub.setSourceOfTruth(team.id, "hosted");
  const r3 = await savePlan(hub, (await hub.teamById(team.id))!, planMd("Hosted save"), gh);
  assert.equal(r3.prUrl, undefined);
  assert.match(r3.message, /^Plan saved/);
  assert.match((await hub.teamById(team.id))!.planMd, /Hosted save/);
});
