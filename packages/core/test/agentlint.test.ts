import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { agentLint, readiness, renderAgentFiles, type AgentLintInput } from "../src/index.js";

const AGENTS = `# Demo

Rules for agents. Read SPEC.md, BUILD_STEPS.md and PROGRESS.md.

## Commands
- Test: \`npm test\`
- One test: \`node --test src/a.test.ts\`
- Build: \`npm run build\`
- Typecheck: \`npm run typecheck\`

## Done means
- \`npm test\` passes.

## Never
- Never commit secrets.
`;

const SPEC = `# Demo spec

Last reviewed: 2026-12-21

## Purpose

This product does a useful thing for people every day and is described in enough words to pass the check.

## Requirements

- **R1** It works — check: \`src/a.test.ts\`.

## Out of scope

- Billing

## Decisions

- **D1** (2026-12-21) Use plain text — because it is simple.

## Tech stack

- TypeScript and Node. Hosting and deploy target: Coolify.
`;

const STEPS = `# Steps

## Step 1: Build it
- **Goal:** build it.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`src/a.ts\`
- **Interfaces:** \`a(): number\`
- **Do:** write the file.
- **Check:** \`npm test\`
- **Tests:** \`src/a.test.ts\`
- **Safe to repeat:** yes.
- **Needs a person:** none.
`;

const PROGRESS = `# Progress

Last updated: 2026-12-21

## Steps

| Step | Status | Commit | Check run | Updated |
|---|---|---|---|---|
| 1 Build it | done | \`abc1234\` | \`npm test\` → pass | 2026-12-21 |

## Blocked

None.
`;

function base(): AgentLintInput {
  const files: Record<string, string> = {
    ...renderAgentFiles("AGENTS.md", AGENTS),
    "AGENTS.md": AGENTS,
    "CLAUDE.md": "@AGENTS.md\n",
    "SPEC.md": SPEC,
    "BUILD_STEPS.md": STEPS,
    "PROGRESS.md": PROGRESS,
    ".env.example": "API_KEY=\n",
    ".gitignore": "node_modules/\nCLAUDE.local.md\n",
    "package.json": JSON.stringify({ scripts: { build: "tsc", test: "node --test", typecheck: "tsc" } }),
    "src/a.ts": "export const a = () => process.env.API_KEY;\n",
    "src/a.test.ts": "import { test } from 'node:test';\n",
  };
  const tree = Object.keys(files);
  return { files, tree };
}

function run(mutate: (input: AgentLintInput) => void, opts: Parameters<typeof agentLint>[1] = {}) {
  const input = base();
  mutate(input);
  return agentLint(input, { now: new Date("2026-12-21T00:00:00Z"), ...opts });
}

const cases: [string, string, (i: AgentLintInput) => void, Parameters<typeof agentLint>[1]?][] = [
  ["F1", "block", (i) => { i.files["AGENTS.md"] = ""; }],
  ["F2", "block", (i) => { i.files["CLAUDE.md"] = "# rules\n"; }],
  ["F3", "warn", (i) => { i.files["CLAUDE.md"] = "Please read AGENTS.md first.\n"; }],
  ["F4", "block", (i) => { delete i.files["SPEC.md"]; i.tree = i.tree.filter((p) => p !== "SPEC.md"); }],
  ["F5", "block", (i) => { delete i.files["BUILD_STEPS.md"]; i.tree = i.tree.filter((p) => p !== "BUILD_STEPS.md"); }],
  ["F6", "block", (i) => { delete i.files["PROGRESS.md"]; i.tree = i.tree.filter((p) => p !== "PROGRESS.md"); }],
  ["F7", "warn", (i) => { delete i.files[".env.example"]; i.tree = i.tree.filter((p) => p !== ".env.example"); }],
  ["F8", "block", (i) => {
    delete i.files["src/a.test.ts"]; i.tree = i.tree.filter((p) => p !== "src/a.test.ts");
    i.files["package.json"] = JSON.stringify({ scripts: { build: "tsc" } });
    i.files["AGENTS.md"] = AGENTS.replace(/npm test|node --test/g, "echo hi");
  }],
  ["F9", "warn", (i) => { i.files["CLAUDE.local.md"] = "x"; i.tree.push("CLAUDE.local.md"); i.files[".gitignore"] = "node_modules/\n"; }],
  ["F10", "warn", (i) => { i.files["CLAUDE.local.md"] = "x"; i.tree.push("CLAUDE.local.md"); }],
  ["F11", "warn", (i) => { i.files["AGENTS.override.md"] = "x"; i.tree.push("AGENTS.override.md"); }],
  ["A1", "block", (i) => { i.files["AGENTS.md"] = AGENTS.replace(/`npm test`|`node --test src\/a\.test\.ts`/g, "`echo hi`"); }],
  ["A2", "warn", (i) => { i.files["AGENTS.md"] = AGENTS.replace("- One test: `node --test src/a.test.ts`\n", ""); }],
  ["A3", "warn", (i) => { i.files["AGENTS.md"] = AGENTS.replace("- Build: `npm run build`\n- Typecheck: `npm run typecheck`\n", ""); }],
  ["A4", "block", (i) => { i.files["AGENTS.md"] = AGENTS.replace("## Done means\n- `npm test` passes.\n", ""); }],
  ["A5", "warn", (i) => { i.files["AGENTS.md"] = AGENTS.replace("## Never\n- Never commit secrets.\n", ""); }],
  ["A6", "warn", (i) => { i.files["AGENTS.md"] = AGENTS + "\n" + "line\n".repeat(210); }],
  ["A7", "block", (i) => { i.files["AGENTS.md"] = AGENTS + "x".repeat(33000); }],
  ["A8", "block", (i) => { i.files["AGENTS.md"] = AGENTS + "\nkey sk-abcdef123456\n"; }],
  ["A9", "warn", (i) => { i.files["AGENTS.md"] = AGENTS + "\nSee `src/missing.ts`.\n"; }],
  ["A10", "warn", (i) => { i.files["AGENTS.md"] = AGENTS + "\nRun `npm run nope`.\n"; }],
  ["A12", "info", (i) => { i.files["AGENTS.md"] = AGENTS + "\nIMPORTANT one\nMUST two\nNEVER three\nIMPORTANT four\n"; }],
  ["A13", "block", (i) => { i.files["AGENTS.md"] = AGENTS + "\nFill <project name> here.\n"; }],
  ["A14", "warn", (i) => { i.files["AGENTS.md"] = AGENTS.replace(/SPEC\.md, BUILD_STEPS\.md and PROGRESS\.md/, "the docs"); }],
  ["B1", "block", (i) => { i.files["BUILD_STEPS.md"] = "# Steps\n\nNo steps.\n"; }],
  ["B2", "block", (i) => { i.files["BUILD_STEPS.md"] = STEPS.replace("- **Check:** `npm test`", "- **Check:** run tests"); }],
  ["B3", "warn", (i) => { i.files["BUILD_STEPS.md"] = STEPS.replace("- **Files:** `src/a.ts`\n", ""); }],
  ["B4", "warn", (i) => { i.files["BUILD_STEPS.md"] = STEPS.replace("- **Covers:** R1", "- **Covers:** R2"); }],
  ["B5", "info", (i) => { i.files["BUILD_STEPS.md"] = STEPS.replace("- **Needs a person:** none.\n", ""); }],
  ["S1", "block", (i) => { i.files["SPEC.md"] = SPEC.replace(/This product does[^\n]+/, "Too short."); }],
  ["S2", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace("- **R1** It works — check: `src/a.test.ts`.\n", "- It works.\n"); }],
  ["S3", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace(" — check: `src/a.test.ts`", ""); }],
  ["S4", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace("## Out of scope\n\n- Billing\n", ""); }],
  ["S5", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace("- **D1** (2026-12-21) Use plain text — because it is simple.", "- **D1** Use plain text."); }],
  ["S6", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace("## Tech stack\n\n- TypeScript and Node. Hosting and deploy target: Coolify.\n", ""); }],
  ["S7", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace("## Out of scope", "## Open questions\n\n- **Q1** [open] Old (raised 2026-12-01)\n\n## Out of scope"); }, { now: new Date("2026-12-21T00:00:00Z") }],
  ["S8", "warn", (i) => { void i; }, { now: new Date("2026-12-21T00:00:00Z"), git: { newestSrcCommitAt: "2027-02-01T00:00:00Z" } }],
  ["P1", "warn", (i) => { i.files["PROGRESS.md"] = PROGRESS.replace("| 1 Build it | done | `abc1234` | `npm test` → pass | 2026-12-21 |\n", ""); }],
  ["P2", "warn", (i) => { i.files["PROGRESS.md"] = PROGRESS.replace("| 2026-12-21 |", "| |"); }],
  ["P6", "info", (i) => { i.files["PROGRESS.md"] = PROGRESS.replace("| 1 Build it | done |", "| 1 Build it | in progress: part |"); }],
  ["P7", "warn", (i) => { i.files["PROGRESS.md"] = PROGRESS.replace("| 1 Build it | done |", "| 1 Build it | in progress: half / remaining: half |"); }, { now: new Date("2026-12-21T00:00:00Z"), git: { newestCommitAt: "2026-12-31T00:00:00Z" } }],
  ["P8", "warn", (i) => { i.files["PROGRESS.md"] = PROGRESS.replace("None.", "- Step 1: broken."); }],
  ["C1", "warn", (i) => {
    i.files["CLAUDE.md"] = "# Claude\n\nRun `npm run other`.\n";
    i.files[".github/copilot-instructions.md"] = renderAgentFiles("CLAUDE.md", i.files["CLAUDE.md"])[".github/copilot-instructions.md"];
    i.files[".cursor/rules/onplan.mdc"] = renderAgentFiles("CLAUDE.md", i.files["CLAUDE.md"])[".cursor/rules/onplan.mdc"];
  }],
  ["C3", "warn", (i) => { i.files["packages/x/AGENTS.md"] = "# X\n"; i.tree.push("packages/x/AGENTS.md"); }],
  ["C4", "warn", (i) => { i.files[".github/copilot-instructions.md"] = "stale\n"; }],
  ["F12", "warn", (i) => { i.files["SPEC.md"] = SPEC.replace("## Decisions\n\n- **D1** (2026-12-21) Use plain text — because it is simple.\n", ""); }],
  ["B6", "block", (i) => { i.files["BUILD_STEPS.md"] = STEPS.replace("- **Goal:** build it.", "- **Goal:** choose a framework for it."); }],
  ["B7", "warn", (i) => { i.files["BUILD_STEPS.md"] = STEPS.replace("- **Decisions:** none", "- **Decisions:** DEC-99"); }],
  ["B8", "block", (i) => { i.files["DECISIONS.md"] = "# Decisions\n\n## Open questions\n\n- **Q1** [open] Which database?\n"; i.tree.push("DECISIONS.md"); }],
];

for (const [code, level, mutate, opts] of cases) {
  test(`agentLint triggers ${code} at ${level}`, () => {
    const fs2 = run(mutate, opts);
    const hit = fs2.find((f) => f.code === code);
    assert.ok(hit, `expected a ${code} finding, got: ${fs2.map((f) => `${f.code}:${f.level}`).join(", ")}`);
    assert.equal(hit.level, level);
  });
}

test("readiness counts block and warn findings", () => {
  const r = readiness([{ level: "block", code: "F1", message: "x" }, { level: "warn", code: "A1", message: "y" }, { level: "info", code: "A12", message: "z" }]);
  assert.deepEqual(r, { ready: false, block: 1, warn: 1 });
  assert.equal(readiness([{ level: "warn", code: "A1", message: "y" }]).ready, true);
});

test("this repo's own agent files have zero block findings", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const tree = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  const files: Record<string, string> = {};
  const want = new Set([
    "AGENTS.md", "CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md", "BUILD.md", ".env.example",
    ".claude/settings.json", ".github/copilot-instructions.md", ".cursor/rules/onplan.mdc", ".gitignore",
  ]);
  for (const p of tree) {
    if (want.has(p) || /(^|\/)package\.json$/.test(p) || /^(packages|apps|scripts)\/.*\.(ts|tsx|mjs|js)$/.test(p)) {
      if (p.endsWith("package-lock.json")) continue;
      try { files[p] = fs.readFileSync(path.join(root, p), "utf8"); } catch {}
    }
  }
  const findings = agentLint({ files, tree });
  const blocks = findings.filter((f) => f.level === "block");
  assert.deepEqual(blocks, []);
});

test("New repos rule: A9 and A10 count files and scripts a step's Files and Do lines create", () => {
  const files: Record<string, string> = {
    "AGENTS.md": "# Agents\n\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\n\n## Commands\n- Test: `npm test`\n- Build: `npm run build`\n- One test: `node --test src/cli.test.ts`\n\n## Done means\n- tests pass\n\n## Never\n- no secrets\n",
    "CLAUDE.md": "@AGENTS.md\n",
    "SPEC.md": SPEC,
    "BUILD_STEPS.md": "# Steps\n\n## Step 1: CLI\n- **Goal:** a cli.\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** `src/cli.ts`, `package.json`, `src/cli.test.ts`\n- **Interfaces:** `main(): void`\n- **Do:** create package.json with `npm test` and `npm run build` scripts, then write src/cli.ts.\n- **Check:** `npm test`\n- **Tests:** `src/cli.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n",
    "PROGRESS.md": PROGRESS,
    ".env.example": "KEY=\n",
  };
  const findings = agentLint({ files, tree: Object.keys(files) }, { now: new Date("2026-12-21T00:00:00Z") });
  assert.deepEqual(findings.filter((f) => f.code === "A9" || f.code === "A10"), []);
});

test("a plan onplan has just written isn't told off for what onplan leaves out", () => {
  const agents = AGENTS.replace("`npm test`\n- One test: `node --test src/a.test.ts`", "`python3 -m unittest`\n- One test: `python3 -m unittest tests.test_count`").replace("- `npm test` passes.", "- `python3 -m unittest` passes.\n\nWrite the id to `.onplan/current-milestone`.");
  const files = {
    "AGENTS.md": agents, "CLAUDE.md": "@AGENTS.md\n", "SPEC.md": SPEC.replace(/^## Decisions[\s\S]*?(?=^## )/m, ""),
    "DECISIONS.md": "- **DEC-01** (2026-12-24) Python 3.12. Why: the person picked it.\n",
    "PROGRESS.md": "# Progress\n\n| Step | Title | Status | Commit | Check run |\n|---|---|---|---|---|\n| 1 | Count | not started | | |\n",
  };
  const found = agentLint({ files, tree: [...Object.keys(files), ".github/workflows/onplan.yml"] }).map((f) => `${f.code} ${f.message}`);
  for (const code of ["F8", "A1", "A2", "A9", "S5", "P2", "C4", "T-OPS-1", "T-OPS-2", "T-OPS-4"]) assert.deepEqual(found.filter((f) => f.startsWith(`${code} `)), [], code);
});
