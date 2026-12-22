import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertProposalRef, githubPublic } from "../src/index.js";

interface Write { method: string; url: string; body: any }

function fakeGithub(opts: { failRefs?: number } = {}) {
  const writes: Write[] = [];
  let blobs = 0;
  const fetchImpl: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = (init.method ?? "GET").toUpperCase();
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== "GET") writes.push({ method, url: url.pathname + url.search, body });
    const p = url.pathname;
    const json = (status: number, obj: unknown) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
    if (method === "GET" && p.endsWith("/git/ref/heads/main")) return json(200, { object: { sha: "baseSha" } });
    if (method === "GET" && p.endsWith("/git/commits/baseSha")) return json(200, { tree: { sha: "baseTree" } });
    if (method === "POST" && p.endsWith("/git/blobs")) return json(201, { sha: `blob${++blobs}` });
    if (method === "POST" && p.endsWith("/git/trees")) return json(201, { sha: "newTree" });
    if (method === "POST" && p.endsWith("/git/commits")) return json(201, { sha: "newCommit" });
    if (method === "POST" && p.endsWith("/git/refs")) {
      if (opts.failRefs) return json(opts.failRefs, { message: "protected branch" });
      return json(201, { ref: body.ref });
    }
    if (method === "POST" && p.endsWith("/pulls")) return json(201, { html_url: "https://github.com/o/r/pull/1" });
    return json(404, { error: p });
  };
  return { gh: githubPublic({ fetchImpl }), writes };
}

test("proposeFilesPr: one file, one commit on a plumbline/ branch, never the base", async () => {
  const { gh, writes } = fakeGithub();
  const url = await gh.proposeFilesPr!("o/r", "main", { "BUILD.md": "# Plan\n" }, "Update BUILD.md", "body");
  assert.equal(url, "https://github.com/o/r/pull/1");
  const refWrite = writes.find((w) => w.url.endsWith("/git/refs"))!;
  assert.match(refWrite.body.ref, /^refs\/heads\/plumbline\/plan-update-\d{8}-\d{6}-[0-9a-f]{6}$/);
  assert.ok(!writes.some((w) => w.body?.ref === "refs/heads/main"));
  assert.ok(!writes.some((w) => w.url.includes("/contents/")));
  assert.equal(writes.filter((w) => w.url.endsWith("/git/commits")).length, 1);
  assert.equal(writes.filter((w) => w.url.endsWith("/pulls")).length, 1);
});

test("proposeFilesPr: several files and a delete share one commit", async () => {
  const { gh, writes } = fakeGithub();
  await gh.proposeFilesPr!("o/r", "main", { "AGENTS.md": "# A\n", "CLAUDE.md": "@AGENTS.md\n", "OLD.md": null }, "Fix agent files", "body");
  assert.equal(writes.filter((w) => w.url.endsWith("/git/blobs")).length, 2);
  const tree = writes.find((w) => w.url.endsWith("/git/trees"))!;
  assert.equal(tree.body.base_tree, "baseTree");
  assert.equal(tree.body.tree.length, 3);
  assert.deepEqual(tree.body.tree.find((e: any) => e.path === "OLD.md"), { path: "OLD.md", mode: "100644", type: "blob", sha: null });
  assert.equal(writes.filter((w) => w.url.endsWith("/git/commits")).length, 1);
  assert.match(writes.find((w) => w.url.endsWith("/git/refs"))!.body.ref, /^refs\/heads\/plumbline\/fix-agent-files-/);
});

test("proposeFilesPr: a 422 from GitHub surfaces as an error with no retry", async () => {
  const { gh, writes } = fakeGithub({ failRefs: 422 });
  await assert.rejects(() => gh.proposeFilesPr!("o/r", "main", { "a.md": "x" }, "Update", "b"), /422/);
  assert.equal(writes.filter((w) => w.url.endsWith("/git/refs")).length, 1);
});

test("assertProposalRef refuses the base and anything outside refs/heads/plumbline/", () => {
  assert.throws(() => assertProposalRef("refs/heads/main", "main"), /plumbline\//);
  assert.throws(() => assertProposalRef("refs/heads/other/x", "main"), /plumbline\//);
  assert.throws(() => assertProposalRef("refs/heads/plumbline/x", "plumbline/x"), /base/);
  assert.doesNotThrow(() => assertProposalRef("refs/heads/plumbline/plan-update-1", "main"));
});

test("proposePlanPr goes through proposeFilesPr", async () => {
  const { gh, writes } = fakeGithub();
  await gh.proposePlanPr("o/r", "main", "# Plan\n", "Update BUILD.md", "body");
  assert.equal(writes.filter((w) => w.url.endsWith("/git/blobs")).length, 1);
  assert.equal(writes.filter((w) => w.url.endsWith("/contents/")).length, 0);
});

test("only github.ts writes to /repos/ with PUT, PATCH or DELETE", () => {
  const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".ts") || f === "github.ts") continue;
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    const bad = /method:\s*["'](PUT|PATCH|DELETE)["']/.test(text) && /\/repos\//.test(text);
    assert.equal(bad, false, `${f} writes to /repos/ directly`);
  }
});
