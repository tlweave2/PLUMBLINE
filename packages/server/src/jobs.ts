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
    "design-draft": "drafting the design",
    "design-answer": "updating the design",
    "design-approve": "writing the milestones",
    "generate-plan": "writing the plan",
    "review-plan": "reviewing the plan",
  };
  return labels[job.kind] ?? "working";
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
export async function runJobOnce(hub: Hub, opts: { heartbeatMs?: number } = {}): Promise<Job | undefined> {
  const row = (await hub.db.query(`select * from jobs where status = 'queued' order by id limit 1`))[0];
  if (!row) return undefined;
  const job = rowToJob(row);
  const startedAt = iso(hub.now());
  const claimed = await hub.db.query(`update jobs set status = 'running', started_at = $2, heartbeat_at = $2 where id = $1 and status = 'queued' returning id`, [job.id, startedAt]);
  if (!claimed.length) return undefined;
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
    const finishedAt = iso(hub.now());
    const rows = await hub.db.query(`update jobs set status = 'failed', message = $2, finished_at = $3, heartbeat_at = $3 where id = $1 returning *`, [job.id, String(e?.message ?? e).slice(0, 1000), finishedAt]);
    return rowToJob(rows[0]);
  } finally {
    clearInterval(timer);
  }
}

/** Start the in-process worker. It runs one job at a time and resumes stale jobs on start. */
export function startJobWorker(hub: Hub, opts: { intervalMs?: number; heartbeatMs?: number } = {}): () => void {
  let stopped = false;
  let busy = false;
  const tick = async () => {
    if (stopped || busy) return;
    busy = true;
    try {
      await runJobOnce(hub, { heartbeatMs: opts.heartbeatMs });
    } catch {
      /* a failed job is recorded in the jobs table; keep the worker alive */
    } finally {
      busy = false;
    }
  };
  void recoverStaleJobs(hub).catch(() => {}).then(() => tick());
  const timer = setInterval(() => { void tick(); }, opts.intervalMs ?? 1000);
  timer.unref?.();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
