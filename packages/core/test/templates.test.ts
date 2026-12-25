import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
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

/** Run one step's script from the workflow, the way the runner does. */
function runStep(name: string, files: Record<string, string>): { stdout: string; output: string; status: number | null } {
  const lines = job("milestone-checks").split("\n");
  const from = lines.findIndex((l) => l.includes(`- name: ${name}`));
  const body = lines.slice(lines.findIndex((l, i) => i > from && l.trim() === "run: |") + 1);
  const end = body.findIndex((l) => l.trim() && !l.startsWith("          "));
  const script = body.slice(0, end < 0 ? undefined : end).map((l) => l.slice(10)).join("\n");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-wf-"));
  for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), t);
  fs.writeFileSync(path.join(dir, "out"), "");
  const r = spawnSync("bash", ["-e", "-c", script], { cwd: dir, encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: path.join(dir, "out") } });
  return { stdout: r.stdout, output: fs.readFileSync(path.join(dir, "out"), "utf8"), status: r.status };
}
const noBash = process.platform === "win32" && "needs bash";
const BUILD = "- [ ] **M1** Count words — owner: agent — check: `true` — done when: x\n- [ ] **M2** Many files — owner: agent — check: `true` — done when: y\n";
const progress = (one: string, two: string) => `| Step | Title | Status | Commit |\n|---|---|---|---|\n| 1 | Count words | ${one} | |\n| 2 | Many files | ${two} | |\n`;

test("the workflow runs a milestone's check only when PROGRESS.md shows its step as done", { skip: noBash }, () => {
  const one = runStep("Run milestone checks", { "BUILD.md": BUILD, "PROGRESS.md": progress("done", "not started") });
  assert.match(one.stdout, /title=onplan milestone checks::M1 pass$/m);
  assert.match(one.stdout, /title=M2 not checked::/);
  assert.match(runStep("Run milestone checks", { "BUILD.md": BUILD, "PROGRESS.md": progress("done", "done") }).stdout, /::M1 pass, M2 pass$/m);
  assert.match(runStep("Run milestone checks", { "BUILD.md": BUILD }).stdout, /::M1 pass, M2 pass$/m, "a repo with no table of steps works as before");
  const none = runStep("Run milestone checks", { "BUILD.md": BUILD.replaceAll("`true`", "`false`"), "PROGRESS.md": progress("not started", "not started") });
  assert.equal(none.status, 0, "a plan nobody has started has no failed check");
  assert.doesNotMatch(none.stdout, /failed|milestone checks::/);
});

test("the workflow uses the Python version the plan names", { skip: noBash }, () => {
  const version = (files: Record<string, string>) => runStep("Find the plan's Python version", files).output.trim();
  assert.equal(version({ "SPEC.md": "Runtime: Python 3.12, standard library only." }), "version=3.12");
  assert.equal(version({ "SPEC.md": "# x", "DECISIONS.md": "Use `python` 3.11.9." }), "version=3.11.9");
  assert.equal(version({ "SPEC.md": "Python 3.12", ".python-version": "3.13\n" }), "version=3.13");
  assert.equal(version({ "SPEC.md": "Node 22." }), "version=");
  assert.equal(version({}), "version=");
});
