import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parsePlan } from "@onplan/core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const script = path.join(root, "templates", "agent-files", "files", "onplan-stop.mjs");

function git(cwd: string, args: string[]) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

function repo(buildMd: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-hook-"));
  git(dir, ["init", "-q"]);
  git(dir, ["config", "user.email", "t@example.com"]);
  git(dir, ["config", "user.name", "t"]);
  if (buildMd) fs.writeFileSync(path.join(dir, "BUILD.md"), buildMd);
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "init", "--allow-empty"]);
  return dir;
}

function dirty(dir: string) {
  fs.writeFileSync(path.join(dir, "change.txt"), "x");
}

function runHook(dir: string, input: Record<string, unknown> = {}, env: Record<string, string> = {}, args: string[] = []) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: dir,
    input: JSON.stringify({ session_id: "s1", stop_hook_active: false, cwd: dir, ...input }),
    encoding: "utf8",
    env: { ...process.env, ONPLAN_URL: "", ONPLAN_TOKEN: "", ONPLAN_STOP_HOOK: "", ...env },
  });
}

const PLAN = (check: string, extra = "") => `# Demo

## Goal
A tiny app.

## Design

- **S1** Shows the count on one line.

## Milestones

- [ ] **M1** Count words — owner: agent — delivers: S1 — check: \`${check}\` — done when: it prints
${extra}
## Decisions

- **D1** (2026-12-22) Plain Node.

## Out of scope

- Login
`;

test("the stop hook parser agrees with packages/core on the same BUILD.md", async () => {
  const md = PLAN("npm test", "- [ ] **M2** Save — owner: agent — delivers: S1 — check: `node test.js` — done when: saved\n");
  const mod = await import(pathToFileURL(script).href);
  const mine = mod.parseMilestones(md);
  const core = parsePlan(md).milestones;
  assert.deepEqual(mine.map((m: any) => ({ id: m.id, title: m.title, done: m.done, check: m.check })), core.map((m) => ({ id: m.id, title: m.title, done: m.done, check: m.check })));
  assert.equal(mod.checkCommand(mine[0].check), "npm test");
});

test("off switches, a clean repo, no BUILD.md and no runnable check all let the agent stop", () => {
  const clean = repo(PLAN("npm test"));
  assert.equal(runHook(clean).status, 0);
  assert.equal(runHook(clean).stdout, "");
  dirty(clean);
  assert.equal(runHook(clean, {}, { ONPLAN_STOP_HOOK: "off" }).status, 0);
  assert.equal(runHook(clean, {}, { ONPLAN_STOP_HOOK: "off" }).stdout, "");
  fs.mkdirSync(path.join(clean, ".onplan"), { recursive: true });
  fs.writeFileSync(path.join(clean, ".onplan", "stop-hook-off"), "");
  assert.equal(runHook(clean).stdout, "");
  const empty = repo("");
  dirty(empty);
  const noPlan = runHook(empty);
  assert.equal(noPlan.status, 0);
  assert.match(noPlan.stderr, /no BUILD\.md/);
  const noCheck = repo(PLAN("see the docs").replace("check: `see the docs`", "check: see the docs"));
  dirty(noCheck);
  const r = runHook(noCheck);
  assert.equal(r.status, 0);
  assert.match(r.stderr, /no open milestone with a runnable check/);
});

test("a failing check blocks with the output tail, stops after 3 tries, and the count resets on pass", () => {
  const dir = repo(PLAN('node -e "console.log(\'BOOM\'); process.exit(1)"'));
  dirty(dir);
  const r1 = runHook(dir);
  assert.equal(r1.status, 0);
  const out1 = JSON.parse(r1.stdout);
  assert.equal(out1.decision, "block");
  assert.match(out1.reason, /The check for M1 \(Count words\) failed/);
  assert.match(out1.reason, /BOOM/);
  assert.match(out1.reason, /then call report_check with the result/);
  runHook(dir);
  runHook(dir);
  const capped = runHook(dir, { stop_hook_active: true });
  assert.equal(capped.stdout, "");
  assert.match(capped.stderr, /still fails after 3 tries; stopping so a person can look/);

  fs.writeFileSync(path.join(dir, "BUILD.md"), PLAN('node -e "process.exit(0)"'));
  const pass = runHook(dir, { stop_hook_active: true });
  assert.equal(pass.status, 0);
  assert.equal(pass.stdout, "");
  const state = JSON.parse(fs.readFileSync(path.join(dir, ".onplan", "stop-hook-state.json"), "utf8"));
  assert.equal(state.count, 0);

  fs.writeFileSync(path.join(dir, "BUILD.md"), PLAN('node -e "process.exit(1)"'));
  const again = runHook(dir, { stop_hook_active: true });
  assert.equal(JSON.parse(again.stdout).decision, "block", "the reset count blocks again");
});

test("milestone comes from .onplan/current-milestone, then the branch, then the first open runnable check", async () => {
  const mod = await import(pathToFileURL(script).href);
  const ms = mod.parseMilestones(PLAN("npm test", "- [ ] **M2** Save — owner: agent — delivers: S1 — check: `node test.js` — done when: saved\n"));
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "M2", branch: "feature-M1" }).id, "M2");
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "", branch: "feature-M2" }).id, "M2");
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "", branch: "feature" }).id, "M1");
  assert.equal(mod.pickMilestone([{ id: "M1", title: "x", done: true, check: "`npm test`" }], { currentMilestone: "", branch: "" }), undefined);
});

test("a check with spaces and quotes works, a timeout fails with a note, and results are posted to onplan", async () => {
  const ok = repo(PLAN(`node -e "console.log('spaced ok')"`));
  dirty(ok);
  assert.equal(runHook(ok).status, 0);
  assert.equal(runHook(ok).stdout, "");

  const slow = repo(PLAN('node -e "setTimeout(()=>{}, 3000)"'));
  dirty(slow);
  const timed = runHook(slow, {}, { ONPLAN_STOP_TIMEOUT_MS: "100" });
  assert.match(JSON.parse(timed.stdout).reason, /timed out after 100 ms/);

  const seen: any[] = [];
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body || "{}") });
    res.writeHead(req.url === "/api/check-report" ? 500 : 404);
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as any).port;
  try {
    const fail = repo(PLAN('node -e "console.error(\'NOPE\'); process.exit(1)"'));
    dirty(fail);
    const r = await new Promise<{ status: number | null; stdout: string }>((resolve) => {
      const child = spawn(process.execPath, [script], {
        cwd: fail,
        env: { ...process.env, ONPLAN_URL: `http://127.0.0.1:${port}`, ONPLAN_TOKEN: "plm_x", ONPLAN_STOP_HOOK: "" },
      });
      let stdout = "";
      child.stdout.on("data", (c) => (stdout += c));
      child.on("exit", (status) => resolve({ status, stdout }));
      child.stdin.end(JSON.stringify({ session_id: "s1", stop_hook_active: false, cwd: fail }));
    });
    assert.equal(r.status, 0, "a failed report POST is ignored");
    assert.equal(JSON.parse(r.stdout).decision, "block");
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, "/api/check-report");
    assert.equal(seen[0].auth, "Bearer plm_x");
    assert.equal(seen[0].body.milestone, "M1");
    assert.equal(seen[0].body.passed, false);
    assert.match(seen[0].body.outputTail, /NOPE/);
  } finally {
    server.close();
  }
});

test("--cursor prints Cursor's followup_message and uses its own loop count cap of 3", () => {
  const dir = repo(PLAN('node -e "process.exit(1)"'));
  dirty(dir);
  const r = runHook(dir, { loop_count: 1 }, {}, ["--cursor"]);
  const out = JSON.parse(r.stdout);
  assert.ok(out.followup_message);
  assert.equal(out.decision, undefined);
  const capped = runHook(dir, { loop_count: 3 }, {}, ["--cursor"]);
  assert.equal(capped.stdout, "");
  assert.match(capped.stderr, /still fails after 3 tries/);
});

const TWO = PLAN('node -e "process.exit(0)"', "- [ ] **M2** Save — owner: agent — delivers: S1 — check: `node -e \"process.exit(require('fs').existsSync('saved.txt') ? 0 : 1)\"` — done when: saved\n");
const PROGRESS = (one: string, two: string) => `# Progress\n\n| Step | Title | Status | Commit | Check run |\n|---|---|---|---|---|\n| 1 | Count words | ${one} | | |\n| 2 | Save | ${two} | | |\n`;

test("PROGRESS.md steps are read the same way as the CI milestone checks", async () => {
  const mod = await import(pathToFileURL(script).href);
  assert.deepEqual([...mod.progressDone(PROGRESS("done", "not started"))], ["M1"]);
  assert.deepEqual([...mod.progressDone(PROGRESS("Completed", "passed"))], ["M1", "M2"]);
  assert.deepEqual([...mod.progressDone("no table here")], []);
});

test("a milestone already merged is skipped, even when .onplan/current-milestone still names it", async () => {
  const mod = await import(pathToFileURL(script).href);
  const ms = mod.parseMilestones(TWO);
  const merged = new Set(["M1"]);
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "M1", branch: "work", merged }).id, "M2");
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "", branch: "feature-m1", merged }).id, "M2");
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "", branch: "work", merged }).id, "M2");
  assert.equal(mod.pickMilestone(ms, { currentMilestone: "M2", branch: "", merged: new Set(["M1", "M2"]) }), undefined);

  // End to end: M1 is done on main, the agent starts M2 on a branch and forgets to update current-milestone.
  const dir = repo(TWO);
  fs.writeFileSync(path.join(dir, "PROGRESS.md"), PROGRESS("done", "not started"));
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "M1 done"]);
  git(dir, ["branch", "-M", "main"]);
  git(dir, ["checkout", "-q", "-b", "work"]);
  fs.mkdirSync(path.join(dir, ".onplan"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".onplan", "current-milestone"), "M1");
  dirty(dir);
  const r = runHook(dir);
  assert.equal(JSON.parse(r.stdout).decision, "block", "M2's check runs, not M1's");
  assert.match(JSON.parse(r.stdout).reason, /The check for M2 \(Save\) failed/);
  assert.match(r.stderr, /current-milestone says M1, which is already done; checking M2 instead/);
  fs.writeFileSync(path.join(dir, "saved.txt"), "x");
  assert.equal(runHook(dir).stdout, "", "M2's check passes, so the agent can stop");
});

test("work on a new milestone that breaks a merged milestone's check is blocked", () => {
  const plan = PLAN('node -e "process.exit(require(\'fs\').existsSync(\'broken.txt\') ? 1 : 0)"', "- [ ] **M2** Save — owner: agent — delivers: S1 — check: `node -e \"process.exit(0)\"` — done when: saved\n");
  const dir = repo(plan);
  fs.writeFileSync(path.join(dir, "PROGRESS.md"), PROGRESS("done", "not started"));
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "M1 done"]);
  git(dir, ["branch", "-M", "main"]);
  git(dir, ["checkout", "-q", "-b", "m2-save"]);
  fs.writeFileSync(path.join(dir, "broken.txt"), "x");
  const r = runHook(dir);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, "block");
  assert.match(out.reason, /M2's check passes, but M1 \(Count words\), which is already done, now fails/);
  assert.equal(runHook(dir, {}, { ONPLAN_STOP_EARLIER: "off" }).stdout, "", "the earlier checks can be turned off");
  fs.rmSync(path.join(dir, "broken.txt"));
  dirty(dir);
  assert.equal(runHook(dir).stdout, "");
});

test("on the default branch, a step marked done but not pushed is still the one checked", () => {
  const dir = repo(TWO);
  git(dir, ["branch", "-M", "main"]);
  fs.writeFileSync(path.join(dir, "PROGRESS.md"), PROGRESS("done", "done"));
  fs.mkdirSync(path.join(dir, ".onplan"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".onplan", "current-milestone"), "M2");
  const r = runHook(dir);
  assert.match(JSON.parse(r.stdout).reason, /The check for M2 \(Save\) failed/);
});
