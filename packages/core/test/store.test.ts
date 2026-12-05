import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { SKELETON } from "../src/index.js";
import { PlanStore, findBuildFile } from "../src/store.js";

test("concurrent writes never lose entries", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "pl-"));
  const file = path.join(dir, "BUILD.md");
  await writeFile(file, SKELETON("T"));
  const store = new PlanStore(file);
  await Promise.all(
    Array.from({ length: 25 }, (_, i) => store.logChange({ time: `t${i}`, author: "a", summary: `s${i}`, files: [] })),
  );
  assert.equal((await store.read()).plan.log.length, 25);
  const q = await Promise.all([store.raiseQuestion("a?", "x", "d"), store.raiseQuestion("b?", "y", "d")]);
  assert.notEqual(q[0].id, q[1].id);
});

test("findBuildFile walks up", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "pl-"));
  await writeFile(path.join(dir, "BUILD.md"), "# x");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(path.join(dir, "a/b"), { recursive: true });
  assert.equal(await findBuildFile(path.join(dir, "a/b")), path.join(dir, "BUILD.md"));
});
