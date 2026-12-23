import test from "node:test";
import assert from "node:assert/strict";
import { DbStore, type Db } from "../src/index.js";

test("saving one file twice in a row keeps the newer text, however long the first save takes", async () => {
  const saved = new Map<string, string>();
  const delays = [30, 0, 0]; // a connection pool finishes queries in any order
  let running = 0;
  let together = 0;
  const db = {
    async query(_sql: string, params: any[]) {
      together = Math.max(together, ++running);
      await new Promise((r) => setTimeout(r, delays.shift() ?? 0));
      running--;
      saved.set(params[2], params[3]);
      return [];
    },
  } as unknown as Db;
  const store = new DbStore(db, "t", "r");
  store.write("state.json", "finalize");
  store.write("state.json", "done");
  store.write("final/SPEC.md", "spec");
  await store.flush();
  assert.equal(saved.get("state.json"), "done");
  assert.equal(saved.get("final/SPEC.md"), "spec");
  assert.equal(together, 2, "different files are still saved side by side");
});

test("a failed save is reported by flush, and a later save of the same file still goes through", async () => {
  const saved: string[] = [];
  const db = { async query(_s: string, p: any[]) { if (p[3] === "bad") throw new Error("connection lost"); saved.push(p[3]); return []; } } as unknown as Db;
  const store = new DbStore(db, "t", "r");
  store.write("a", "bad");
  store.write("a", "good");
  await assert.rejects(store.flush(), /connection lost/);
  await store.flush();
  assert.deepEqual(saved, ["good"]);
});
