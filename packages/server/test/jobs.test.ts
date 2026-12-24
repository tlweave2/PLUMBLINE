import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, enqueueJob, runJobOnce, recoverStaleJobs, startJobWorker, registerJobHandler, clearJobHandlers, latestJob, jobLabel, jobMessage } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); clearJobHandlers(); });

async function hub(): Promise<Hub> {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  return new Hub(db);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("enqueueJob refuses a second queued or running job of the same kind for a project", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Jobs", "acme/jobs");
  const first = await enqueueJob(h, team.id, "plan-step", { step: "draft" });
  assert.equal(first.status, "queued");
  assert.equal(jobLabel(first), "drafting the plan");
  await assert.rejects(() => enqueueJob(h, team.id, "plan-step", { step: "draft" }), /A plan step is already running for this project\./);
  const other = await enqueueJob(h, team.id, "plan-run", {});
  assert.equal(other.status, "queued");
});

test("runJobOnce records the handler message, an error and heartbeats while running", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Run", "acme/run");
  registerJobHandler("ok-kind", async () => "finished well");
  registerJobHandler("bad-kind", async () => { throw new Error("boom"); });
  await enqueueJob(h, team.id, "ok-kind", {});
  const done = await runJobOnce(h);
  assert.equal(done?.status, "done");
  assert.equal(done?.message, "finished well");
  await enqueueJob(h, team.id, "bad-kind", {});
  const failed = await runJobOnce(h);
  assert.equal(failed?.status, "failed");
  assert.equal(failed?.message, "boom");

  let heartbeatDuring = "";
  registerJobHandler("slow-kind", async (job, { hub }) => {
    await wait(1100);
    heartbeatDuring = (await hub.db.query(`select heartbeat_at from jobs where id = $1`, [job.id]))[0].heartbeat_at;
    return "slow done";
  });
  await enqueueJob(h, team.id, "slow-kind", {});
  const slow = await runJobOnce(h, { heartbeatMs: 100 });
  assert.equal(slow?.status, "done");
  assert.ok(slow?.startedAt && heartbeatDuring > slow.startedAt, `heartbeat ${heartbeatDuring} should advance past ${slow?.startedAt}`);
});

test("the worker runs one job at a time", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Serial", "acme/serial");
  let active = 0;
  let maxActive = 0;
  registerJobHandler("serial-a", async () => { active++; maxActive = Math.max(maxActive, active); await wait(30); active--; return "a"; });
  registerJobHandler("serial-b", async () => { active++; maxActive = Math.max(maxActive, active); await wait(30); active--; return "b"; });
  await enqueueJob(h, team.id, "serial-a", {});
  await enqueueJob(h, team.id, "serial-b", {});
  const stop = startJobWorker(h, { intervalMs: 10, heartbeatMs: 50 });
  for (let i = 0; i < 100; i++) {
    const rows = await h.db.query(`select status from jobs where team_id = $1`, [team.id]);
    if (rows.length === 2 && rows.every((r: any) => r.status === "done")) break;
    await wait(20);
  }
  stop();
  assert.equal(maxActive, 1);
  const rows = await h.db.query(`select status from jobs where team_id = $1 order by id`, [team.id]);
  assert.deepEqual(rows.map((r: any) => r.status), ["done", "done"]);
});

test("a stale running job goes back to queued and resumes after a simulated restart", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Resume", "acme/resume");
  let runs = 0;
  registerJobHandler("resume-kind", async () => { runs++; return "resumed and done"; });
  const old = new Date(h.now().getTime() - 3 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await h.db.query(
    `insert into jobs (team_id, kind, payload, status, created_at, started_at, heartbeat_at) values ($1,'resume-kind','{}','running',$2,$2,$2)`,
    [team.id, old],
  );
  assert.equal(await recoverStaleJobs(h), 1);
  const queued = (await h.db.query(`select status, started_at from jobs where team_id = $1`, [team.id]))[0];
  assert.equal(queued.status, "queued");
  assert.equal(queued.started_at, null);

  // Simulate another restart: a stale running job and the worker starting fresh.
  const old2 = new Date(h.now().getTime() - 5 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await h.db.query(`update jobs set status = 'running', started_at = $2, heartbeat_at = $2 where team_id = $1`, [team.id, old2]);
  const stop = startJobWorker(h, { intervalMs: 10, heartbeatMs: 50 });
  for (let i = 0; i < 100; i++) {
    if ((await latestJob(h, team.id))?.status === "done") break;
    await wait(20);
  }
  stop();
  const job = await latestJob(h, team.id);
  assert.equal(job?.status, "done");
  assert.equal(job?.message, "resumed and done");
  assert.equal(runs, 1);
});

test("a job another process left running is resumed while the worker runs, not only at start", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Redeploy", "acme/redeploy");
  registerJobHandler("redeploy-kind", async () => "resumed after redeploy");
  const stop = startJobWorker(h, { intervalMs: 10, heartbeatMs: 50, recoverMs: 30 });
  await wait(60);
  const old = new Date(h.now().getTime() - 3 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  await h.db.query(`insert into jobs (team_id, kind, payload, status, created_at, started_at, heartbeat_at) values ($1,'redeploy-kind','{}','running',$2,$2,$2)`, [team.id, old]);
  for (let i = 0; i < 100 && (await latestJob(h, team.id))?.status !== "done"; i++) await wait(20);
  stop();
  assert.equal((await latestJob(h, team.id))?.message, "resumed after redeploy");
});

test("one project's long job doesn't hold up another project's", async () => {
  const h = await hub();
  const { team: a } = await h.createTeam("Long", "acme/long");
  const { team: b } = await h.createTeam("Short", "acme/short");
  let finish = () => {};
  registerJobHandler("long-kind", () => new Promise<string>((r) => { finish = () => r("long done"); }));
  registerJobHandler("short-kind", async () => "short done");
  await enqueueJob(h, a.id, "long-kind", {});
  await enqueueJob(h, b.id, "short-kind", {});
  const stop = startJobWorker(h, { intervalMs: 10 });
  for (let i = 0; i < 100 && (await latestJob(h, b.id))?.status !== "done"; i++) await wait(20);
  assert.equal((await latestJob(h, b.id))?.message, "short done");
  assert.equal((await latestJob(h, a.id))?.status, "running");
  finish();
  for (let i = 0; i < 100 && (await latestJob(h, a.id))?.status !== "done"; i++) await wait(20);
  stop();
  assert.equal((await latestJob(h, a.id))?.message, "long done");
});

test("jobMessage says the planner's command-line messages in website words", () => {
  const web = (message: string) => jobMessage({ message });
  assert.match(web("Before any planning: confirm what you're building. intent/answers.md has 3 examples; then run: npm run plan -- --apply --dir run_x"), /Check that this is what you're building/);
  assert.equal(web("Round 2: 1 choices (1 need your decision; the rest are filled in). Fill in rounds/02/answers.md, then run: npm run plan -- --apply --dir run_x"), "Set 3: 1 question is ready for you below.", "a job from before sets counted from 1");
  assert.equal(web("Set 1: 9 choices (9 need your decision; the rest have a proposed answer filled in). Fill in rounds/00/answers.md, then run: npm run plan -- --apply --dir run_x"), "Set 1: 9 questions are ready for you below.");
  for (const m of ["second ran out of output tokens; raise maxTokens for it in the config", "claude ran out of output tokens"]) {
    assert.match(web(m), /answer was too long.*Press Try again/);
    assert.doesNotMatch(web(m), /token|config|claude|second/i);
  }
  assert.doesNotMatch(web("draft answer from claude is still invalid after a retry:\nSPEC.md: slot"), /SPEC|claude|retry:/);
  assert.equal(web("The outlines agree: no guesses. The plan is in final. To check it again, run: npm run plan -- --dir run_x"), "The outlines agree: no guesses. The plan is in final.");
  assert.match(web("This run has spent about $20.01, which reaches budgetUsd ($20). Raise budgetUsd in config.json and run the same command again to go on."), /spent about \$20\.01.*ONPLAN_PLAN_RUN_BUDGET_USD.*Try again/);
  assert.equal(web("Plan written by AI."), "Plan written by AI.");
});
