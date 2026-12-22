import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, runPlanStep, loadPlanSession, intakeForTeam, type GithubApi } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("saving intake stores answers and marks untouched defaults with source default", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("CLI", "acme/cli");
  const r = await runPlanStep(hub, team.id, "intake", { description: "a command-line tool", answers: { purpose: "A useful CLI", hosting: "changed hosting" } });
  assert.equal(r.state, "intake");
  assert.ok(r.questions && r.questions.length > 0);
  const session = (await loadPlanSession(hub, team.id))!;
  assert.deepEqual(session.answers.purpose, { value: "A useful CLI", source: "user" });
  assert.deepEqual(session.answers.hosting, { value: "changed hosting", source: "user" });
  assert.equal(session.answers.agents_never.source, "default");
  assert.match(session.answers.agents_never.value, /Never publish/);
});

test("intakeForTeam reads the linked repo snapshot", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Web", "acme/web");
  const gh = {
    async getRepoSnapshot() { return { tree: ["index.html"], files: {}, commits: [] }; },
  } as unknown as GithubApi;
  const qs = await intakeForTeam(hub, team, "", gh);
  assert.ok(qs.some((q) => q.id === "accessibility"));
});
