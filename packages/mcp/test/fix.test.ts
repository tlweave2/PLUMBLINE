import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.js");
const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const run = (cwd: string, ...a: string[]) => spawnSync("node", [cli, ...a], { cwd, encoding: "utf8" });

function repo(): string {
  const d = mkdtempSync(path.join(tmpdir(), "plm-fix-"));
  git(d, "init", "-q");
  git(d, "config", "user.email", "t@example.com");
  git(d, "config", "user.name", "T");
  git(d, "config", "core.autocrlf", "false");
  writeFileSync(path.join(d, "AGENTS.md"), "# Agents\n\n## Commands\n- `npm test`\n");
  git(d, "add", ".");
  git(d, "commit", "-q", "-m", "init");
  return d;
}

test("fix refuses a dirty working tree and changes nothing", () => {
  const d = repo();
  writeFileSync(path.join(d, "AGENTS.md"), "# changed\n");
  const r = run(d, "fix");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /uncommitted/);
  assert.equal(git(d, "rev-parse", "--abbrev-ref", "HEAD"), git(d, "rev-parse", "--abbrev-ref", "HEAD"));
});

test("fix commits fixes on a plumbline/ branch, leaves the original head alone and never pushes", () => {
  const d = repo();
  const original = git(d, "rev-parse", "--abbrev-ref", "HEAD");
  const head = git(d, "rev-parse", "HEAD");
  const r = run(d, "fix");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /git push -u origin plumbline\/fix-agent-files-/);
  assert.match(r.stdout, new RegExp(`git switch ${original}`));
  const branch = git(d, "rev-parse", "--abbrev-ref", "HEAD");
  assert.match(branch, /^plumbline\/fix-agent-files-/);
  assert.equal(git(d, "rev-parse", original), head);
  assert.ok(existsSync(path.join(d, "SPEC.md")));
  assert.ok(existsSync(path.join(d, "CLAUDE.md")));
  assert.match(readFileSync(path.join(d, "CLAUDE.md"), "utf8"), /^@AGENTS\.md/);
  assert.match(git(d, "log", "-1", "--pretty=%s"), /^Fix agent files \(plumbline-mcp fix\)$/);
  assert.equal(git(d, "status", "--porcelain"), "");
});
