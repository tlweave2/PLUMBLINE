import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { renderAgentFiles, agentFilesText, TEMPLATES, type AgentFinding, type AgentLintInput } from "@plumbline/core";
import { openPglite, migrate, Hub, handleGithubWebhook, isAgentFile, newBlockFindings, buildDigest, proposeAgentFix, type GithubApi, type Llm, type PrFile } from "../src/index.js";

const PLAN_MD = `# Demo

## Goal

Ship a tiny todo app.

## Milestones

- [ ] **M1** Todo list UI — owner: ana

## Decisions

- **D1** (2026-12-01) Use SQLite, no external database.

## Out of scope

- Login

## Open questions

## Agent log
`;

const CLEAN_AGENTS = "# Agents\n\nRead SPEC.md, BUILD_STEPS.md and PROGRESS.md.\n\n## Commands\n- `npm test`\n- One test: `node --test src/a.test.ts`\n- Build: `npm run build`\n- Lint: `npm run lint`\n\n## Done means\n- tests pass\n\n## Never\n- no secrets\n\n## Plumbline (shared build plan)\nCall get_plan.\n";

function cleanFiles(): Record<string, string> {
  const files: Record<string, string> = {
    "AGENTS.md": CLEAN_AGENTS,
    "CLAUDE.md": "@AGENTS.md\n",
    "SPEC.md": "# Spec\n\nLast reviewed: 2026-12-21\n\n## Purpose\n\nA useful product that helps people every day and is explained in enough words. A useful product that helps people every day and is explained in enough words.\n\n## Requirements\n\n- **R1** Works — check: `src/a.test.ts`.\n\n## Out of scope\n\n- None\n\n## Decisions\n\n- **D1** (2026-12-21) Plain — because simple.\n\n## Tech stack\n\n- Node. Hosting and deploy target: Coolify.\n",
    "BUILD_STEPS.md": "# Steps\n\n## Step 1: A\n- **Goal:** a\n- **Covers:** R1\n- **Decisions:** none\n- **Files:** `src/a.ts`\n- **Interfaces:** `a(): void`\n- **Do:** do it\n- **Check:** `npm test`\n- **Tests:** `src/a.test.ts`\n- **Safe to repeat:** yes\n- **Needs a person:** none\n",
    "PROGRESS.md": "# Progress\n\nLast updated: 2026-12-21\n\n## Steps\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n| 1 A | not started | | | 2026-12-21 |\n\n## Blocked\n\nNone.\n",
    ".env.example": "KEY=\n",
    "package.json": JSON.stringify({ scripts: { test: "node --test", build: "tsc", lint: "tsc" } }),
    "src/a.ts": "export const a = 1;\n",
    "src/a.test.ts": "export const t = 1;\n",
    ...renderAgentFiles("AGENTS.md", CLEAN_AGENTS),
  };
  delete files["CLAUDE.md"];
  files["CLAUDE.md"] = "@AGENTS.md\n";
  return files;
}

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

function fakeGithub(trees: Record<string, Record<string, string>>, files: PrFile[]) {
  const comments = new Map<number, string>();
  let fail = false;
  const api: GithubApi = {
    async getFile(_r, path, ref) { if (fail) throw new Error("GitHub contents 500"); return trees[ref]?.[path]; },
    async getTree(_r, ref) { if (fail) throw new Error("GitHub tree 500"); return Object.keys(trees[ref] ?? {}); },
    async getPull() { return { title: "Change", body: "", files }; },
    async upsertComment(_r, n, body) { comments.set(n, body); return "555"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "https://x/pr/1"; },
  };
  return { api, comments, setFail: (v: boolean) => { fail = v; } };
}

async function setup(trees: Record<string, Record<string, string>>, files: PrFile[], llmAnswer = '{"verdict":"ok","confidence":"high","reason":"fine"}') {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Todo", "acme/todo");
  await hub.pushPlan(team, PLAN_MD);
  const gh = fakeGithub(trees, files);
  const deps = { secret: "whsec", baseUrl: "https://pl.test", llm: (async () => llmAnswer) as Llm, github: () => gh.api };
  const send = (event: string, payload: unknown) => {
    const raw = JSON.stringify(payload);
    return handleGithubWebhook(hub, new Request("http://x/api/github", { method: "POST", body: raw, headers: { "x-github-event": event, "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(raw).digest("hex") } }), deps);
  };
  const push = (afterSha: string, filesChanged: string[], ref = "refs/heads/main") => send("push", {
    ref, after: afterSha, installation: { id: 7 }, repository: { full_name: "acme/todo", default_branch: "main" },
    commits: [{ added: filesChanged, modified: [], removed: [] }],
  });
  const pr = (extra: any = {}) => send("pull_request", {
    action: "opened", installation: { id: 7 }, repository: { full_name: "acme/todo" },
    pull_request: { number: 12, draft: false, user: { type: "User" }, base: { ref: "main", sha: "base1" }, head: { ref: "feat", sha: "head1" }, ...extra },
  });
  return { hub, team, gh, send, push, pr };
}

test("isAgentFile matches the DEC-12 set", () => {
  for (const p of ["AGENTS.md", "CLAUDE.md", ".claude/CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md", "BUILD.md", ".env.example", ".claude/settings.json", ".github/copilot-instructions.md", ".cursor/rules/x.mdc", "packages/a/AGENTS.md", "apps/web/CLAUDE.md"]) assert.equal(isAgentFile(p), true, p);
  for (const p of ["src/index.ts", "README.md", ".cursor/rules/x.txt", "packages/a/README.md"]) assert.equal(isAgentFile(p), false, p);
});

test("a push to the default branch that touches agent files stores an agent check result", async () => {
  const files = cleanFiles();
  files["AGENTS.md"] = "# Agents\n\n## Commands\n- `npm test`\n"; // missing Done means -> block A4
  const s = await setup({ sha1: files }, []);
  const res = await s.push("sha1", ["AGENTS.md"]);
  assert.equal(res.status, 200);
  const stored = await s.hub.latestAgentCheck(s.team.id);
  assert.ok(stored);
  assert.equal(stored!.commitSha, "sha1");
  assert.ok(stored!.findings.some((f) => f.level === "block"));
});

test("a push that does not touch agent files or another branch is ignored", async () => {
  const s = await setup({ sha1: cleanFiles() }, []);
  assert.equal((await s.push("sha1", ["src/index.ts"])).status, 200);
  assert.equal(await s.hub.latestAgentCheck(s.team.id), undefined);
  await s.push("sha1", ["AGENTS.md"], "refs/heads/other");
  assert.equal(await s.hub.latestAgentCheck(s.team.id), undefined);
});

test("a PR that adds a new block finding gets a ### Agent files comment section", async () => {
  const base = cleanFiles();
  const head = cleanFiles();
  head["AGENTS.md"] = "# Agents\n\n## Commands\n- `npm test`\n";
  const s = await setup({ base1: base, head1: head }, [{ filename: "AGENTS.md", status: "modified", additions: 1, deletions: 1 }]);
  const res = await s.pr();
  assert.equal(res.status, 200);
  const body = s.gh.comments.get(12) ?? "";
  assert.match(body, /### Agent files/);
  assert.match(body, /A4/);
  const stored = await s.hub.latestAgentCheck(s.team.id);
  assert.equal(stored?.commitSha, "head1");
});

test("a PR whose head has no new block finding gets no Agent files section", async () => {
  const base = cleanFiles();
  const s = await setup({ base1: base, head1: base }, [{ filename: "AGENTS.md", status: "modified", additions: 1, deletions: 1 }]);
  await s.pr();
  assert.equal(s.gh.comments.get(12), undefined);
  const stored = await s.hub.latestAgentCheck(s.team.id);
  assert.equal(stored?.commitSha, "head1");
});

test("when GitHub returns 500 the last stored result is kept", async () => {
  const s = await setup({ sha1: cleanFiles() }, []);
  await s.push("sha1", ["AGENTS.md"]);
  const first = await s.hub.latestAgentCheck(s.team.id);
  assert.equal(first?.commitSha, "sha1");
  s.gh.setFail(true);
  const res = await s.push("sha2", ["AGENTS.md"]);
  assert.equal(res.status, 200);
  const after = await s.hub.latestAgentCheck(s.team.id);
  assert.equal(after?.commitSha, "sha1");
});

test("newBlockFindings compares code and path", () => {
  const a = { level: "block" as const, code: "F4", message: "x", path: "SPEC.md" };
  assert.deepEqual(newBlockFindings([a], [a]), []);
  assert.equal(newBlockFindings([], [a]).length, 1);
});

test("hosted get_plan extras carry the Agent files line", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Todo", "acme/todo");
  await hub.pushPlan(team, PLAN_MD);
  const fresh = (await hub.teamById(team.id))!;
  let extras = await hub.extras(fresh, (await hub.merged(fresh)).plan);
  assert.match(extras, /Agent files: ready/);
  const block: AgentFinding = { level: "block", code: "A1", message: "Add a test command." };
  await hub.storeAgentCheck(team.id, { repo: "acme/todo", ref: "refs/heads/main", commitSha: "s1", findings: [block] });
  extras = await hub.extras(fresh, (await hub.merged(fresh)).plan);
  assert.match(extras, /Agent files: 1 blocking problems/);
  assert.match(extras, /A1 Add a test command\./);
  assert.equal(agentFilesText([{ level: "warn", code: "A2", message: "x" }]), "Agent files: ready");
});

test("digest shows new blocking agent-file problems only when the count rises", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Todo", "acme/todo");
  await hub.pushPlan(team, PLAN_MD);
  const fresh = (await hub.teamById(team.id))!;
  const block: AgentFinding = { level: "block", code: "A1", message: "Add a test command." };
  await hub.storeAgentCheck(team.id, { repo: "acme/todo", ref: "main", commitSha: "s1", findings: [block] });
  const since = new Date(Date.now() - 86400000);
  let d = await buildDigest(hub, fresh, since, "https://pl.test");
  assert.match(d.text, /Agent files: 1 new blocking problems/);
  await hub.event(team.id, "digest", { sent: ["slack"], errors: 0, agentBlocks: 1 });
  d = await buildDigest(hub, fresh, since, "https://pl.test");
  assert.doesNotMatch(d.text, /Agent files:/);
  await hub.storeAgentCheck(team.id, { repo: "acme/todo", ref: "main", commitSha: "s2", findings: [block, { ...block, code: "A4" }] });
  d = await buildDigest(hub, fresh, since, "https://pl.test");
  assert.match(d.text, /Agent files: 1 new blocking problems/);
});

test("proposeAgentFix opens one PR with the fixes and lists what still needs a person", async () => {
  let seen: { files: Record<string, string | null>; title: string; body: string; base: string } | undefined;
  const gh: GithubApi = {
    async getFile() { return undefined; },
    async getPull() { return { title: "", body: "", files: [] }; },
    async upsertComment() { return "1"; },
    async getRepoSnapshot() { return { tree: [], files: {}, commits: [] }; },
    async proposePlanPr() { return "x"; },
    async proposeFilesPr(_repo, base, files, title, body) { seen = { files, title, body, base }; return "https://github.com/acme/todo/pull/2"; },
  };
  const input: AgentLintInput = { files: { "src/a.ts": "process.env.API_KEY;\n" }, tree: ["src/a.ts"] };
  const findings: AgentFinding[] = [{ level: "block", code: "F1", message: "Add AGENTS.md." }, { level: "block", code: "F7", message: "Add .env.example." }, { level: "warn", code: "A9", message: "Bad path." }];
  const url = await proposeAgentFix(gh, "acme/todo", "main", input, findings);
  assert.equal(url, "https://github.com/acme/todo/pull/2");
  assert.equal(seen!.files["AGENTS.md"], TEMPLATES["AGENTS.md.tmpl"]);
  assert.equal(seen!.files[".env.example"], "API_KEY=\n");
  assert.match(seen!.body, /Still needs a person:[\s\S]*A9/);
  assert.equal(seen!.base, "main");
});
