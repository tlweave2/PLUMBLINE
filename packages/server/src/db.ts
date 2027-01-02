import { readEnv } from "@onplan/core";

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
  const pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 10_000, ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false } });
  // Without a listener, Postgres closing an idle connection (a restart, for example) would crash the process.
  pool.on("error", (e: Error) => console.error(`[db] connection lost: ${e.message}`));
  return {
    async query(sql, params) {
      const r = await pool.query(sql, params as any[]);
      return r.rows;
    },
    close: () => pool.end(),
  };
}

/** DATABASE_URL set -> Postgres; otherwise an on-disk PGlite so local dev needs no install. */
export async function openFromEnv(e: Record<string, string | undefined> = process.env): Promise<Db> {
  if (e.DATABASE_URL) return openPostgres(e.DATABASE_URL);
  const dataDir = readEnv("DATA_DIR", e);
  if (e.NODE_ENV === "production" && !dataDir) throw new Error("DATABASE_URL must be set in production");
  return openPglite(dataDir ?? ".onplan/data");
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
  `alter table teams add column if not exists writeback int not null default 0`,
  `alter table teams add column if not exists installation_id bigint`,
  `alter table teams add column if not exists digest_slack text`,
  `alter table teams add column if not exists digest_email int not null default 0`,
  `alter table teams add column if not exists last_digest_at text`,
  `alter table teams add column if not exists source_of_truth text not null default 'hosted'`,
  `alter table teams add column if not exists deploy_kind text not null default 'none'`,
  `alter table teams add column if not exists coolify_url text`,
  `alter table teams add column if not exists coolify_token_enc text`,
  `alter table teams add column if not exists coolify_app_uuid text`,
  `alter table teams add column if not exists coolify_hook_hash text`,
  `alter table teams add column if not exists secret_set_at text`,
  `create table if not exists users (
     id text primary key,
     email text unique not null,
     pass_hash text not null,
     created_at text not null
   )`,
  `alter table users add column if not exists github_id text`,
  `alter table users add column if not exists github_login text`,
  `alter table users add column if not exists gh_token_enc text`,
  `alter table users add column if not exists gh_token_exp text`,
  `alter table users add column if not exists intro_seen_at text`,
  `create unique index if not exists users_github_id on users (github_id)`,
  `create table if not exists memberships (
     user_id text not null references users(id),
     team_id text not null references teams(id),
     role text not null default 'owner',
     primary key (user_id, team_id)
   )`,
  `create table if not exists oauth_clients (
     client_id text primary key,
     secret_hash text,
     name text not null,
     redirect_uris text not null,
     created_at text not null
   )`,
  `create table if not exists oauth_codes (
     code_hash text primary key,
     client_id text not null,
     user_id text not null,
     team_id text not null,
     redirect_uri text not null,
     code_challenge text not null,
     expires_at text not null,
     used int not null default 0
   )`,
  `create table if not exists oauth_tokens (
     token_hash text primary key,
     kind text not null,
     client_id text not null,
     user_id text not null,
     team_id text not null,
     expires_at text not null,
     revoked int not null default 0
   )`,
  `create table if not exists claims (
     id serial primary key,
     team_id text not null references teams(id),
     milestone text not null,
     claimant text not null,
     claimed_at text not null,
     expires_at text not null,
     released_at text
   )`,
  `create index if not exists claims_team_idx on claims(team_id, milestone)`,
  `create table if not exists invites (
     token_hash text primary key,
     team_id text not null references teams(id),
     created_by text not null,
     expires_at text not null,
     used_by text
   )`,
  `create table if not exists design_drafts (
     id serial primary key,
     team_id text not null unique references teams(id),
     created_at text not null,
     updated_at text not null,
     description text not null default '',
     snapshot text not null default '',
     design text not null default '[]',
     questions text not null default '[]',
     answers text not null default '',
     status text not null default 'questions'
   )`,
  `create table if not exists proposals (
     id serial primary key,
     team_id text not null references teams(id),
     kind text not null,
     payload text not null,
     reason text not null,
     source text not null,
     status text not null default 'open',
     created_at text not null
   )`,
  `create table if not exists agent_checks (
     id serial primary key,
     team_id text not null references teams(id),
     created_at text not null,
     repo text,
     ref text,
     commit_sha text,
     findings text
   )`,
  `create table if not exists plan_sessions (
     id serial primary key,
     team_id text not null unique references teams(id),
     created_at text not null,
     state text not null default 'intake',
     answers text not null default '{}',
     docs text not null default '{}',
     choices text not null default '[]',
     gaps text not null default '[]',
     updated_at text not null,
     build_types text not null default '[]'
   )`,
  `alter table plan_sessions add column if not exists build_types text not null default '[]'`,
  `alter table plan_sessions add column if not exists description text not null default ''`,
  `create table if not exists plan_locks (
     id serial primary key,
     team_id text not null references teams(id),
     created_at text not null,
     version int not null,
     pr_url text not null
   )`,
  `alter table plan_locks add column if not exists run_id text`,
  `create table if not exists repo_state (
     team_id text primary key,
     data text,
     fetched_at text
   )`,
  `create table if not exists plan_checks (
     id serial primary key,
     team_id text not null references teams(id),
     created_at text not null,
     repo text not null,
     commit_sha text not null,
     summary text not null,
     findings text not null default '[]'
   )`,
  `create table if not exists races (
     id serial primary key,
     team_id text not null references teams(id),
     created_at text not null,
     step text not null,
     agent text not null,
     passed int not null,
     seconds int not null,
     cost_usd double precision,
     input_tokens int,
     output_tokens int,
     files text not null default '[]',
     added int not null default 0,
     removed int not null default 0,
     branch text not null,
     exit_code int not null default 0,
     timed_out int not null default 0
   )`,
  `create table if not exists lessons (
     id serial primary key,
     team_id text not null references teams(id),
     created_at text not null,
     user_id text not null,
     build_types text not null,
     question text not null,
     step_title text
   )`,
  // What onplan learns from a person's own runs (DEC-111): kind, checklist pack and the text, in question.
  `alter table lessons add column if not exists kind text not null default 'question'`,
  `alter table lessons add column if not exists pack text`,
  `alter table lessons add column if not exists topic text`,
  `create index if not exists lessons_user on lessons (user_id, id)`,
  `create table if not exists llm_usage (
     id serial primary key,
     team_id text not null references teams(id),
     at text not null,
     model text not null,
     input_tokens int not null default 0,
     output_tokens int not null default 0,
     usd double precision not null default 0,
     source text not null
   )`,
  `create index if not exists llm_usage_team_at_idx on llm_usage(team_id, at)`,
  `create table if not exists jobs (
     id serial primary key,
     team_id text not null references teams(id),
     kind text not null,
     payload text not null default '{}',
     status text not null default 'queued',
     message text,
     created_at text not null,
     started_at text,
     finished_at text,
     heartbeat_at text
   )`,
  `create index if not exists jobs_team_idx on jobs(team_id, id)`,
  `create table if not exists plan_runs (
     id text primary key,
     team_id text not null references teams(id),
     created_at text not null,
     phase text not null default 'intent',
     round int not null default 0,
     spent_usd double precision not null default 0,
     status text not null default 'active'
   )`,
  `create index if not exists plan_runs_team_idx on plan_runs(team_id, created_at)`,
  `create table if not exists plan_run_files (
     team_id text not null references teams(id),
     run_id text not null,
     path text not null,
     body text not null,
     updated_at text not null,
     primary key (team_id, run_id, path)
   )`,
  `create table if not exists milestone_reports (
     id serial primary key,
     team_id text not null references teams(id),
     created_at text not null,
     milestone text not null,
     command text not null,
     passed int not null,
     output_tail text not null default '',
     source text not null
   )`,
  `create table if not exists plan_tasks (
     id text primary key,
     team_id text not null references teams(id),
     run_id text not null,
     call_id text not null,
     step text not null,
     request text not null,
     status text not null default 'open',
     errors text not null default '[]',
     created_at text not null,
     updated_at text not null,
     unique (team_id, run_id, call_id)
   )`,
  `create table if not exists plan_uploads (
     team_id text not null references teams(id),
     run_id text not null,
     sha256 text not null,
     media_type text not null,
     bytes bytea not null,
     created_at text not null,
     primary key (team_id, run_id, sha256)
   )`,
];

export async function migrate(db: Db): Promise<void> {
  for (const stmt of SCHEMA) await db.query(stmt);
}
