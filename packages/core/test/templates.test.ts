import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEMPLATES } from "../src/templates.js";

test("templates.ts matches templates/agent-files/files/*.tmpl (DEC-38)", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const dir = path.join(root, "templates", "agent-files", "files");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".tmpl") || f === "onplan-stop.mjs").sort();
  assert.deepEqual(Object.keys(TEMPLATES).sort(), files);
  for (const f of files) assert.equal(TEMPLATES[f], fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n"), f);
});

const workflow = () => TEMPLATES["plan-check.yml.tmpl"];
const job = (name: string) => workflow().split(/^  (?=[\w-]+:$)/m).find((b) => b.startsWith(name + ":")) ?? "";

test("both workflow jobs check out the repo, and the milestone checks install npm dependencies first", () => {
  assert.match(job("plan-check"), /uses: actions\/checkout@v4/);
  const checks = job("milestone-checks");
  const checkout = checks.indexOf("uses: actions/checkout@v4");
  const install = checks.indexOf("if [ -f package-lock.json ]; then npm ci; fi");
  const run = checks.indexOf("- name: Run milestone checks");
  assert.ok(checkout >= 0 && checkout < install && install < run);
});

test("the tool ref fallback is main, a commit, or a tag that exists", (t) => {
  const ref = workflow().match(/vars\.ONPLAN_TOOL_REF \|\| '([^']+)'/)?.[1];
  assert.ok(ref, "no fallback ref in the template");
  if (ref === "main" || /^[0-9a-f]{40}$/.test(ref)) return;
  const git = (...args: string[]) => spawnSync("git", args, { cwd: path.dirname(fileURLToPath(import.meta.url)), encoding: "utf8" });
  const tags = git("tag", "-l");
  const names = tags.status === 0 ? tags.stdout.split(/\r?\n/).filter(Boolean) : [];
  // A shallow CI clone has no tags even when the repo does.
  if (tags.status !== 0 || (!names.length && git("rev-parse", "--is-shallow-repository").stdout.trim() === "true")) return t.skip("git tags can't be read");
  assert.ok(names.includes(ref), `no tag named ${ref}`);
});
