import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runRace, renderScoreboard, parseAgentOutput, quotePrompt, splitCommand, buildAgentArgv } from "../src/race.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(here, "../../test/fixtures");
const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

function repo(): string {
  const d = mkdtempSync(path.join(tmpdir(), "plm-race-"));
  git(d, "init", "-q");
  git(d, "config", "user.email", "t@example.com");
  git(d, "config", "user.name", "T");
  git(d, "config", "core.autocrlf", "false");
  writeFileSync(path.join(d, "AGENTS.md"), "# Agents\n");
  writeFileSync(path.join(d, "BUILD_STEPS.md"), "# Steps\n\n## Step 1: Build\n- **Goal:** build it.\n- **Check:** `node check.mjs`\n- **Tests:** `test.mjs`\n\n## Step 2: Next\n- **Check:** `node check.mjs`\n");
  writeFileSync(path.join(d, "check.mjs"), "import fs from 'node:fs'; process.exit(fs.existsSync('pass.txt') ? 0 : 1);\n");
  const cmd = (name: string) => `node ${JSON.stringify(path.join(fixtures, name))} {prompt}`;
  writeFileSync(path.join(d, "plumbline.race.json"), JSON.stringify({ pass: cmd("fake-agent-pass.mjs"), fail: cmd("fake-agent-fail.mjs"), hang: cmd("fake-agent-hang.mjs") }));
  git(d, "add", ".");
  git(d, "commit", "-q", "-m", "init");
  return d;
}

test("runRace gets pass, fail and timeout, keeps worktrees and leaves the original head alone", async () => {
  const d = repo();
  const branch = git(d, "rev-parse", "--abbrev-ref", "HEAD");
  const head = git(d, "rev-parse", "HEAD");
  const results = await runRace({ step: 1, agents: ["pass", "fail", "hang"], timeoutMinutes: 0.02, upload: false, repoDir: d });
  const by = Object.fromEntries(results.map((r) => [r.agent, r]));
  assert.equal(by.pass.passed, true);
  assert.equal(by.pass.costUsd, 0.0123);
  assert.equal(by.pass.inputTokens, 100);
  assert.equal(by.pass.outputTokens, 20);
  assert.ok(by.pass.files.includes("pass.txt"));
  assert.ok(by.pass.added >= 1);
  assert.match(by.pass.branch, /^race\/step-1-pass-\d{8}-\d{6}$/);
  assert.equal(by.fail.passed, false);
  assert.notEqual(by.fail.exitCode, 0);
  assert.equal(by.hang.timedOut, true);
  assert.equal(by.hang.passed, false);
  assert.equal(git(d, "rev-parse", "--abbrev-ref", "HEAD"), branch);
  assert.equal(git(d, "rev-parse", "HEAD"), head);
  const worktrees = git(d, "worktree", "list").split(/\r?\n/).filter(Boolean);
  assert.equal(worktrees.length, 4);
  for (const r of results) assert.ok(existsSync(path.join(d, ".plumbline", "race", r.branch)), r.branch);
  const saved = JSON.parse(readFileSync(path.join(d, "race-results.json"), "utf8"));
  assert.equal(saved.length, 3);
  const table = renderScoreboard(results);
  assert.match(table, /\| Agent \| Check \| Time \| Cost \| Files \| Lines \|/);
  assert.match(table, /\| pass \| pass \|/);
  assert.match(table, /\| hang \| timeout \|/);
});

test("parseAgentOutput reads recorded Claude and Codex samples", () => {
  const claude = parseAgentOutput(readFileSync(path.join(fixtures, "claude-output.json"), "utf8"));
  assert.deepEqual(claude, { costUsd: 0.0456, inputTokens: 1200, outputTokens: 300 });
  const codex = parseAgentOutput(readFileSync(path.join(fixtures, "codex-output.jsonl"), "utf8"));
  assert.deepEqual(codex, { costUsd: null, inputTokens: 700, outputTokens: 120 });
});

test("quotePrompt keeps shell metacharacters inside quotes", () => {
  assert.equal(quotePrompt("a'b `x` $(y)", "linux"), "'a'\\''b `x` $(y)'");
  assert.equal(quotePrompt('a"b %PATH% c\nd', "win32"), '"a\\"b "^%"PATH"^%" c\\nd"');
});

test("the prompt is one argv argument, never shell syntax", () => {
  assert.deepEqual(splitCommand(`claude -p {prompt} --allowedTools "Bash(npm *)" "Bash(node *)"`), ["claude", "-p", "{prompt}", "--allowedTools", "Bash(npm *)", "Bash(node *)"]);
  const prompt = 'step `touch x` $(touch y) "quoted" \'single\'';
  const argv = buildAgentArgv(`node "fake agent.mjs" --prompt={prompt}`, prompt);
  assert.deepEqual(argv, ["node", "fake agent.mjs", `--prompt=${prompt}`]);
});

test("plan text is passed to the agent as data, never run as shell syntax", async () => {
  const d = repo();
  const malicious = "build it. `touch hacked.txt` $(touch hacked2.txt) & echo hacked3 > hacked3.txt & \"quoted\" 'single' %PATH%";
  const md = readFileSync(path.join(d, "BUILD_STEPS.md"), "utf8").replace("build it.", malicious);
  writeFileSync(path.join(d, "BUILD_STEPS.md"), md);
  writeFileSync(path.join(d, "plumbline.race.json"), JSON.stringify({ pass: `node ${JSON.stringify(path.join(fixtures, "fake-agent-echo.mjs"))} {prompt}` }));
  git(d, "add", ".");
  git(d, "commit", "-q", "-m", "malicious step");
  const results = await runRace({ step: 1, agents: ["pass"], timeoutMinutes: 0.05, upload: false, repoDir: d });
  assert.equal(results[0].passed, true);
  const wt = path.join(d, ".plumbline", "race", results[0].branch);
  for (const name of ["hacked.txt", "hacked2.txt", "hacked3.txt"]) {
    assert.equal(existsSync(path.join(wt, name)), false, name);
    assert.equal(existsSync(path.join(d, name)), false, name);
  }
  const got = readFileSync(path.join(wt, "prompt.txt"), "utf8");
  assert.ok(got.includes("`touch hacked.txt`"));
  assert.ok(got.includes("$(touch hacked2.txt)"));
  assert.ok(got.includes("%PATH%"));
});

test("with BUILD.md, --step M3 needs --check", async () => {
  const d = mkdtempSync(path.join(tmpdir(), "plm-race-md-"));
  git(d, "init", "-q");
  git(d, "config", "user.email", "t@example.com");
  git(d, "config", "user.name", "T");
  writeFileSync(path.join(d, "BUILD.md"), "# Demo\n\n## Milestones\n\n- [ ] **M3** Ship it — owner: x\n");
  git(d, "add", ".");
  git(d, "commit", "-q", "-m", "init");
  await assert.rejects(() => runRace({ step: "M3", agents: ["pass"], timeoutMinutes: 0.02, upload: false, repoDir: d }), /--check is required/);
});
