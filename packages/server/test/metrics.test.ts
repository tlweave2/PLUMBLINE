import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, metrics, metricsMarkdown } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("metrics count activity, ratings and 4-week retention", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const clock = { t: new Date("2026-12-01T12:00:00Z") };
  const hub = new Hub(db, () => clock.t);
  const a = (await hub.createTeam("A")).team;
  const b = (await hub.createTeam("B")).team;
  // team A is still logging 5 weeks later, team B went quiet
  await hub.event(b.id, "log_change");
  clock.t = new Date("2027-01-05T12:00:00Z");
  await hub.event(a.id, "log_change");
  await hub.event(a.id, "log_change");
  await db.query(`insert into installs (installation_id, account, created_at) values (1,'x','t')`);
  for (const [i, r] of [[1, 1], [2, 1], [3, -1], [4, null]] as const) {
    await db.query(`insert into drift_checks (team_id, repo, pr_number, verdict, reason, rating_token, rating, created_at) values ($1,'r',$2,'contradiction','x',$3,$4,'t')`, [a.id, i, `tok${i}`, r]);
  }
  const m = await metrics(hub, clock.t);
  assert.equal(m.teamsCreated, 2);
  assert.equal(m.teamsInstalled, 1);
  assert.equal(m.weeklyActiveTeams, 1);
  assert.equal(m.logEntriesPerActiveTeam, 2);
  assert.equal(m.pullRequestsChecked, 4);
  assert.equal(m.flagsRated, 3);
  assert.equal(m.usefulFlagRate, 0.67);
  assert.deepEqual(m.week4Retention, { eligible: 2, retained: 1 });
  assert.match(metricsMarkdown(m), /67% of 3 rated/);
});
