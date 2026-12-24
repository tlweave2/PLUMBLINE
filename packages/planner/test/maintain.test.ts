import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkRepo, parseProgress, formatFindings } from "../src/maintain.js";
import { AGENTS, DECISIONS, SPEC, STEPS } from "./fixtures.js";

function repo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-check-"));
  const w = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  w("SPEC.md", SPEC.replace("## Interfaces", "Libraries: `typescript` 5.7.2.\n\n## Interfaces"));
  w("BUILD_STEPS.md", STEPS);
  w("AGENTS.md", AGENTS);
  w("DECISIONS.md", DECISIONS);
  w("package.json", JSON.stringify({ name: "demo", devDependencies: { typescript: "5.7.2" } }));
  w("package-lock.json", "{}");
  w(".gitignore", "node_modules/\n");
  w("tsconfig.json", "{}");
  w("src/count.ts", "export function countWords(text: string): number { return text.split(/\\s+/).filter(Boolean).length; }\n");
  w("test/count.test.ts", "");
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" });
  git("init", "-q");
  git("-c", "user.email=t@t", "-c", "user.name=t", "add", ".");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "step 1: count words");
  const hash = git("rev-parse", "--short", "HEAD").trim();
  w("PROGRESS.md", `# Progress\n\n| Step | Title | Status | Commit | Check run |\n|---|---|---|---|---|\n| 1 | Count words | done | ${hash} | npm test |\n\n## Blocked\n\nNone.\n`);
  git("-c", "user.email=t@t", "-c", "user.name=t", "add", ".");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "progress");
  return dir;
}

test("a repo that matches its plan passes", () => {
  const r = checkRepo(repo());
  assert.deepEqual(r.findings, [], JSON.stringify(r.findings, null, 2));
});

test("a renamed export, an unapproved library, a version drift and a bad hash are each caught", () => {
  const dir = repo();
  fs.writeFileSync(path.join(dir, "src/count.ts"), "export function wordCount(t: string): number { return 0; }\n");
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "demo", dependencies: { "left-pad": "1.3.0" }, devDependencies: { typescript: "5.8.0" } }));
  fs.writeFileSync(path.join(dir, "PROGRESS.md"), fs.readFileSync(path.join(dir, "PROGRESS.md"), "utf8").replace(/\| done \| \w+ \|/, "| done | deadbeef |"));
  execFileSync("git", ["add", "."], { cwd: dir });
  const checks = checkRepo(dir).findings.map((f) => f.check).sort();
  assert.deepEqual(checks, ["export", "library", "progress", "version"]);
});

test("a blocked note becomes a decision for the person", () => {
  const p = parseProgress("| Step | Status | Commit |\n|---|---|---|\n| 2 | blocked | |\n\n## Blocked\n\n- Step 2: which date format?\n");
  assert.deepEqual(p.blocked, ["Step 2: which date format?", "Step 2 is marked blocked in PROGRESS.md."]);
});

test("formatFindings prints the four update labels", () => {
  const out = formatFindings([
    { check: "file", update: "code", where: "a", text: "b" },
    { check: "plan", update: "plan", where: "a", text: "b" },
    { check: "export", update: "either", where: "a", text: "b" },
    { check: "blocked", update: "person", where: "a", text: "b" },
  ]);
  assert.match(out, /change the code/);
  assert.match(out, /change the plan \(through a PR with a dated DEC\)/);
  assert.match(out, /change one side to match the other/);
  assert.match(out, /a decision for a person/);
});

test("checkRepo with no plan files returns one finding and --check --json prints { summary, findings }", () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-noplan-"));
  const r = checkRepo(empty);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].check, "plan");
  const here = path.dirname(fileURLToPath(import.meta.url));
  const cli = path.resolve(here, "../src/cli.js");
  const run = spawnSync(process.execPath, [cli, "--check", repo(), "--json"], { encoding: "utf8" });
  const j = JSON.parse(run.stdout);
  assert.equal(typeof j.summary, "string");
  assert.ok(Array.isArray(j.findings));
  assert.equal(run.status, 0);
});

test("the plan-check workflow template has the trigger, Node 22, fetch-depth 0, the --check command and the token", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const t = fs.readFileSync(path.join(root, "templates/agent-files/files/plan-check.yml.tmpl"), "utf8");
  assert.match(t, /^on:/m);
  assert.match(t, /  pull_request:/);
  assert.match(t, /  push:/);
  assert.match(t, /node-version: 22/);
  assert.match(t, /fetch-depth: 0/);
  assert.match(t, /npm run plan --silent -- --check "\$GITHUB_WORKSPACE" --json/);
  assert.match(t, /ONPLAN_TOKEN/);
  assert.match(t, /\/api\/plan-check/);
  assert.match(t, /ref: \$\{\{ vars\.ONPLAN_TOOL_REF \|\| 'main' \}\}/);
  assert.doesNotMatch(t, /ref: main/);
  assert.doesNotMatch(t, /claude\/overnight-build/);
  assert.match(t, /npm ci --workspace packages\/core --workspace packages\/planner/);
  assert.match(t, /cache: npm/);
  assert.match(t, /github.event.repository.default_branch/);
  assert.match(t, /\/api\/milestones/);
  assert.match(t, /\/api\/milestone-check/);
  assert.match(t, /timeout: 600000/);
  const wf = fs.readFileSync(path.join(root, ".github/workflows/plan-check.yml"), "utf8");
  assert.match(wf, /--check/);
  assert.match(wf, /ONPLAN_TOOL_REF/);
  assert.doesNotMatch(wf, /ref: main/);
  assert.doesNotMatch(wf, /claude\/overnight-build/);
});

const commonJs: Record<string, string> = {
  "an inline module.exports object": "module.exports = { countWords };\nfunction countWords(t) { return 0; }\n",
  "an object assigned by name, as a classic script does": [
    "(function () {",
    "  function countWords(t) { return 0; }",
    "  // the public surface",
    "  const Words = {",
    "    countWords,",
    "  };",
    "  if (typeof module !== 'undefined') module.exports = Words;",
    "  else globalThis.Words = Words;",
    "})();",
  ].join("\n"),
  "a property on module.exports": "module.exports.countWords = (t) => 0;\n",
  "a property on exports": "exports.countWords = function (t) { return 0; };\n",
  "a method in the exported object": "module.exports = { other: { a: '}', b: 1 }, countWords(t) { return 0; } };\n",
};

for (const [name, source] of Object.entries(commonJs)) {
  test(`CommonJS: ${name} counts as an export`, () => {
    const dir = repo();
    fs.writeFileSync(path.join(dir, "src/count.ts"), source);
    const r = checkRepo(dir);
    assert.deepEqual(r.findings, [], JSON.stringify(r.findings, null, 2));
  });
}

test("CommonJS: a name that is only nested, commented out or private is still caught", () => {
  for (const source of [
    "module.exports = { other: { countWords: 1 } };\n",
    "// module.exports = { countWords };\n",
    "const Words = { countWords: 1 };\nmodule.exports = { wordCount };\n",
  ]) {
    const dir = repo();
    fs.writeFileSync(path.join(dir, "src/count.ts"), source);
    assert.deepEqual(checkRepo(dir).findings.map((f) => f.check), ["export"], source);
  }
});
