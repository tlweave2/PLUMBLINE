import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { TEMPLATES } from "@onplan/core";
import { hasAppCriteria, planCheckGate, withChecker, withPlaywrightMcp, PLAYWRIGHT_MCP } from "../src/planrun.js";

// DEC-110: a milestone with "Done in the app" criteria is done only when the onplan-checker agent's report passes.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const script = path.join(root, "templates", "agent-files", "files", "onplan-stop.mjs");

function git(cwd: string, args: string[]) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

const BUILD = `# Demo

## Goal
A tiny game.

## Design

- **S1** One screen.

## Milestones

- [ ] **M1** Title screen — owner: agent — delivers: S1 — check: \`node -e "process.exit(0)"\` — done when: it shows
- [ ] **M2** Play — owner: agent — delivers: S1 — check: \`node -e "process.exit(0)"\` — done when: it plays

## Decisions

- **D1** (2027-01-02) Plain Node.

## Out of scope

- Login
`;

const STEPS = (app1 = "1. The title reads `Castle Attack`. 2. Pressing `Play` opens the map.", person1 = "No.") => `# Build steps

## Step 1: Title screen
- **Goal:** A title screen.
- **Done in the app:** ${app1}
- **Check:** \`node -e "process.exit(0)"\`
- **Needs a person:** ${person1}

## Step 2: Play
- **Goal:** Play one level.
- **Done in the app:** 1. Pressing \`Attack\` moves the army.
- **Check:** \`node -e "process.exit(0)"\`
- **Needs a person:** No.
`;

function repo(opts: { steps?: string; spec?: string } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-checker-"));
  git(dir, ["init", "-q", "-b", "main"]);
  git(dir, ["config", "user.email", "t@example.com"]);
  git(dir, ["config", "user.name", "t"]);
  fs.writeFileSync(path.join(dir, "BUILD.md"), BUILD);
  fs.writeFileSync(path.join(dir, "BUILD_STEPS.md"), opts.steps ?? STEPS());
  if (opts.spec) fs.writeFileSync(path.join(dir, "SPEC.md"), opts.spec);
  fs.writeFileSync(path.join(dir, ".gitignore"), ".onplan/\n");
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "plan"]);
  git(dir, ["checkout", "-q", "-b", "m1"]);
  fs.mkdirSync(path.join(dir, ".onplan"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".onplan", "current-milestone"), "M1");
  build(dir, "title");
  return dir;
}

function build(dir: string, what: string) {
  fs.writeFileSync(path.join(dir, "game.js"), `// ${what}\n`);
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", what]);
  return git(dir, ["rev-parse", "HEAD"]);
}

function report(dir: string, over: Record<string, unknown> = {}) {
  fs.mkdirSync(path.join(dir, ".onplan", "checks"), { recursive: true });
  const r = {
    milestone: "M1",
    commit: git(dir, ["rev-parse", "HEAD"]),
    criteria: [
      { n: 1, text: "The title reads Castle Attack.", pass: true, saw: "It did." },
      { n: 2, text: "Pressing Play opens the map.", pass: true, saw: "It did." },
    ],
    scores: { function: 9, craft: 7, design: 7, depth: 6 },
    why: { function: "All works.", craft: "Clean.", design: "Fits.", depth: "Enough for now." },
    bugs: ["The Play button has no pressed state."],
    ...over,
  };
  fs.writeFileSync(path.join(dir, ".onplan", "checks", "M1.json"), JSON.stringify(r));
}

function hook(dir: string, env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [script], {
    cwd: dir,
    input: JSON.stringify({ session_id: "s1", stop_hook_active: false, cwd: dir }),
    encoding: "utf8",
    env: { ...process.env, ONPLAN_URL: "", ONPLAN_TOKEN: "", ONPLAN_STOP_HOOK: "", ONPLAN_CHECKER: "", ONPLAN_RUN_ALL: "", ...env },
  });
  return { ...r, out: r.stdout.trim() ? JSON.parse(r.stdout) : undefined };
}

test("tests passing isn't enough: with no checker report the hook sends the agent to the checker", () => {
  const dir = repo();
  const r = hook(dir);
  assert.equal(r.out?.decision, "block");
  assert.match(r.out.reason, /nobody has checked it in the running app/);
  assert.match(r.out.reason, /onplan-checker/);
  assert.match(r.out.reason, /Check M1/);
});

test("a passing report for the current commit lets the agent stop", () => {
  const dir = repo();
  report(dir);
  const r = hook(dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("the hook judges the report itself: a failed criterion or a low grade blocks, with the bugs", () => {
  const dir = repo();
  report(dir, { criteria: [{ n: 1, text: "Pressing Play opens the map.", pass: false, saw: "Nothing happened." }], passed: true });
  const r = hook(dir);
  assert.equal(r.out?.decision, "block");
  assert.match(r.out.reason, /The checker failed M1/);
  assert.match(r.out.reason, /criterion 1 failed: Pressing Play opens the map\. \(saw: Nothing happened\.\)/);
  assert.match(r.out.reason, /The Play button has no pressed state/);

  const low = repo();
  report(low, { scores: { function: 7, craft: 7, design: 5, depth: 6 } });
  const l = hook(low);
  assert.match(l.out.reason, /function scored 7, under 8: All works\./);
  assert.match(l.out.reason, /design scored 5, under 6/);
});

test("a report older than the code doesn't count, but PROGRESS.md and .onplan changes since are fine", () => {
  const dir = repo();
  report(dir);
  fs.writeFileSync(path.join(dir, "PROGRESS.md"), "| Step | Status |\n|---|---|\n| 1 | done |\n");
  assert.equal(hook(dir).stdout, "");
  build(dir, "title, changed");
  const r = hook(dir);
  assert.equal(r.out?.decision, "block");
  assert.match(r.out.reason, /older than the code: game\.js changed since/);
});

test("after 3 failed fix rounds the hook lets the agent stop so a person can look", () => {
  const dir = repo();
  const fail = { criteria: [{ n: 1, text: "Pressing Play opens the map.", pass: false, saw: "Nothing." }] };
  for (let i = 1; i <= 3; i++) {
    report(dir, fail);
    assert.equal(hook(dir).out?.decision, "block", `round ${i}`);
    // Stopping again on the same failed report doesn't use up a round.
    assert.equal(hook(dir).out?.decision, "block");
    build(dir, `fix ${i}`);
  }
  report(dir, fail);
  const r = hook(dir);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /the checker has failed M1 4 times; stopping so a person can look/);
});

test("SPEC.md's grades set the pass marks", () => {
  const spec = "# Spec\n\n## How the checker grades\n\n- **Function (pass 8):** works.\n- **Challenge (pass 7):** needs a plan.\n- **Design quality:** not graded yet.\n";
  const dir = repo({ spec });
  report(dir, { scores: { function: 9, challenge: 6 }, why: { challenge: "Any army wins." } });
  const r = hook(dir);
  assert.match(r.out.reason, /challenge scored 6, under 7: Any army wins\./);
  assert.doesNotMatch(r.out.reason, /craft|design/);
  const ok = repo({ spec });
  report(ok, { scores: { Function: 9, Challenge: 8 } });
  assert.equal(hook(ok).stdout, "");
});

test("a step that changes nothing on screen, or ONPLAN_CHECKER=off, skips the checker", () => {
  assert.equal(hook(repo({ steps: STEPS("None: nothing new to see in the app.") })).stdout, "");
  assert.equal(hook(repo(), { ONPLAN_CHECKER: "off" }).stdout, "");
});

test("one-shot mode keeps the agent going to the next milestone, and stops where a person is needed", async () => {
  const dir = repo();
  report(dir);
  fs.writeFileSync(path.join(dir, ".onplan", "run-all"), "");
  let r = hook(dir);
  assert.match(r.out?.reason, /M1 passes\. Set its step's Status to done in PROGRESS\.md/);
  fs.writeFileSync(path.join(dir, "PROGRESS.md"), "| Step | Status |\n|---|---|\n| 1 | done |\n| 2 | not started |\n");
  r = hook(dir);
  assert.match(r.out?.reason, /M1 is done\. Keep going with the whole plan: write M2 to \.onplan\/current-milestone, build Step 2/);

  const wait = repo({ steps: STEPS(undefined, "Yes: Tim approves the mockups.") });
  report(wait);
  r = hook(wait, { ONPLAN_RUN_ALL: "1" });
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /M1 needs a person \(Yes: Tim approves the mockups\.\); stopping the run here/);

  const mod = await import(pathToFileURL(script).href);
  assert.equal(mod.appCriteria(STEPS(), "M2"), "1. Pressing `Attack` moves the army.");
  assert.equal(mod.needsPerson(STEPS(), "M2"), "");
  assert.equal(mod.judgeReport({ criteria: [], scores: {} }).passed, false);
});

test("lock gives app plans the checker agent, its browser and the AGENTS.md steps", () => {
  assert.equal(hasAppCriteria(STEPS()), true);
  assert.equal(hasAppCriteria(STEPS("None: nothing new to see in the app.").replace("1. Pressing `Attack` moves the army.", "None.")), false);
  const merged = JSON.parse(withPlaywrightMcp(JSON.stringify({ mcpServers: { onplan: { type: "http", url: "https://onplan.dev/mcp" } } })));
  assert.deepEqual(Object.keys(merged.mcpServers), ["onplan", "playwright"]);
  assert.deepEqual(merged.mcpServers.playwright, PLAYWRIGHT_MCP);
  assert.deepEqual(JSON.parse(withPlaywrightMcp("not json")).mcpServers, { playwright: PLAYWRIGHT_MCP });
  const agents = withChecker("# Instructions for agents\n");
  assert.match(agents, /## Check it in the app/);
  assert.match(agents, /## Build the whole plan/);
  assert.equal(withChecker(agents), agents);
  const checker = TEMPLATES["onplan-checker.md.tmpl"];
  assert.match(checker, /^---\nname: onplan-checker\n/);
  assert.match(checker, /never changes the code/);
  assert.doesNotMatch(checker.split("---")[1], /\bEdit\b/);
});

test("a game or app plan locks only when the plan check of its final version passed", () => {
  assert.equal(planCheckGate(undefined), "");
  assert.equal(planCheckGate(JSON.stringify({ result: "done" })), "", "a CLI plan has no plan check");
  assert.equal(planCheckGate(JSON.stringify({ planCheck: { passed: true, gaps: [] } })), "");
  assert.equal(planCheckGate(JSON.stringify({ planCheck: { passed: false, gaps: ["Plan check: Sound: Missing: no music."] } })), "The plan check found 1 gap, so the plan can't lock yet. Change or answer these, then plan again:\n- Plan check: Sound: Missing: no music.");
});
