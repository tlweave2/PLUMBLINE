import { Hub, migrate, openFromEnv } from "@plumbline/server";

const g = globalThis as unknown as { __plumbline?: Promise<Hub> };

/** One Hub per server process. Uses DATABASE_URL if set, else an on-disk PGlite for local dev. */
export function getHub(): Promise<Hub> {
  g.__plumbline ??= (async () => {
    const db = await openFromEnv();
    await migrate(db);
    return new Hub(db);
  })();
  return g.__plumbline;
}

export function baseUrl(req?: Request): string {
  if (process.env.PLUMBLINE_PUBLIC_URL) return process.env.PLUMBLINE_PUBLIC_URL.replace(/\/$/, "");
  if (req) return new URL(req.url).origin;
  return "http://localhost:3000";
}
