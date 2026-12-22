import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAgentFiles } from "@plumbline/core";

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.js");
const run = (cwd: string, ...a: string[]) => spawnSync("node", [cli, ...a], { cwd, encoding: "utf8" });

function repo(): string {
  const d = mkdtempSync(path.join(tmpdir(), "plm-doc-"));
  execFileSync("git", ["init", "-q"], { cwd: d });
  execFileSync("git", ["config", "user.email", "t@example.com"], { cwd: d });
  execFileSync("git", ["config", "user.name", "T"], { cwd: d });
  writeFileSync(path.join(d, "BUILD.md"), "# Demo\n\n## Milestones\n\n- [ ] **M1** Demo — owner: me\n");
  const agentsText = "# Agents\n\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\n\n## Commands\n- `npm test`\n- One test: `node --test src/a.test.ts`\n- Build: `npm run build`\n- Lint: `npm run lint`\n\n## Done means\n- tests pass\n\n## Never\n- no secrets\n\n## Plumbline (shared build plan)\nCall get_plan.\n";
  writeFileSync(path.join(d, "AGENTS.md"), agentsText);
  writeFileSync(path.join(d, "CLAUDE.md"), "@AGENTS.md\n");
  for (const [rel, text] of Object.entries(renderAgentFiles("AGENTS.md", agentsText))) {
    if (rel === "CLAUDE.md") continue;
    mkdirSync(path.dirname(path.join(d, rel)), { recursive: true });
    writeFileSync(path.join(d, rel), text);
  }
  writeFileSync(path.join(d, "SPEC.md"), "# Spec\n\nLast reviewed: 2026-12-21\n\n## Purpose\n\n" + "A useful product that helps people every day and is explained in enough words. ".repeat(2) + "\n\n## Requirements\n\n- **R1** Works — check: `src/a.test.ts`.\n\n## Out of scope\n\n- None\n\n## Decisions\n\n- **D1** (2026-12-21) Plain — because simple.\n\n## Tech stack\n\n- Node. Hosting and deploy target: Coolify.\n");
  writeFileSync(path.join(d, "BUILD_STEPS.md"), "# Steps\n\n## Step 1: A\n- **Goal:** a\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** `src/a.ts`\n- **Interfaces:** `a(): void`\n- **Do:** do it\n- **Check:** `npm test`\n- **Tests:** `src/a.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n");
  writeFileSync(path.join(d, "PROGRESS.md"), "# Progress\n\nLast updated: 2026-12-21\n\n## Steps\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | not started | | | 2026-12-21 |\n\n## Blocked\n\nNone.\n");
  writeFileSync(path.join(d, ".env.example"), "KEY=\n");
  writeFileSync(path.join(d, "package.json"), JSON.stringify({ scripts: { test: "node --test", build: "tsc", lint: "tsc" } }));
  mkdirSync(path.join(d, "src"), { recursive: true });
  writeFileSync(path.join(d, "src", "a.test.ts"), "export const a = 1;\n");
  execFileSync("git", ["add", "."], { cwd: d });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: d });
  return d;
}

test("doctor --json prints only { plan, agentFiles, ready } and exits 0 when ready", () => {
  const d = repo();
  const r = run(d, "doctor", "--json");
  const j = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(j).sort(), ["agentFiles", "plan", "ready"]);
  assert.equal(typeof j.ready, "boolean");
  assert.ok(Array.isArray(j.agentFiles));
  assert.equal(r.status, 0);
});

test("doctor exits 1 on a block finding and prints the Agent files section", () => {
  const d = repo();
  writeFileSync(path.join(d, "DECISIONS.md"), "# untracked\n");
  const r = run(d, "doctor");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Agent files/);
  assert.match(r.stdout, /FIX\s+G1/);
  const j = JSON.parse(run(d, "doctor", "--json").stdout);
  assert.equal(j.ready, false);
  assert.ok(j.agentFiles.some((f: any) => f.code === "G1" && f.level === "block"));
});

test("doctor prints the agent files ready line when there are no findings", () => {
  const d = repo();
  const r = run(d, "doctor");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Agent files\n\s+ok\s+agent files ready/);
});
