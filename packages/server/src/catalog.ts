import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { readEnv } from "@onplan/core";

/**
 * The requirements catalog (catalog/db/*.sql): node types, slots, companion rules and cross-link checks,
 * loaded into its own Postgres schema `onplan_catalog`. It is hand-written and versioned; this loader only
 * copies it into the database when the files change. App tables are untouched.
 */
export const CATALOG_FILES = ["schema.sql", "seed.sql", "checks.sql", "checks_more.sql"] as const;
const LOCK_KEY = 7310231;

/** Runs SQL for the loader: `query` takes parameters, `exec` runs a whole file of statements. */
export interface CatalogRunner {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
}

export interface CatalogLoadResult {
  status: "loaded" | "up_to_date" | "skipped";
  version?: string;
  reason?: string;
  ms?: number;
}

export interface CatalogFiles {
  dir: string;
  version: string;
  sha256: string;
  files: { name: string; sql: string }[];
}

/** Finds catalog/db from the repo root, a package folder or apps/web; ONPLAN_CATALOG_DIR overrides. */
export function findCatalogDir(e: Record<string, string | undefined> = process.env, cwd: string = process.cwd()): string | undefined {
  const override = readEnv("CATALOG_DIR", e);
  const candidates = override ? [resolve(cwd, override)] : ["catalog/db", "../catalog/db", "../../catalog/db"].map((p) => resolve(cwd, p));
  return candidates.find((d) => CATALOG_FILES.every((f) => existsSync(join(d, f))));
}

export function readCatalog(dir: string): CatalogFiles {
  const files = CATALOG_FILES.map((name) => ({ name, sql: readFileSync(join(dir, name), "utf8") }));
  const hash = createHash("sha256");
  for (const f of files) hash.update(f.name).update("\0").update(f.sql);
  const seed = files.find((f) => f.name === "seed.sql")?.sql ?? "";
  const version = /INSERT INTO catalog_version\(version[^)]*\) VALUES \('([^']+)'/.exec(seed)?.[1] ?? "unknown";
  return { dir, version, sha256: hash.digest("hex"), files };
}

/**
 * Loads the catalog unless the same files are already loaded. Replaces the whole `onplan_catalog` schema,
 * except when plans are stored in it: then it keeps the loaded catalog and says why. Every statement here names
 * its schema, because the catalog files set search_path for the session.
 */
export async function loadCatalog(db: CatalogRunner, dir: string): Promise<CatalogLoadResult> {
  const cat = readCatalog(dir);
  const t0 = Date.now();
  await db.query("select pg_advisory_lock($1)", [LOCK_KEY]);
  try {
    await db.query(`create table if not exists public.onplan_catalog_meta (
      id integer primary key,
      version text not null,
      sha256 text not null,
      loaded_at text not null
    )`);
    const [meta] = await db.query<{ version: string; sha256: string }>("select version, sha256 from public.onplan_catalog_meta where id = 1");
    const [found] = await db.query<{ slot: string | null; plan: string | null }>(
      "select to_regclass('onplan_catalog.slot')::text as slot, to_regclass('onplan_catalog.plan')::text as plan",
    );
    if (meta?.sha256 === cat.sha256 && found?.slot) return { status: "up_to_date", version: cat.version };
    if (found?.plan) {
      const [c] = await db.query<{ n: number | string }>("select count(*)::int as n from onplan_catalog.plan");
      if (Number(c?.n ?? 0) > 0) {
        return { status: "skipped", version: meta?.version, reason: `plans are stored in onplan_catalog, so catalog ${cat.version} was not loaded over them` };
      }
    }
    try {
      await db.exec("drop schema if exists onplan_catalog cascade");
      for (const f of cat.files) await db.exec(f.sql);
      await db.exec("reset search_path");
    } catch (err) {
      await db.exec("rollback").catch(() => {});
      throw err;
    }
    await db.query(
      `insert into public.onplan_catalog_meta (id, version, sha256, loaded_at) values (1, $1, $2, $3)
       on conflict (id) do update set version = excluded.version, sha256 = excluded.sha256, loaded_at = excluded.loaded_at`,
      [cat.version, cat.sha256, new Date().toISOString()],
    );
    return { status: "loaded", version: cat.version, ms: Date.now() - t0 };
  } finally {
    await db.exec("reset search_path").catch(() => {});
    await db.query("select pg_advisory_unlock($1)", [LOCK_KEY]).catch(() => {});
  }
}

/**
 * Loads the catalog into DATABASE_URL on its own connection, so no pooled connection keeps the files'
 * settings. Skips local PGlite (one process owns that folder) and ONPLAN_CATALOG=off.
 */
export async function loadCatalogFromEnv(e: Record<string, string | undefined> = process.env): Promise<CatalogLoadResult> {
  if ((readEnv("CATALOG", e) ?? "").toLowerCase() === "off") return { status: "skipped", reason: "ONPLAN_CATALOG=off" };
  const url = e.DATABASE_URL;
  if (!url) return { status: "skipped", reason: "no DATABASE_URL; the catalog loads into Postgres only" };
  const dir = findCatalogDir(e);
  if (!dir) return { status: "skipped", reason: "catalog/db not found" };
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url, ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
  await client.connect();
  try {
    return await loadCatalog(
      {
        async query(sql, params) {
          const r = await client.query(sql, params as any[]);
          return r.rows as any[];
        },
        async exec(sql) {
          await client.query(sql);
        },
      },
      dir,
    );
  } finally {
    await client.end().catch(() => {});
  }
}

export function describeCatalogLoad(r: CatalogLoadResult): string {
  return `[catalog] ${r.status}${r.version ? ` ${r.version}` : ""}${r.reason ? `: ${r.reason}` : ""}${r.ms !== undefined ? ` (${r.ms} ms)` : ""}`;
}
