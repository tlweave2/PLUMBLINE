/** Minimal SQL surface so the same code runs on Postgres (prod) and PGlite (dev/tests). */
export interface Db {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

export async function openPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.waitReady;
  return {
    async query(sql, params) {
      const r = await pg.query(sql, params as any[]);
      return r.rows as any[];
    },
    close: () => pg.close(),
  };
}

export async function openPostgres(connectionString: string): Promise<Db> {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString, max: 5, ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false } });
  return {
    async query(sql, params) {
      const r = await pool.query(sql, params as any[]);
      return r.rows;
    },
    close: () => pool.end(),
  };
}

/** DATABASE_URL set -> Postgres; otherwise an on-disk PGlite so local dev needs no install. */
export async function openFromEnv(env: Record<string, string | undefined> = process.env): Promise<Db> {
  if (env.DATABASE_URL) return openPostgres(env.DATABASE_URL);
  return openPglite(env.PLUMBLINE_DATA_DIR ?? ".plumbline/data");
}

const SCHEMA = [
  `create table if not exists teams (
     id text primary key,
     name text not null,
     slug text unique not null,
     token_hash text unique not null,
     repo text,
     plan_md text not null default '',
     plan_updated_at text,
     created_at text not null
   )`,
  `create table if not exists log_entries (
     id serial primary key,
     team_id text not null references teams(id),
     at text not null,
     author text not null,
     milestone text,
     summary text not null,
     files text not null default '[]'
   )`,
  `create index if not exists log_team_idx on log_entries(team_id, id)`,
  `create table if not exists questions (
     id serial primary key,
     team_id text not null references teams(id),
     number int not null,
     text text not null,
     status text not null default 'open',
     raised_by text,
     raised_on text,
     answer text,
     unique (team_id, number)
   )`,
  `create table if not exists events (
     id serial primary key,
     team_id text,
     type text not null,
     at text not null,
     meta text not null default '{}'
   )`,
  `create index if not exists events_type_idx on events(type, at)`,
  `create table if not exists installs (
     installation_id bigint primary key,
     team_id text references teams(id),
     account text,
     created_at text not null
   )`,
  `create table if not exists drift_checks (
     id serial primary key,
     team_id text not null references teams(id),
     repo text not null,
     pr_number int not null,
     head_sha text,
     title text,
     confidence text,
     comment_id text,
     verdict text not null,
     decision text,
     reason text,
     rating_token text unique not null,
     rating int,
     created_at text not null
   )`,
];

export async function migrate(db: Db): Promise<void> {
  for (const stmt of SCHEMA) await db.query(stmt);
}
