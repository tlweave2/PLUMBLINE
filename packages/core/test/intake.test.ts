import { test } from "node:test";
import assert from "node:assert/strict";
import { intakeQuestions } from "../src/index.js";

const GROUPS = ["purpose", "stack", "libraries", "data", "api", "ui", "quality", "deploy"];

test("a Next.js repo gets common, web, api, full-stack and deploy questions in group order", () => {
  const tree = ["app/page.tsx", "app/api/route.ts", ".github/workflows/ci.yml"];
  const manifests = { "package.json": JSON.stringify({ dependencies: { next: "16.5.0", react: "19.0.0" } }) };
  const qs = intakeQuestions(tree, manifests, "");
  const ids = qs.map((q) => q.id);
  for (const id of ["purpose", "language", "pages", "endpoints", "run_everything", "rollback"]) assert.ok(ids.includes(id), `missing ${id} in ${ids.join(", ")}`);
  const idx = qs.map((q) => GROUPS.indexOf(q.group));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  assert.equal(qs.find((q) => q.id === "accessibility")?.default, "WCAG 2.1 AA");
});

test("a command-line description with no repo suggests CLI, skips secrets questions and uses CLI hosting wording", () => {
  const qs = intakeQuestions([], {}, "a command-line tool");
  const ids = qs.map((q) => q.id);
  assert.ok(ids.includes("hosting"));
  assert.ok(!ids.includes("missing_keys"));
  assert.ok(!ids.includes("secrets"));
  const hosting = qs.find((q) => q.id === "hosting")!;
  assert.match(hosting.question, /how is it published/i);
  assert.match(hosting.default ?? "", /agents never publish/i);
});

test("only_for and type_overrides follow the detected types", () => {
  const api = intakeQuestions([], { "package.json": JSON.stringify({ dependencies: { express: "4" } }) }, "");
  assert.ok(api.some((q) => q.id === "missing_keys"));
  assert.ok(api.some((q) => q.id === "secrets"));
  const lib = intakeQuestions([], { "package.json": JSON.stringify({ main: "index.js" }) }, "");
  assert.match(lib.find((q) => q.id === "hosting")?.question ?? "", /how is it published/i);
  const web = intakeQuestions(["index.html"], {}, "");
  assert.ok(web.some((q) => q.id === "accessibility"));
  assert.ok(!web.some((q) => q.id === "endpoints"));
});

test("questions come out in dependency group order", () => {
  const qs = intakeQuestions([], { "package.json": JSON.stringify({ dependencies: { react: "1", express: "1" } }) }, "");
  const idx = qs.map((q) => GROUPS.indexOf(q.group));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
});
