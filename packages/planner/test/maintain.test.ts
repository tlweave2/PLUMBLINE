import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { checkRepo, parseProgress } from "../src/maintain.js";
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
