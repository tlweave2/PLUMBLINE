import type { Hub } from "./hub.js";

export type JobStatus = "queued" | "running" | "done" | "failed";

export interface Job {
  id: number;
  teamId: string;
  kind: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  message: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  heartbeatAt: string | null;
}

export type JobHandler = (job: Job, deps: { hub: Hub }) => Promise<string | void>;

const handlers = new Map<string, JobHandler>();

/** Register the handler for one job kind. Handlers are looked up when a job starts. */
export function registerJobHandler(kind: string, handler: JobHandler): void {
  handlers.set(kind, handler);
}

/** Test helper: forget registered handlers. */
export function clearJobHandlers(): void {
  handlers.clear();
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

function rowToJob(r: any): Job {
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(r.payload ?? "{}"); } catch {}
  return {
    id: Number(r.id),
    teamId: r.team_id,
    kind: r.kind,
    payload,
    status: r.status,
    message: r.message ?? null,
    createdAt: r.created_at,
    startedAt: r.started_at ?? null,
    finishedAt: r.finished_at ?? null,
    heartbeatAt: r.heartbeat_at ?? null,
  };
}

/** Queue a background job. A second queued or running job of the same kind for the project is refused. */
export async function enqueueJob(hub: Hub, teamId: string, kind: string, payload: Record<string, unknown> = {}): Promise<Job> {
  const busy = await hub.db.query(`select id from jobs where team_id = $1 and kind = $2 and status in ('queued','running') limit 1`, [teamId, kind]);
  if (busy.length) throw new Error("A plan step is already running for this project.");
  const rows = await hub.db.query(
    `insert into jobs (team_id, kind, payload, status, created_at) values ($1,$2,$3,'queued',$4) returning *`,
    [teamId, kind, JSON.stringify(payload), iso(hub.now())],
  );
  return rowToJob(rows[0]);
}

export async function latestJob(hub: Hub, teamId: string): Promise<Job | undefined> {
  const r = (await hub.db.query(`select * from jobs where team_id = $1 order by id desc limit 1`, [teamId]))[0];
  return r ? rowToJob(r) : undefined;
}

export async function getJob(hub: Hub, id: number): Promise<Job | undefined> {
  const r = (await hub.db.query(`select * from jobs where id = $1`, [id]))[0];
  return r ? rowToJob(r) : undefined;
}

export async function activeJob(hub: Hub, teamId: string): Promise<Job | undefined> {
  const r = (await hub.db.query(`select * from jobs where team_id = $1 and status in ('queued','running') order by id desc limit 1`, [teamId]))[0];
  return r ? rowToJob(r) : undefined;
}

/** Human phrase for the progress line while a job runs. */
export function jobLabel(job: Pick<Job, "kind" | "payload">): string {
  if (job.kind === "plan-step") {
    const step = String(job.payload.step ?? "");
    const labels: Record<string, string> = {
      intake: "saving intake",
      draft: "drafting the plan",
      import: "importing the plan",
      choices: "finding open choices",
      decide: "revising the plan",
      check: "checking the plan",
      outline: "outlining the build",
      acceptance: "writing acceptance criteria",
      lock: "locking the plan",
    };
    return labels[step] ?? "working on the plan";
  }
  if (job.kind === "plan-run") return job.payload.start ? "starting the plan run" : "running the plan";
  if (job.kind === "plan-apply") return "updating the plan";
  const labels: Record<string, string> = {
    "review-plan": "reviewing the plan",
  };
  return labels[job.kind] ?? "working";
}

/** The planner engine writes its messages for the command line; say the same thing for the website. */
export function jobMessage(job: Pick<Job, "message">): string {
  const m = job.message ?? "";
  if (/^Before any planning:/.test(m)) return "Check that this is what you're building, then send your answers below.";
  if (/^The outlines agree\. Last look/.test(m)) return "The outlines agree. Take a last look below before the plan is done.";
  // Jobs from before sets were numbered from 1 say "Round 0".
  const set = /^(Set|Round) (\d+): (\d+) choices/.exec(m);
  if (set) return `Set ${Number(set[2]) + (set[1] === "Round" ? 1 : 0)}: ${set[3]} question${set[3] === "1" ? " is" : "s are"} ready for you below.`;
  if (/ran out of output tokens/.test(m)) return "The AI's answer was too long, so this step didn't finish. Your answers are kept. Press Try again. If it happens again, start over with a shorter idea that covers less.";
  if (/is still invalid after a retry/.test(m)) return "The AI's answer came back incomplete twice, so this step didn't finish. Your answers are kept. Press Try again.";
  if (/Raise budgetUsd in config\.json/.test(m)) return m.replace(/, which reaches budgetUsd.*$/s, ", which is this server's limit for one plan run. Raise ONPLAN_PLAN_RUN_BUDGET_USD on the server, then press Try again.");
  if (/^Waiting for \d+ pasted answer/.test(m)) return "The next step is ready for your AI.";
  if (!m.includes("npm run plan")) return m;
  return m.split(/(?<=\.)\s+/).filter((s) => !s.includes("npm run plan")).join(" ");
}

/** Jobs whose heartbeat is older than two minutes go back to queued so a restart resumes them. */
export async function recoverStaleJobs(hub: Hub, now: Date = hub.now()): Promise<number> {
  const cutoff = iso(new Date(now.getTime() - 2 * 60_000));
  const rows = await hub.db.query(
    `update jobs set status = 'queued', started_at = null, heartbeat_at = null where status = 'running' and coalesce(heartbeat_at, started_at, created_at) < $1 returning id`,
    [cutoff],
  );
  return rows.length;
}

/** Run the oldest queued job to completion. Returns the finished job, or undefined when none is queued. */
export async function runJobOnce(hub: Hub, opts: { heartbeatMs?: number; onStart?: () => void } = {}): Promise<Job | undefined> {
  // One job at a time per project; other projects don't wait behind it.
  const row = (await hub.db.query(`select * from jobs q where q.status = 'queued' and not exists (select 1 from jobs r where r.team_id = q.team_id and r.status = 'running') order by q.id limit 1`))[0];
  if (!row) return undefined;
  const job = rowToJob(row);
  const startedAt = iso(hub.now());
  const claimed = await hub.db.query(`update jobs set status = 'running', started_at = $2, heartbeat_at = $2 where id = $1 and status = 'queued' returning id`, [job.id, startedAt]);
  if (!claimed.length) return undefined;
  opts.onStart?.();
  const heartbeatMs = opts.heartbeatMs ?? 15_000;
  const timer = setInterval(() => {
    void hub.db.query(`update jobs set heartbeat_at = $2 where id = $1 and status = 'running'`, [job.id, iso(hub.now())]).catch(() => {});
  }, heartbeatMs);
  timer.unref?.();
  try {
    const handler = handlers.get(job.kind);
    if (!handler) throw new Error(`No handler is registered for job kind ${job.kind}`);
    const message = await handler({ ...job, status: "running", startedAt, heartbeatAt: startedAt }, { hub });
    const finishedAt = iso(hub.now());
    const rows = await hub.db.query(`update jobs set status = 'done', message = $2, finished_at = $3, heartbeat_at = $3 where id = $1 returning *`, [job.id, message ?? "Done.", finishedAt]);
    return rowToJob(rows[0]);
  } catch (e: any) {
    console.error(`[job] ${job.kind} ${job.id} for ${job.teamId} failed: ${String(e?.message ?? e).slice(0, 500)}`);
    const finishedAt = iso(hub.now());
    const rows = await hub.db.query(`update jobs set status = 'failed', message = $2, finished_at = $3, heartbeat_at = $3 where id = $1 returning *`, [job.id, String(e?.message ?? e).slice(0, 1000), finishedAt]);
    return rowToJob(rows[0]);
  } finally {
    clearInterval(timer);
  }
}

const MAX_PARALLEL = 4;
const RECOVER_EVERY_MS = 15_000;

/**
 * Start the in-process worker. Each project's jobs run one at a time, up to four projects at once.
 * Jobs a restart left behind are picked up again as soon as their heartbeat is stale, not only at start.
 */
export function startJobWorker(hub: Hub, opts: { intervalMs?: number; heartbeatMs?: number; recoverMs?: number } = {}): () => void {
  let stopped = false;
  let picking = false;
  let active = 0;
  let lastError = "";
  const problem = (what: string, e: unknown) => {
    const text = `[job] ${what}: ${e instanceof Error ? e.message : String(e)}`;
    if (text !== lastError) console.error(text);
    lastError = text;
  };
  const recover = () => recoverStaleJobs(hub).then((n) => { if (n) console.log(`[job] resumed ${n} interrupted job${n === 1 ? "" : "s"}`); }).catch((e) => problem("could not look for interrupted jobs", e));
  const tick = async () => {
    if (stopped || picking || active >= MAX_PARALLEL) return;
    picking = true;
    active++;
    let started = false;
    const release = () => { if (!started) { started = true; picking = false; } };
    try {
      await runJobOnce(hub, { heartbeatMs: opts.heartbeatMs, onStart: release });
      lastError = "";
    } catch (e) {
      problem("the worker could not run a job", e);
    } finally {
      active--;
      release();
    }
  };
  void recover().then(() => tick());
  const timer = setInterval(() => { void tick(); }, opts.intervalMs ?? 1000);
  const recoverTimer = setInterval(() => { if (!stopped) void recover(); }, opts.recoverMs ?? RECOVER_EVERY_MS);
  timer.unref?.();
  recoverTimer.unref?.();
  return () => {
    stopped = true;
    clearInterval(timer);
    clearInterval(recoverTimer);
  };
}
