import { test } from "node:test";
import assert from "node:assert/strict";
import { collectSurveyFiles, commandFound, isCommandSource, pickSurveyFiles, renderRepoMap, validateRepoMap, SURVEY_FILE_CAP, SURVEY_TOTAL_CAP, type RepoMap } from "../src/survey.js";

const nodeTree = [
  "README.md", "AGENTS.md", ".env.example", "package.json", "package-lock.json", ".github/workflows/ci.yml",
  "src/index.ts", "src/count.ts", "src/cli.ts", "test/count.test.ts", "docs/usage.md", "docs/z-notes.md",
];
const nodePkg = JSON.stringify({ name: "wc", main: "src/index.ts", bin: { wc: "src/cli.ts" }, scripts: { test: "node --test", build: "tsc", dev: "tsx src/cli.ts" } });

const nextTree = [
  "README.md", "package.json", "app/page.tsx", "app/layout.tsx", "app/api/login/route.ts", "app/settings/page.tsx",
  "prisma/schema.prisma", "prisma/migrations/001_init/migration.sql", "lib/db.ts", "tests/login.spec.ts",
  "db/migrations/001.sql", "db/migrations/002.sql", "db/migrations/003.sql", "db/migrations/004.sql",
];

const pyTree = ["README.md", "pyproject.toml", "requirements.txt", "manage.py", "shop/urls.py", "shop/models.py", "shop/views.py", "shop/tests/test_views.py", "tests/test_models.py"];
const goTree = ["README.md", "go.mod", "Makefile", "cmd/server/main.go", "cmd/cli/main.go", "internal/store/store.go", "internal/store/store_test.go"];

test("picker: Node repo in order, with package.json's entry points and test files as names only", () => {
  const p = pickSurveyFiles(nodeTree, { "package.json": nodePkg }, ["cli"]);
  assert.deepEqual(p.files.slice(0, 4), ["README.md", "AGENTS.md", ".env.example", "package.json"]);
  assert.ok(p.files.indexOf(".github/workflows/ci.yml") < p.files.indexOf("src/index.ts"));
  assert.ok(p.files.includes("src/cli.ts"), "bin entry");
  assert.ok(p.files.indexOf("src/index.ts") < p.files.indexOf("docs/usage.md"));
  assert.ok(!p.files.includes("test/count.test.ts"));
  assert.deepEqual(p.tests, ["test/count.test.ts"]);
  assert.ok(!p.files.includes("package-lock.json"));
});

test("picker: Next.js pages and routes, the schema and only the three newest migrations", () => {
  const p = pickSurveyFiles(nextTree, {}, ["web", "api"]);
  for (const f of ["app/page.tsx", "app/api/login/route.ts", "app/settings/page.tsx", "prisma/schema.prisma"]) assert.ok(p.files.includes(f), f);
  assert.ok(p.files.includes("db/migrations/004.sql") && p.files.includes("db/migrations/003.sql"));
  assert.ok(!p.files.includes("db/migrations/001.sql"), "oldest migration left out");
  assert.deepEqual(p.tests, ["tests/login.spec.ts"]);
  // Without web or api, pages are not picked.
  assert.ok(!pickSurveyFiles(nextTree, {}, []).files.includes("app/settings/page.tsx"));
});

test("picker: Python and Go entry points", () => {
  const py = pickSurveyFiles(pyTree, {}, ["api"]);
  for (const f of ["pyproject.toml", "requirements.txt", "manage.py", "shop/urls.py", "shop/models.py"]) assert.ok(py.files.includes(f), f);
  assert.deepEqual(py.tests, ["shop/tests/test_views.py", "tests/test_models.py"]);
  const go = pickSurveyFiles(goTree, {}, ["cli"]);
  for (const f of ["go.mod", "Makefile", "cmd/server/main.go", "cmd/cli/main.go"]) assert.ok(go.files.includes(f), f);
  assert.deepEqual(go.tests, ["internal/store/store_test.go"]);
});

test("collect: 8 KB a file and 120 KB in all, missing files skipped", async () => {
  const big = "x".repeat(SURVEY_FILE_CAP + 500);
  const paths = Array.from({ length: 20 }, (_, i) => `f${i}.md`);
  const files = await collectSurveyFiles(["gone.md", ...paths], (p) => (p === "gone.md" ? undefined : big));
  assert.ok(files.every((f) => f.text.length === SURVEY_FILE_CAP && f.cut));
  assert.equal(files.length, Math.floor(SURVEY_TOTAL_CAP / SURVEY_FILE_CAP));
  assert.ok(!files.some((f) => f.path === "gone.md"));
});

test("command sources: manifests and READMEs near the root", () => {
  assert.ok(isCommandSource("package.json") && isCommandSource("packages/core/package.json") && isCommandSource("README.md") && isCommandSource("Makefile"));
  assert.ok(!isCommandSource("a/b/c/package.json") && !isCommandSource("src/index.ts"));
});

const manifests = {
  "package.json": nodePkg,
  "Makefile": "lint:\n\teslint .\n",
  "README.md": "Run it:\n\n```\n$ npm run dev -- file.txt\n```\n\nOr `python tools/gen.py`.\n",
};

test("commands: scripts, installs, Makefile targets and README code count; guesses don't", () => {
  for (const c of ["npm test", "npm run build", "npm ci", "pnpm install", "make lint", "python tools/gen.py", "npm run dev -- file.txt", "npm ci && npm test"]) assert.ok(commandFound(c, manifests), c);
  for (const c of ["npm run lint", "make test", "npx vitest", "cargo test", "npm ci && npm run typecheck", "pytest"]) assert.ok(!commandFound(c, manifests), c);
  assert.ok(commandFound("go test ./...", { "go.mod": "module x" }));
  assert.ok(commandFound("pytest", { "pyproject.toml": "[tool.pytest.ini_options]" }));
});

function goodMap(): RepoMap {
  return {
    summary: "A command-line tool that counts words, for writers.",
    stack: [{ name: "TypeScript on Node", evidence: "package.json" }],
    commands: { install: { command: "npm ci", evidence: "package.json" }, run: { command: "npm run dev", evidence: "package.json" }, build: { command: "npm run build", evidence: "package.json" }, test: { command: "npm test", evidence: "package.json" }, lint: null, typecheck: null },
    areas: [{ name: "Counting", paths: ["src"], what: "The word counter and its CLI" }],
    features: [
      { id: "F1", text: "Counts the words in a file", evidence: ["src/count.ts"], tests: ["test/count.test.ts"], status: "works" },
      { id: "F2", text: "Prints usage help", evidence: ["src/cli.ts"], tests: [], status: "partial" },
    ],
    conventions: ["Tests use node:test"],
    gaps: [{ text: "No test for the CLI", evidence: ["src/cli.ts"] }],
    unknowns: ["Where releases are published"],
  };
}

test("validate: a good map passes", () => {
  assert.deepEqual(validateRepoMap(goodMap(), nodeTree, manifests), []);
});

test("validate: every rule says what to fix", () => {
  const m = goodMap() as any;
  m.stack[0].evidence = "pom.xml";
  m.commands.lint = { command: "npm run lint", evidence: "package.json" };
  delete m.commands.typecheck;
  m.areas[0].paths = ["lib"];
  m.features[1].id = "F1";
  m.features[0].evidence = [];
  m.features.push({ id: "F3", text: "Exports JSON", evidence: ["src/index.ts"], tests: [], status: "works" });
  m.features.push({ id: "X", text: "", evidence: ["src/index.ts"], tests: [], status: "done" });
  m.gaps[0].evidence = ["src/missing.ts"];
  delete m.unknowns;
  const errs = validateRepoMap(m, nodeTree, manifests).join("\n");
  for (const want of [
    /stack\[0\]\.evidence "pom\.xml" is not in the repo/,
    /commands\.lint "npm run lint" isn't in a manifest script.*"unknowns"/,
    /commands\.typecheck is missing; write null/,
    /areas\[0\]\.paths\[0\] "lib" is not in the repo/,
    /F1 is used twice/,
    /F1 needs at least one evidence path/,
    /F3 is marked works with no test and no route or page/,
    /features\[3\]\.id must be F1, F2/,
    /status must be works, partial or unknown/,
    /gaps\[0\]\.evidence\[0\] "src\/missing\.ts" is not in the repo/,
    /"unknowns" must be a list/,
  ]) assert.match(errs, want);
});

test("validate: a folder counts, no features fails, and the size cap holds", () => {
  const m = goodMap();
  m.areas[0].paths = ["src/", "./test"];
  assert.deepEqual(validateRepoMap(m, nodeTree, manifests), []);
  assert.match(validateRepoMap({ ...goodMap(), features: [] }, nodeTree, manifests).join("\n"), /"features" must list at least one/);
  const huge = goodMap();
  huge.conventions = [Array(41_000).fill("x").join("")];
  assert.match(validateRepoMap(huge, nodeTree, manifests).join("\n"), /keep it under 40000/);
  assert.match(validateRepoMap("nope", nodeTree, manifests)[0], /one JSON object/);
});

test("validate: with no file list from onplan, the agent's own tree is required and used", () => {
  assert.match(validateRepoMap(goodMap(), [], manifests).join("\n"), /add "tree", the output of `git ls-files`/);
  const withTree = { ...goodMap(), tree: nodeTree };
  assert.deepEqual(validateRepoMap(withTree, withTree.tree, manifests), []);
});

test("render: REPO_MAP.md from the map, with the unverified note when needed", () => {
  const md = renderRepoMap(goodMap());
  assert.match(md, /^# Repo map/);
  assert.match(md, /## What's there now\n\n- \*\*F1\*\* \[works\] Counts the words in a file \(`src\/count\.ts`; tests: `test\/count\.test\.ts`\)/);
  assert.match(md, /- Test: `npm test` \(`package\.json`\)/);
  assert.match(md, /- Lint: unknown/);
  assert.doesNotMatch(md, /Not checked against GitHub/);
  assert.match(renderRepoMap(goodMap(), { verified: false }), /Not checked against GitHub/);
});
