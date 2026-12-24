import { randomBytes } from "node:crypto";
import type { RunStore } from "@onplan/planner";
import type { Db } from "./db.js";

export interface PlanRunRow {
  id: string;
  teamId: string;
  createdAt: string;
  phase: string;
  round: number;
  spentUsd: number;
  status: string;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

/**
 * RunStore backed by plan_run_files in Postgres/PGlite. Files are loaded for the run up front so the
 * planner keeps its synchronous file API; writes update memory at once and are saved by flush().
 */
export class DbStore implements RunStore {
  private files = new Map<string, string>();
  private pending: Promise<void>[] = [];
  /** The last save of each file. Saves use a connection pool, so an older one could otherwise land after a newer one. */
  private last = new Map<string, Promise<void>>();

  /** With `hold`, writes wait in memory until flush(), so work that fails halfway saves nothing. */
  private held?: Map<string, () => Promise<void>>;

  constructor(public readonly db: Db, public readonly teamId: string, public readonly runId: string, opts: { hold?: boolean } = {}) {
    if (opts.hold) this.held = new Map();
  }

  static async open(db: Db, teamId: string, runId: string, opts: { hold?: boolean } = {}): Promise<DbStore> {
    const store = new DbStore(db, teamId, runId, opts);
    const rows = await db.query(`select path, body from plan_run_files where team_id = $1 and run_id = $2`, [teamId, runId]);
    for (const r of rows) store.files.set(r.path, r.body);
    return store;
  }

  read(rel: string): string {
    if (!this.files.has(rel)) throw new Error(`No such run file: ${rel}`);
    return this.files.get(rel)!;
  }

  write(rel: string, text: string): void {
    this.files.set(rel, text);
    const save = () => this.db
      .query(
        `insert into plan_run_files (team_id, run_id, path, body, updated_at) values ($1,$2,$3,$4,$5)
         on conflict (team_id, run_id, path) do update set body = excluded.body, updated_at = excluded.updated_at`,
        [this.teamId, this.runId, rel, text, iso(new Date())],
      )
      .then(() => undefined);
    if (this.held) this.held.set(rel, save);
    else this.queue(rel, save);
  }

  private queue(rel: string, save: () => Promise<void>): void {
    const before = this.last.get(rel);
    const p = before ? before.then(save, save) : save();
    this.last.set(rel, p);
    this.pending.push(p);
    void p.catch(() => {});
  }

  exists(rel: string): boolean {
    return this.files.has(rel);
  }

  list(prefix: string): string[] {
    return [...this.files.keys()].filter((k) => k.startsWith(prefix)).sort();
  }

  async flush(): Promise<void> {
    if (this.held) {
      const held = [...this.held];
      this.held.clear();
      for (const [rel, save] of held) this.queue(rel, save);
    }
    while (this.pending.length) {
      const batch = this.pending;
      this.pending = [];
      await Promise.all(batch);
    }
  }
}

/** Start a new run for a project, archiving the previous active one. */
export async function createDbStore(db: Db, teamId: string): Promise<DbStore> {
  await db.query(`update plan_runs set status = 'archived' where team_id = $1 and status = 'active'`, [teamId]);
  const id = `run_${randomBytes(9).toString("base64url")}`;
  await db.query(`insert into plan_runs (id, team_id, created_at, phase, round, spent_usd, status) values ($1,$2,$3,'intent',0,0,'active')`, [id, teamId, iso(new Date())]);
  return new DbStore(db, teamId, id);
}

function rowToRun(r: any): PlanRunRow {
  return { id: r.id, teamId: r.team_id, createdAt: r.created_at, phase: r.phase, round: Number(r.round ?? 0), spentUsd: Number(r.spent_usd ?? 0), status: r.status };
}

export async function activeRun(db: Db, teamId: string): Promise<PlanRunRow | undefined> {
  const r = (await db.query(`select * from plan_runs where team_id = $1 and status = 'active' order by created_at desc, id desc limit 1`, [teamId]))[0];
  return r ? rowToRun(r) : undefined;
}

export async function latestRun(db: Db, teamId: string): Promise<PlanRunRow | undefined> {
  const r = (await db.query(`select * from plan_runs where team_id = $1 order by created_at desc, id desc limit 1`, [teamId]))[0];
  return r ? rowToRun(r) : undefined;
}

export async function saveRunMeta(db: Db, teamId: string, runId: string, meta: { phase: string; round: number; spentUsd: number; status?: string }): Promise<void> {
  await db.query(`update plan_runs set phase = $3, round = $4, spent_usd = $5${meta.status ? ", status = $6" : ""} where team_id = $1 and id = $2`, meta.status ? [teamId, runId, meta.phase, meta.round, meta.spentUsd, meta.status] : [teamId, runId, meta.phase, meta.round, meta.spentUsd]);
}
