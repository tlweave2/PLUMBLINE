import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { runGitChecks } from "../src/gitchecks.js";

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

function repo(): string {
  const d = mkdtempSync(path.join(tmpdir(), "plm-git-"));
  git(d, "init", "-q");
  git(d, "config", "user.email", "t@example.com");
  git(d, "config", "user.name", "T");
  git(d, "config", "core.autocrlf", "false");
  writeFileSync(path.join(d, "AGENTS.md"), "# Agents\n\n## Commands\n- `npm test`\n");
  writeFileSync(path.join(d, "CLAUDE.md"), "@AGENTS.md\n");
  writeFileSync(path.join(d, "SPEC.md"), "# Spec\n");
  writeFileSync(path.join(d, "BUILD_STEPS.md"), "# Steps\n\n## Step 1: A\n- **Files:** `src/a.ts`\n- **Check:** `npm test`\n");
  writeFileSync(path.join(d, "PROGRESS.md"), "# Progress\n");
  git(d, "add", ".");
  git(d, "commit", "-q", "-m", "init");
  return d;
}

test("G1: an agent file on disk that is not tracked is a block finding", async () => {
  const d = repo();
  writeFileSync(path.join(d, "DECISIONS.md"), "# Decisions\n");
  const f = await runGitChecks(undefined, d);
  assert.ok(f.some((x) => x.code === "G1" && x.level === "block" && x.path === "DECISIONS.md"));
});

test("G2: an agent file matched by .gitignore is a block finding", async () => {
  const d = repo();
  writeFileSync(path.join(d, ".gitignore"), "SPEC.md\n");
  const f = await runGitChecks(undefined, d);
  assert.ok(f.some((x) => x.code === "G2" && x.level === "block" && x.path === "SPEC.md"));
});

test("G3 and G4: uncommitted edits and a different origin/main copy are warn findings", async () => {
  const d = repo();
  git(d, "update-ref", "refs/remotes/origin/main", "HEAD");
  writeFileSync(path.join(d, "AGENTS.md"), "# Agents changed\n\n## Commands\n- `npm test`\n");
  const f = await runGitChecks(undefined, d);
  assert.ok(f.some((x) => x.code === "G3" && x.level === "warn" && x.path === "AGENTS.md"));
  assert.ok(f.some((x) => x.code === "G4" && x.level === "warn" && x.path === "AGENTS.md"));
});

test("P3: a done row naming a commit that does not exist is a block finding", async () => {
  const d = repo();
  writeFileSync(path.join(d, "PROGRESS.md"), "# Progress\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | done | `deadbee` | `npm test` | 2026-12-21 |\n");
  const f = await runGitChecks(undefined, d);
  assert.ok(f.some((x) => x.code === "P3" && x.level === "block"));
});

test("P4: a done row whose commit did not touch the step's files is a warn finding", async () => {
  const d = repo();
  const sha = git(d, "rev-parse", "--short", "HEAD");
  writeFileSync(path.join(d, "PROGRESS.md"), `# Progress\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | done | \`${sha}\` | \`npm test\` | 2026-12-21 |\n`);
  git(d, "add", "PROGRESS.md");
  git(d, "commit", "-q", "-m", "progress");
  const sha2 = git(d, "rev-parse", "--short", "HEAD");
  writeFileSync(path.join(d, "PROGRESS.md"), `# Progress\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | done | \`${sha2}\` | \`npm test\` | 2026-12-21 |\n`);
  const f = await runGitChecks(undefined, d);
  assert.ok(f.some((x) => x.code === "P4" && x.level === "warn"));
});

test("a clean temp repo has no git findings", async () => {
  const d = repo();
  mkdirSync(path.join(d, "src"), { recursive: true });
  writeFileSync(path.join(d, "src", "a.ts"), "export const a = 1;\n");
  git(d, "add", ".");
  git(d, "commit", "-q", "-m", "src");
  const f = await runGitChecks(undefined, d);
  assert.deepEqual(f.filter((x) => x.level === "block"), []);
});
