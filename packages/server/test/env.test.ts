import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const skip = new Set(["node_modules", "dist", ".next", ".git", "coverage", ".onplan"]);
const dirs = ["packages/core/src", "packages/server/src", "packages/mcp/src", "packages/planner/src", "apps/web/app", "apps/web/lib", "scripts"];
const allow = new Set(["E2E_BASE", "E2E_DATABASE_URL", "MOCK_PORT"]); // test-only overrides used by the e2e scripts

function walk(rel: string, out: string[] = []): string[] {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return out;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const r = path.join(rel, e.name);
    if (e.isDirectory()) walk(r, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(r);
  }
  return out;
}

function namesIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) out.add(m[1]);
  for (const m of text.matchAll(/process\.env\[["']([A-Z][A-Z0-9_]*)["']\]/g)) out.add(m[1]);
  for (const m of text.matchAll(/\breadEnv\(\s*["']([A-Z][A-Z0-9_]*)["']/g)) out.add(`ONPLAN_${m[1]}`);
  return [...out];
}

const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
const exampleLines = envExample.split(/\r?\n/);
const exampleVars = new Map<string, number>();
exampleLines.forEach((line, i) => {
  const m = /^([A-Z][A-Z0-9_]*)=/.exec(line);
  if (m) exampleVars.set(m[1], i);
});
const coolifyDoc = fs.readFileSync(path.join(root, "docs/COOLIFY.md"), "utf8");

test("every process.env variable the app reads is in .env.example and docs/COOLIFY.md", () => {
  const used = new Set<string>();
  for (const rel of dirs) for (const f of walk(rel)) for (const n of namesIn(fs.readFileSync(path.join(root, f), "utf8"))) if (!allow.has(n)) used.add(n);
  const missingExample = [...used].filter((n) => !exampleVars.has(n)).sort();
  const missingDoc = [...used].filter((n) => !coolifyDoc.includes(n)).sort();
  assert.deepEqual(missingExample, [], `missing from .env.example: ${missingExample.join(", ")}`);
  assert.deepEqual(missingDoc, [], `missing from docs/COOLIFY.md: ${missingDoc.join(", ")}`);
  assert.ok(used.size > 15, "the scan found the expected variables");
});

test("every variable in .env.example has a one-line comment above it and no real-looking secret values", () => {
  for (const [name, i] of exampleVars) {
    const prev = (exampleLines[i - 1] ?? "").trim();
    assert.ok(prev.startsWith("#") && prev.length > 2, `${name} needs a comment line above it`);
    const value = exampleLines[i].slice(name.length + 1);
    assert.ok(!/^(sk-|ghp_|github_pat_|[A-Za-z0-9+/]{32,}={0,2}$)/.test(value), `${name} looks like it holds a real value`);
  }
});

test(".env.example names the production keys and database variable", () => {
  for (const n of ["ANTHROPIC_API_KEY", "DEEPSEEK_API_KEY", "DATABASE_URL", "ONPLAN_SESSION_SECRET", "ONPLAN_PUBLIC_URL", "GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_WEBHOOK_SECRET", "GITHUB_APP_CLIENT_ID", "GITHUB_APP_CLIENT_SECRET"]) {
    assert.ok(exampleVars.has(n), `${n} must be in .env.example`);
  }
});
