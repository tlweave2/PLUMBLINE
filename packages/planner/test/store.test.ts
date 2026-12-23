import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FsStore, sourceFromIdea, sourceFromSnapshot } from "../src/index.js";

test("FsStore reads, writes, checks and lists files by prefix", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-store-"));
  const store = new FsStore(dir);
  assert.equal(store.exists("state.json"), false);
  assert.deepEqual(store.list(""), []);
  store.write("state.json", "{}");
  store.write("rounds/00/items.json", "[]");
  store.write("rounds/01/items.json", "[]");
  assert.equal(store.read("state.json"), "{}");
  assert.equal(store.exists("rounds/00/items.json"), true);
  assert.deepEqual(store.list("rounds/"), ["rounds/00/items.json", "rounds/01/items.json"]);
  assert.deepEqual(store.list("rounds/01"), ["rounds/01/items.json"]);
  assert.ok(fs.existsSync(path.join(dir, "rounds", "00", "items.json")));
});

test("sources can be built from idea text and a repo snapshot without a folder", () => {
  const idea = sourceFromIdea("A command-line tool that counts words in a file.");
  assert.equal(idea.kind, "idea");
  assert.deepEqual(idea.buildTypes, ["cli"]);
  const snap = sourceFromSnapshot(["index.html", "package.json"], { "package.json": JSON.stringify({ dependencies: { react: "1" } }) }, {});
  assert.equal(snap.kind, "repo");
  assert.ok(snap.buildTypes.includes("web"));
  assert.ok(snap.text.includes("index.html"));
  const withPlan = sourceFromSnapshot([], {}, { "SPEC.md": "A command-line tool for words." });
  assert.ok(withPlan.buildTypes.includes("cli"));
});
