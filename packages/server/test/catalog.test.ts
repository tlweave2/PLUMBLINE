import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PlanRun, canRead, fakeClient, sourceFromIdea, type CallRequest, type Requirements } from "@onplan/planner";
import { findCatalogDir, readCatalog, loadCatalog, loadCatalogFromEnv, readRequirements, describeCatalogLoad, type CatalogRunner } from "../src/index.js";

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

/** The to-do app from catalog/README.md: a drafter that follows its instructions leaves no catalog question for the person. */
async function todoAppExample(reqs: Requirements) {
  const dir = mkdtempSync(join(tmpdir(), "onplan-todo-"));
  let drafted: { id: string; status: string; answer?: string }[] = [];
  const answer = (req: CallRequest): string => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "intent") return JSON.stringify({ playback: { for_whom: "People with errands", problem: "Forgetting things", flows: ["Add a task"], out_of_scope: ["Sharing"], assumptions: ["One list", "Web only", "Email sign-in"] }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow: "Add a task", kind: n === 3 ? "error" : "normal", given: `task ${n}`, then: `shows ${n}` })), ...(/## The person's calls to ask up front/.test(req.user) ? { taste: [1, 2, 3, 4].map((n) => ({ question: `Call ${n}?`, suggested: `Answer ${n}.`, why: "It fits." })) } : {}) });
    if (tag !== "draft") throw new Error(`stop at ${tag}`);
    const must = req.user.split("## Requirement questions")[1].split("## More requirement questions")[0];
    drafted = [...must.matchAll(/^- ([a-z_.0-9]+): (.*)$/gm)].map(([, id, text]) => {
      const a = /(?:Recommended|Write): (.+)\.$/.exec(text)?.[1];
      return a ? { id, status: "answered", answer: id === "product.name" ? "Taskpad" : a, where: "recommended" } : { id, status: "open" };
    });
    const file = [...req.user.split("## Requirement questions")[0].matchAll(/^- ([a-z_]+): /gm)].map(([, id]) => ({ id, status: "answered", answer: "x", where: "LOOK.md" }));
    return JSON.stringify({ spec_md: "# Taskpad spec\n\n" + ["Purpose", "Requirements", "Interfaces", "Exact strings", "Data shapes", "Edge cases and failure modes"].map((h) => `## ${h}\n\nNone.\n`).join("\n"), build_steps_md: "# Taskpad build steps\n\n## Step 1: Start\n" + ["Goal", "Covers", "Decisions", "Files", "Interfaces", "Do", "Check", "Tests", "Safe to repeat", "Needs a person"].map((k) => `- **${k}:** ${k === "Files" ? "`src/app.ts`" : k === "Check" ? "`npm test`" : "none"}`).join("\n"), agents_md: "# Taskpad\n\n## Commands\n- Test: `npm test`\n", decisions_md: "# Taskpad decisions\n", catalog: [...file, ...drafted] });
  };
  const spec = { id: "a", api: "fake" as const };
  const config = { drafter: "a", sorter: "a", reviser: "a", generalizer: "a", outliners: ["a"], models: [spec], maxRounds: 4, whenKeyMissing: "error" as const, budgetUsd: 20 };
  const run = PlanRun.start(join(dir, "run"), sourceFromIdea("A to-do web app where people sign in with email and keep a list of tasks."), { config, clients: { a: fakeClient(spec, answer) }, env: {}, requirements: async () => reqs });
  await run.run();
  run.write("intent/answers.md", run.read("intent/answers.md").replace(/^Answer:.*$/gm, "Answer: ok"));
  await run.apply().catch((e: Error) => assert.match(e.message, /stop at (sort|outline)/)); // only the draft is under test
  assert.ok(drafted.length >= 23, `the to-do app gets its questions, got ${drafted.length}`);
  assert.deepEqual(drafted.filter((d) => d.status === "open"), [], "every question arrives with an answer");
  const items = JSON.parse(run.read("rounds/00/items.json")) as { source: string }[];
  assert.deepEqual(items.filter((i) => i.source === "catalog"), [], "no catalog question is left open");
  assert.equal(run.state.record.catalogSource, "postgres");
  assert.equal(run.state.record.requirementsVersion, reqs.version);
}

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

    const reqs = (await readRequirements(db))!;
    assert.ok(reqs.questions.length > 200, `the planner reads every question, got ${reqs.questions.length}`);
    const conditions = reqs.questions.flatMap((q) => [q.appliesWhen, ...q.recommended.flatMap((r) => (r.when ? [r.when] : []))]);
    assert.deepEqual(conditions.filter((c) => !canRead(c)), [], "the planner can read every condition");
    await todoAppExample(reqs);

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
