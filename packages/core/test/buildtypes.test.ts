import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { detectBuildTypes, buildTypeFindings } from "../src/index.js";

const detect = (tree: string[], manifests: Record<string, string> = {}) => detectBuildTypes(tree, manifests);

test("detectBuildTypes detects all 12 types", () => {
  assert.ok(detect(["index.html"]).includes("web"));
  assert.ok(detect([], { "package.json": JSON.stringify({ dependencies: { express: "1" } }) }).includes("api"));
  assert.ok(detect(["index.html"], { "package.json": JSON.stringify({ dependencies: { react: "1", express: "1" } }) }).includes("fullstack"));
  assert.ok(detect(["pubspec.yaml"]).includes("mobile"));
  assert.ok(detect([], { "package.json": JSON.stringify({ bin: { x: "cli.js" } }) }).includes("cli"));
  assert.ok(detect(["packages/lib/package.json"], { "packages/lib/package.json": JSON.stringify({ main: "index.js" }) }).includes("library"));
  assert.ok(detect(["project.godot"]).includes("game"));
  assert.ok(detect(["a.ipynb"]).includes("data_ml"));
  assert.ok(detect(["prompts/draft.md"]).includes("ai"));
  assert.ok(detect([], { "package.json": JSON.stringify({ dependencies: { serialport: "1" } }) }).includes("hardware"));
  assert.ok(detect([], { "package.json": JSON.stringify({ workspaces: ["packages/*"] }) }).includes("monorepo"));
  assert.ok(detect([".github/workflows/ci.yml"]).includes("deploy"));
});

test("this repo detects as web, api, full stack, cli, library, ai and monorepo", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const tree = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  const manifests: Record<string, string> = {};
  for (const p of tree) {
    if (/(^|\/)(package\.json|Dockerfile|docker-compose\.ya?ml|pyproject\.toml|requirements\.txt|go\.mod|Cargo\.toml|Gemfile|pubspec\.yaml|build\.gradle|Podfile|app\.json|project\.godot)$/.test(p)) {
      try { manifests[p] = fs.readFileSync(path.join(root, p), "utf8"); } catch {}
    }
  }
  const types = detectBuildTypes(tree, manifests);
  for (const t of ["web", "api", "fullstack", "cli", "library", "ai", "monorepo"]) assert.ok(types.includes(t), `expected ${t} in ${types.join(", ")}`);
});

const cases: [string, string, Record<string, string>, string[]][] = [
  ["T-WEB-1", "web", {}, []],
  ["T-WEB-2", "web", {}, []],
  ["T-WEB-3", "web", {}, []],
  ["T-API-1", "api", {}, []],
  ["T-API-2", "api", { "SPEC.md": "Uses Postgres database." }, []],
  ["T-API-3", "api", { "SPEC.md": "Endpoints under /api/." }, []],
  ["T-API-4", "api", { "src/a.ts": "process.env.MISSING_VAR;", ".env.example": "OTHER=\n" }, ["src/a.ts"]],
  ["T-FS-1", "fullstack", {}, []],
  ["T-MOB-1", "mobile", {}, []],
  ["T-MOB-2", "mobile", {}, []],
  ["T-MOB-3", "mobile", { "SPEC.md": "Uses the camera.", "PROGRESS.md": "# Progress\n" }, []],
  ["T-MOB-4", "mobile", { "release.keystore": "x" }, ["release.keystore"]],
  ["T-CLI-1", "cli", {}, []],
  ["T-CLI-2", "cli", {}, []],
  ["T-LIB-1", "library", {}, []],
  ["T-LIB-2", "library", {}, []],
  ["T-LIB-3", "library", {}, []],
  ["T-GAME-1", "game", {}, []],
  ["T-GAME-2", "game", {}, []],
  ["T-GAME-3", "game", { ".gitignore": "node_modules/\n" }, []],
  ["T-ML-1", "data_ml", {}, []],
  ["T-ML-2", "data_ml", {}, []],
  ["T-ML-3", "data_ml", {}, []],
  ["T-AI-1", "ai", {}, []],
  ["T-AI-2", "ai", {}, []],
  ["T-AI-3", "ai", { ".env.example": "OTHER=\n" }, []],
  ["T-AI-4", "ai", {}, []],
  ["T-HW-1", "hardware", {}, []],
  ["T-HW-2", "hardware", {}, []],
  ["T-MONO-1", "monorepo", {}, []],
  ["T-MONO-2", "monorepo", { "packages/x/package.json": "{}" }, ["packages/x/package.json"]],
  ["T-MONO-3", "monorepo", { "CLAUDE.md": "@AGENTS.md\n", "packages/x/AGENTS.md": "# X\n" }, ["packages/x/AGENTS.md"]],
  ["T-MONO-4", "monorepo", { "AGENTS.md": "x".repeat(33000) }, []],
  ["T-OPS-1", "deploy", {}, []],
  ["T-OPS-2", "deploy", {}, []],
  ["T-OPS-3", "deploy", { ".github/workflows/ci.yml": "run: echo $MISSING_CI_VAR", ".env.example": "OTHER=\n" }, [".github/workflows/ci.yml"]],
  ["T-OPS-4", "deploy", {}, []],
];

for (const [code, type, files, tree] of cases) {
  test(`buildTypeFindings triggers ${code}`, () => {
    const findings = buildTypeFindings([type], { files: { "AGENTS.md": "# Demo\n", ...files }, tree });
    assert.ok(findings.some((f) => f.code === code), `expected ${code}, got ${findings.map((f) => f.code).join(", ")}`);
    assert.ok(findings.every((f) => f.level === "warn"));
  });
}
