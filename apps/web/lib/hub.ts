import { Hub, describeCatalogLoad, loadCatalogFromEnv, migrate, openFromEnv } from "@onplan/server";
import { readEnv } from "@onplan/core";

const g = globalThis as unknown as { __onplan?: Promise<Hub> };

/** One Hub per server process. Uses DATABASE_URL if set, else an on-disk PGlite for local dev. */
export function getHub(): Promise<Hub> {
  g.__onplan ??= (async () => {
    const db = await openFromEnv();
    await migrate(db);
    loadCatalogOnce();
    return new Hub(db);
  })();
  return g.__onplan;
}

/** Loads the requirements catalog (catalog/db) into Postgres in the background, once per process. A failure is logged and never stops the app. */
function loadCatalogOnce(): void {
  const c = globalThis as unknown as { __onplanCatalog?: boolean };
  if (c.__onplanCatalog) return;
  c.__onplanCatalog = true;
  loadCatalogFromEnv()
    .then((r) => console.log(describeCatalogLoad(r)))
    .catch((err) => console.error(`[catalog] load failed: ${err instanceof Error ? err.message : String(err)}`));
}

export function baseUrl(req?: Request): string {
  const pub = readEnv("PUBLIC_URL");
  if (pub) return pub.replace(/\/$/, "");
  if (req) return new URL(req.url).origin;
  return "http://localhost:3000";
}
