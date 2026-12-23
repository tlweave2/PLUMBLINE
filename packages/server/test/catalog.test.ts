import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { findCatalogDir, readCatalog, loadCatalog, loadCatalogFromEnv, describeCatalogLoad, type CatalogRunner } from "../src/index.js";

function runner(pg: PGlite): CatalogRunner {
  return {
    async query(sql, params) {
      return (await pg.query(sql, params as any[])).rows as any[];
    },
    async exec(sql) {
      await pg.exec(sql);
    },
  };
}

test("finds catalog/db from the package folder and reads its version and checksum", () => {
  const dir = findCatalogDir({}, process.cwd());
  assert.ok(dir, "catalog/db should be found from packages/server");
  const cat = readCatalog(dir!);
  assert.match(cat.version, /^\d+\.\d+\.\d+/);
  assert.equal(cat.sha256.length, 64);
  assert.deepEqual(cat.files.map((f) => f.name), ["schema.sql", "seed.sql", "checks.sql", "checks_more.sql"]);
});

test("loadCatalogFromEnv skips when turned off or when there is no Postgres URL", async () => {
  assert.equal((await loadCatalogFromEnv({ ONPLAN_CATALOG: "off", DATABASE_URL: "postgres://x/y" })).status, "skipped");
  const none = await loadCatalogFromEnv({});
  assert.equal(none.status, "skipped");
  assert.match(describeCatalogLoad(none), /^\[catalog\] skipped: no DATABASE_URL/);
});

test("loads the whole catalog, skips when unchanged, refuses bad plan data and keeps a catalog that has plans", { timeout: 600_000 }, async () => {
  const pg = new PGlite();
  const db = runner(pg);
  const dir = findCatalogDir({}, process.cwd())!;
  try {
    const first = await loadCatalog(db, dir);
    assert.equal(first.status, "loaded");
    const [{ slots }] = await db.query<{ slots: number }>("select count(*)::int as slots from onplan_catalog.slot");
    assert.ok(slots > 2000, `expected the full catalog, got ${slots} slots`);
    const [{ checks }] = await db.query<{ checks: number }>("select count(*)::int as checks from onplan_catalog.crosslink_rule where implemented_in is not null");
    assert.ok(checks > 200);

    const [{ unpicked }] = await db.query<{ unpicked: number }>(
      `select count(*)::int as unpicked from onplan_catalog.slot
        where (default_policy = 'ask' or (default_policy = 'derive' and extra->>'derive_fallback' = 'ask'))
          and jsonb_array_length(coalesce(extra->'recommended', '[]'::jsonb)) = 0`,
    );
    assert.equal(unpicked, 0, "every question in the catalog has a pre-picked answer");

    const again = await loadCatalog(db, dir);
    const why = JSON.stringify({ meta: await db.query("select version, sha256 from public.onplan_catalog_meta"), path: await db.query("show search_path") });
    assert.equal(again.status, "up_to_date", why);

    // a plan: the database checks values and link types against the catalog from a plain session
    const [{ id: planId }] = await db.query<{ id: number }>(
      "insert into onplan_catalog.plan(name, catalog_version) values ('test', $1) returning id",
      [first.version],
    );
    const node = async (type: string, name: string) =>
      (await db.query<{ id: number }>("insert into onplan_catalog.plan_node(plan_id, node_type_id, name) values ($1, $2, $3) returning id", [planId, type, name]))[0].id;
    const entity = await node("data_entity", "Todo");
    const screen = await node("screen", "Todo list");
    await assert.rejects(
      () => db.query("insert into onplan_catalog.plan_link(plan_id, link_type_id, from_node, to_node) values ($1, 'navigates_to', $2, $3)", [planId, entity, screen]),
      "a data entity cannot navigate to a screen",
    );
    await assert.rejects(
      () => db.query("insert into onplan_catalog.plan_slot_value(plan_node_id, slot_id, status, value) values ($1, 'screen.kind', 'filled', '\"banana\"'::jsonb)", [screen]),
      "screen.kind only takes catalog values",
    );
    const findings = await db.query("select rule_id from onplan_catalog.v_xl_all where plan_id = $1", [planId]);
    assert.ok(Array.isArray(findings));

    // plans now live in the catalog schema: a changed catalog is not loaded over them
    await db.query("update public.onplan_catalog_meta set sha256 = 'changed' where id = 1");
    const kept = await loadCatalog(db, dir);
    assert.equal(kept.status, "skipped");
    assert.match(kept.reason ?? "", /plans are stored/);
  } finally {
    await pg.close();
  }
});
