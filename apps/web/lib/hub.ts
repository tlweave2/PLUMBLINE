import { Hub, migrate, openFromEnv } from "@onplan/server";
import { readEnv } from "@onplan/core";

const g = globalThis as unknown as { __onplan?: Promise<Hub> };

/** One Hub per server process. Uses DATABASE_URL if set, else an on-disk PGlite for local dev. */
export function getHub(): Promise<Hub> {
  g.__onplan ??= (async () => {
    const db = await openFromEnv();
    await migrate(db);
    return new Hub(db);
  })();
  return g.__onplan;
}

export function baseUrl(req?: Request): string {
  const pub = readEnv("PUBLIC_URL");
  if (pub) return pub.replace(/\/$/, "");
  if (req) return new URL(req.url).origin;
  return "http://localhost:3000";
}
