import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, signUp, createProject, isOwner, introSeen, markIntroSeen, projectsFor, parseRepoInput, nameFromIdea, planModelInfo, buildMissionRows } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });
async function hub(): Promise<Hub> {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  return new Hub(db);
}

test("createProject saves the project and its owner together, or neither", async () => {
  const h = await hub();
  const u = await signUp(h, "owner@example.com", "a long password");
  const { team } = await createProject(h, u.id, "Together", "acme/together");
  assert.equal(await isOwner(h, u.id, team.id), true);
  assert.equal((await projectsFor(h, u.id)).length, 1);
  await assert.rejects(() => createProject(h, "u_missing", "Orphan", "acme/orphan"));
  assert.equal(await h.teamByRepo("acme/orphan"), undefined);
});

test("parseRepoInput takes the ways people write a repo", () => {
  for (const s of ["acme/app", " acme/app ", "github.com/acme/app", "https://github.com/acme/app/", "http://www.github.com/acme/app.git", "https://github.com/acme/app/tree/main/src?tab=readme#top", "git@github.com:acme/app.git"]) assert.equal(parseRepoInput(s), "acme/app", s);
  for (const s of ["", undefined, null, "acme", "not a repo", "https://gitlab.com/acme/app", "github.com/acme", "acme/..", "a b/c"]) assert.equal(parseRepoInput(s), undefined, String(s));
});

test("nameFromIdea makes a short name", () => {
  assert.equal(nameFromIdea("A todo app for students who forget homework. It syncs."), "Todo app for students who forget");
  assert.equal(nameFromIdea("A tool that counts words in a text file"), "Tool that counts words");
  assert.equal(nameFromIdea("  \n "), "");
});

test("planner settings left blank use their defaults", () => {
  const info = planModelInfo({ ONPLAN_PLAN_RUN_BUDGET_USD: "", ONPLAN_PLAN_MAX_ROUNDS: "" });
  assert.equal(info.budgetUsd, 20);
  assert.equal(info.maxRounds, 2);
  assert.equal(planModelInfo({ ONPLAN_PLAN_RUN_BUDGET_USD: "0" }).budgetUsd, 0);
});

test("mission rows carry the GitHub error and whether agent files were ever checked", async () => {
  const h = await hub();
  const u = await signUp(h, "mission@example.com", "a long password");
  await createProject(h, u.id, "Broken", "acme/broken");
  await createProject(h, u.id, "No repo");
  const gh: any = { getRepo: async () => { throw new Error("GitHub repo 404"); }, getBranchHead: async () => ({ sha: "x" }), listOpenPulls: async () => [], getCheckRuns: async () => [] };
  const rows = await buildMissionRows(u.id, { hub: h, githubFor: () => gh });
  const broken = rows.find((r) => r.project === "Broken")!;
  assert.deepEqual([broken.read, broken.error, broken.agentFilesChecked], [false, "GitHub repo 404", false]);
  assert.equal(rows.find((r) => r.project === "No repo")!.repo, null);
});

test("first-run cards stay hidden for one person after Got it", async () => {
  const h = await hub();
  const [a, b] = [await signUp(h, "a@example.com", "a long password"), await signUp(h, "b@example.com", "a long password")];
  assert.equal(await introSeen(h, a.id), false);
  await markIntroSeen(h, a.id);
  assert.deepEqual([await introSeen(h, a.id), await introSeen(h, b.id)], [true, false]);
});
