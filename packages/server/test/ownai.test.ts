import test, { after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash, createHmac, randomBytes } from "node:crypto";
import {
  openPglite, migrate, Hub, signUp, createProject, projectsFor, registerClient, checkAuthorize, approve, tokenEndpoint, handleMcp,
  runPlanStartJob, runPlanApplyJob, buildPlanAnswers, activeRun, openTask, planStep, submitTask, serverAiOn, withNextMilestone, NEXT_MILESTONE, handleGithubWebhook,
  milestoneResults, planCheckReport, type GithubApi,
} from "../src/index.js";
import { parsePlan } from "@onplan/core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const { answerPrompt } = (await import(pathToFileURL(path.join(root, "scripts/e2e/plan-answers.mjs")).href)) as { answerPrompt(prompt: string, model: string): string };
const dbs: { close(): Promise<void> }[] = [];
// Any AI call would go through fetch.
const calls: string[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (u: any) => { calls.push(String(u)); throw new Error("no network in tests"); }) as typeof fetch;
after(async () => { globalThis.fetch = realFetch; for (const d of dbs) await d.close(); });

const IDEA = "A command-line tool that counts words in a file.";
const base = "https://pl.test";

async function connected(mcp: { github?: (team: any) => GithubApi; linkRepo?: (userId: string, teamId: string, repo: string) => Promise<void> } = {}) {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const user = await signUp(hub, "ana@example.com", "a long password");
  const { team, token } = await createProject(hub, user.id, "New project");
  const cb = "https://claude.ai/api/mcp/auth_callback";
  const reg: any = await registerClient(hub, { client_name: "Claude", redirect_uris: [cb], token_endpoint_auth_method: "none" });
  const client = reg.json ?? reg;
  const verifier = randomBytes(32).toString("base64url");
  const chk: any = await checkAuthorize(hub, new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: cb, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }));
  const code = new URL(await approve(hub, user.id, team.id, chk.params)).searchParams.get("code")!;
  const access = ((await tokenEndpoint(hub, new URLSearchParams({ grant_type: "authorization_code", client_id: client.client_id, code, redirect_uri: cb, code_verifier: verifier }))).json as any).access_token as string;
  const rpc = async (bearer: string, method: string, params: unknown = {}) => {
    const r = await handleMcp(hub, new Request(`${base}/mcp`, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), { baseUrl: base, ...mcp });
    return ((await r.json()) as any).result;
  };
  const tool = async (name: string, args: unknown = {}) => { const r = await rpc(access, "tools/call", { name, arguments: args }); return { text: r.content[0].text as string, error: !!r.isError, ...r.structuredContent }; };
  return { hub, user, team, token, access, rpc, tool };
}

/** The person accepts everything on the page. */
async function personAnswers(hub: Hub, teamId: string, phase: "intent_answer" | "answer" | "preview_answer") {
  const ask = await buildPlanAnswers(hub, teamId, phase, {});
  const values = Object.fromEntries(ask.errors.flatMap((e) => /^(\w+): no answer yet/.exec(e)?.[1] ?? []).map((id) => [id, phase === "answer" ? "1" : "ok"]));
  await runPlanApplyJob(hub, teamId, { phase, values }, { env: {} });
}

test("onplan's own AI is off unless the operator sets both the key and PLAN_WITH_SERVER_AI", () => {
  assert.equal(serverAiOn({}), false);
  assert.equal(serverAiOn({ ANTHROPIC_API_KEY: "k" }), false);
  assert.equal(serverAiOn({ PLAN_WITH_SERVER_AI: "true" }), false);
  assert.equal(serverAiOn({ ANTHROPIC_API_KEY: "k", PLAN_WITH_SERVER_AI: "false" }), false);
  assert.equal(serverAiOn({ ANTHROPIC_API_KEY: "k", PLAN_WITH_SERVER_AI: "true" }), true);
});

test("a whole plan through MCP tool calls alone reaches the Repo step, with no AI call by onplan", async () => {
  const { hub, team, tool } = await connected();
  let t = await tool("start_plan", { idea: IDEA });
  assert.equal(t.error, false, t.text);
  assert.equal(t.step, "intent");
  const steps: string[] = [];
  for (let i = 0; i < 40; i++) {
    t = await tool("next_task");
    if (t.state === "ready") break;
    if (t.state === "person") { await personAnswers(hub, team.id, (await activeRun(hub.db, team.id))!.phase as "answer"); continue; }
    assert.equal(t.state, "task", t.text);
    assert.match(t.text, /submit_result/);
    if (t.step === "draft") assert.ok(t.slots.length > 10, "the catalog slots to fill are listed");
    const r = await tool("submit_result", { task_id: t.task_id, result: answerPrompt(t.text, "own") });
    assert.equal(r.accepted, true, `${t.step}: ${r.text}`);
    steps.push(t.step);
  }
  assert.equal(t.step, "Repo", t.text);
  assert.equal(t.url, `${base}/p/${team.id}`);
  for (const s of ["intent", "draft", "sort", "revise", "outline", "preview"]) assert.ok(steps.includes(s), `${s} was a task: ${steps}`);
  const run = (await activeRun(hub.db, team.id))!;
  assert.equal(run.phase, "done");
  assert.deepEqual(calls, [], "onplan called nothing");
  assert.equal(Number((await hub.db.query(`select count(*)::int n from llm_usage`))[0].n), 0);
});

test("a bad submit_result names each problem, and nothing moves or is saved", async () => {
  const { hub, team, tool } = await connected();
  const started = await tool("start_plan", { idea: IDEA });
  const saved = async () => JSON.stringify(await hub.db.query(`select * from plan_run_files where team_id = $1 order by run_id, path`, [team.id]));
  const before = await saved();
  const bad = await tool("submit_result", { task_id: started.task_id, result: { playback: { for_whom: "x", problem: "y", flows: [], out_of_scope: [], assumptions: ["one"] }, examples: [] } });
  assert.equal(bad.error, true);
  assert.ok(bad.problems.includes("playback.flows must list the main flows."), bad.text);
  assert.ok(bad.problems.includes("playback.assumptions must list exactly the 3 biggest assumptions."), bad.text);
  assert.equal(await saved(), before, "no file of the plan changed");
  assert.equal((await activeRun(hub.db, team.id))!.phase, "intent");
  const again = await tool("next_task");
  assert.equal(again.task_id, started.task_id);
  assert.match(again.text, /playback\.flows must list the main flows/);
  assert.equal((await tool("submit_result", { task_id: "task_other", result: "{}" })).error, true);
  const good = await tool("submit_result", { task_id: again.task_id, result: answerPrompt(again.text, "own") });
  assert.equal(good.accepted, true, good.text);
  assert.equal(good.state, "person");
});

test("the pasted answer goes through the same checks", async () => {
  const { hub, team } = await connected();
  await runPlanStartJob(hub, team.id, { start: true, idea: IDEA }, { env: {} });
  const s = await planStep(hub, team.id, { env: {} });
  assert.equal(s.state, "task");
  const bad = await submitTask(hub, team.id, s.task!.id, "not json", { env: {} });
  assert.equal(bad.accepted, false);
  assert.match(bad.errors[0], /No JSON object found/);
  const open = (await openTask(hub, team.id))!;
  assert.equal(open.id, s.task!.id);
  assert.match(open.prompt, /No JSON object found/, "the prompt to copy now says what to fix");
  const twice = await Promise.all([1, 2].map(() => submitTask(hub, team.id, open.id, answerPrompt(open.prompt, "own"), { env: {} })));
  assert.deepEqual(twice.map((r) => r.accepted).sort(), [false, true], "one answer is used once");
  assert.equal((await activeRun(hub.db, team.id))!.phase, "intent_answer");
  assert.equal(await openTask(hub, team.id), undefined);
});

test("planning is for a person who signed in: an agent token has no planning tools, and no other project's task can be answered", async () => {
  const { hub, user, token, rpc, access, tool } = await connected();
  const names = (r: any) => r.tools.map((t: any) => t.name);
  assert.ok(names(await rpc(access, "tools/list")).includes("start_plan"));
  assert.ok(!names(await rpc(token, "tools/list")).some((n: string) => ["start_plan", "next_task", "submit_result"].includes(n)));
  assert.equal((await rpc(access, "prompts/list")).prompts[0].title, "Plan with onplan");
  const other = await createProject(hub, user.id, "Other");
  await runPlanStartJob(hub, other.team.id, { start: true, idea: IDEA }, { env: {} });
  const theirs = (await openTask(hub, other.team.id))!;
  assert.equal((await tool("submit_result", { task_id: theirs.id, result: answerPrompt(theirs.prompt, "own") })).error, true);
  assert.equal((await activeRun(hub.db, other.team.id))!.phase, "intent");
});

test("start_plan names the project, never replaces a plan, and moves to a new project when asked", async () => {
  const { hub, user, team, tool } = await connected();
  await tool("start_plan", { idea: IDEA });
  assert.notEqual((await hub.teamById(team.id))!.name, "New project");
  const no = await tool("start_plan", { idea: "A tip calculator" });
  assert.equal(no.error, true);
  assert.match(no.text, /new_project/);
  assert.equal((await projectsFor(hub, user.id)).length, 1);
  const yes = await tool("start_plan", { idea: "A tip calculator", new_project: true });
  assert.equal(yes.error, false, yes.text);
  assert.equal((await projectsFor(hub, user.id)).length, 2);
  assert.notEqual(yes.url, `${base}/p/${team.id}`);
  assert.equal((await tool("next_task")).url, yes.url, "the connection now works on the new project");
});

test("AGENTS.md always says how to build the next milestone, once", () => {
  const once = withNextMilestone("# Rules\n");
  assert.match(once, /^# Rules\n\n## Build the next milestone/);
  assert.equal(withNextMilestone(once), once);
  assert.equal(NEXT_MILESTONE, "Read AGENTS.md and build the next milestone.");
});

const PLAN = "# Todo\n\n## Goal\n\nA list.\n\n## Design\n\n- **S1** Shows the list.\n\n## Milestones\n\n- [ ] **M1** List — owner: agent — delivers: S1 — check: `npm test` — done when: it lists\n- [ ] **M2** Add — owner: agent — delivers: S1 — check: `npm test` — done when: it adds\n\n## Decisions\n\n- **D1** (2026-12-22) Plain Node.\n";

test("progress and drift come from the checks GitHub ran, read by the App with no token", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Todo", "acme/todo");
  await hub.pushPlan(team, PLAN);
  let notes: { level: string; title: string; message: string }[] = [];
  let onMain = true;
  let progress: string | undefined;
  const gh = {
    async getAnnotations() { return notes; },
    async getFile(_r: string, p: string) { return p === "PROGRESS.md" ? progress : undefined; },
    async getRepo() { return { defaultBranch: "main" }; },
    async getBranchHead() { return { sha: "head" }; },
    async compareStatus() { return onMain ? "ahead" : "diverged"; },
  } as unknown as GithubApi;
  const send = async (check: Record<string, unknown>) => {
    const raw = JSON.stringify({ action: "completed", installation: { id: 7 }, repository: { full_name: "acme/todo", default_branch: "main" }, check_run: { id: 1, head_sha: "abc", conclusion: "success", app: { slug: "github-actions" }, pull_requests: [], ...check } });
    const r = await handleGithubWebhook(hub, new Request("http://x/api/github", { method: "POST", body: raw, headers: { "x-github-event": "check_run", "x-hub-signature-256": "sha256=" + createHmac("sha256", "s").update(raw).digest("hex") } }), { secret: "s", baseUrl: base, github: () => gh });
    return (await r.json()) as any;
  };
  const plan = async () => parsePlan((await hub.teamById(team.id))!.planMd);
  notes = [{ level: "notice", title: "onplan milestone checks", message: "M1 pass, M2 fail" }, { level: "failure", title: "M2 failed", message: "1 test failed" }];
  assert.equal((await send({ name: "onplan milestone checks", app: { slug: "someone-else" } })).ignored, "check_run", "only GitHub Actions counts");
  onMain = false;
  assert.ok((await send({ name: "onplan milestone checks" })).ignored);
  assert.equal((await plan()).milestones[0].done, false, "a commit off the default branch ticks nothing");
  onMain = true;
  // Both steps have the same test command, so it passes for a step nobody has built.
  notes = [{ level: "notice", title: "onplan milestone checks", message: "M1 pass, M2 pass" }];
  progress = "| Step | Title | Status | Commit |\n|---|---|---|---|\n| 1 | List | not started | |\n| 2 | Add | not started | |\n";
  assert.equal((await send({ name: "onplan milestone checks" })).milestones, 0);
  assert.deepEqual((await plan()).milestones.map((m) => m.done), [false, false], "nothing is built yet");
  progress = undefined;
  notes = [{ level: "notice", title: "onplan milestone checks", message: "M1 pass, M2 fail" }, { level: "failure", title: "M2 failed", message: "1 test failed" }];
  assert.equal((await send({ name: "onplan milestone checks", conclusion: "failure" })).milestones, 2);
  assert.deepEqual((await plan()).milestones.map((m) => m.done), [true, false]);
  assert.match((await hub.teamById(team.id))!.planMd, /1 test failed/);
  notes = [{ level: "notice", title: "onplan milestone checks", message: "M2 pass" }];
  progress = "| Step | Title | Status | Commit |\n|---|---|---|---|\n| 1 | List | done | |\n| 2 | Add | in progress: done half | |\n";
  await send({ name: "onplan milestone checks" });
  assert.deepEqual((await plan()).milestones.map((m) => m.done), [true, false], "half built is not done");
  progress = progress.replace("in progress: done half", "done");
  await send({ name: "onplan milestone checks" });
  assert.deepEqual((await plan()).milestones.map((m) => m.done), [true, true]);

  notes = [{ level: "notice", title: "onplan plan check", message: "1 problem" }, { level: "warning", title: "files / BUILD_STEPS.md", message: "Step 1: extra.ts: not in the plan" }];
  assert.ok((await send({ name: "onplan plan check" })).ignored, "a fork's run names no pull request");
  assert.equal((await send({ name: "onplan plan check", pull_requests: [{ number: 3 }] })).findings, 1);
});

test("the workflow's notes are read back as written", () => {
  assert.deepEqual(milestoneResults([{ level: "", title: "other", message: "M1 pass" }]), []);
  assert.deepEqual(planCheckReport([{ level: "notice", title: "onplan plan check", message: "ok" }, { level: "warning", title: "files / SPEC.md", message: "R1: a: b" }]), { summary: "ok", findings: [{ check: "files", update: "SPEC.md", where: "R1", text: "a: b" }] });
  assert.equal(planCheckReport([]), undefined);
});

/** The mock todo repo the e2e run uses too: readable only when `readable` says so. */
function todoRepo(readable: (repo: string) => boolean) {
  const files: Record<string, string> = { "package.json": '{"name":"todo","dependencies":{"better-sqlite3":"9"}}', "src/index.ts": "export const todos = [];\n", "README.md": "# Todo\nA todo app." };
  const read = (repo: string) => { if (!readable(repo)) throw new Error(`GitHub 404 for ${repo}`); };
  return {
    async getRepo(repo: string) { read(repo); return { defaultBranch: "main" }; },
    async getRepoSnapshot(repo: string) { read(repo); return { tree: Object.keys(files), files: { "package.json": files["package.json"] }, commits: ["init todo app"] }; },
    async getFile(repo: string, p: string) { read(repo); return files[p]; },
  } as unknown as GithubApi;
}

test("start_plan with a repo reads it first: the survey is a task, the map is checked, and Check plays back what's there now", async () => {
  const linked: string[] = [];
  const { hub, user, team, tool } = await connected({ github: () => todoRepo((r) => r === "acme/app"), linkRepo: async (u, t, r) => { linked.push(`${u} ${t} ${r}`); } });
  let t = await tool("start_plan", { repo: "https://github.com/acme/app", idea: "Add a due date to each todo." });
  assert.equal(t.error, false, t.text);
  assert.equal(t.step, "survey");
  assert.match(t.text, /Next: Read the repo/);
  const saved = (await hub.teamById(team.id))!;
  assert.equal(saved.repo, "acme/app", "the repo is linked to the project");
  assert.deepEqual(linked, [`${user.id} ${team.id} acme/app`], "and the GitHub App is linked as on the Repo step");
  assert.equal(saved.name, "app", "a repo plan is named after its repo");
  t = await tool("next_task");
  assert.match(t.text, /^Task \S+: Read the repo/);
  assert.match(t.text, /\[onplan:survey\]/);
  assert.match(t.text, /===== REPO FILE: src\/index\.ts =====/, "onplan read the picked files from GitHub");
  const map = JSON.parse(answerPrompt(t.text, "own"));
  const bad = await tool("submit_result", { task_id: t.task_id, result: { ...map, features: [{ ...map.features[0], evidence: ["src/todo.ts"] }] } });
  assert.equal(bad.accepted, false);
  assert.ok(bad.problems.some((e: string) => /src\/todo\.ts/.test(e)), bad.text);
  assert.equal((await activeRun(hub.db, team.id))!.phase, "survey", "a map with a path the repo doesn't have moves nothing");
  const ok = await tool("submit_result", { task_id: t.task_id, result: map });
  assert.equal(ok.accepted, true, ok.text);
  t = await tool("next_task");
  assert.equal(t.step, "intent");
  assert.match(t.text, /## REPO_MAP\.md/);
  assert.match(t.text, /in their words\n\nAdd a due date to each todo\./);
  const r = await tool("submit_result", { task_id: t.task_id, result: answerPrompt(t.text, "own") });
  assert.equal(r.accepted, true, r.text);
  assert.equal(r.state, "person");
  const ask = await buildPlanAnswers(hub, team.id, "intent_answer", { F1: "not right" });
  assert.match(ask.text, /## F1 What's there now: Keeps a list of todos\n[\s\S]*?Answer: not right/);
  assert.ok(ask.errors.some((e) => /^E1: no answer yet/.test(e)));
  await runPlanApplyJob(hub, team.id, { phase: "intent_answer", values: { P1: "ok", F1: "not right", E1: "ok", E2: "ok", E3: "ok" } }, { env: {} });
  const run = (await activeRun(hub.db, team.id))!;
  const intent = (await hub.db.query(`select body from plan_run_files where team_id = $1 and run_id = $2 and path = 'plan/INTENT.md'`, [team.id, run.id]))[0].body as string;
  assert.match(intent, /- F1: Keeps a list of todos \(the person says this is not right\)/);
  assert.notEqual(run.phase, "intent_answer");
});

test("start_plan with a repo refuses a bad name, a repo onplan can't read, and another repo on a planned project", async () => {
  const { hub, team, tool } = await connected({ github: () => todoRepo((r) => r === "acme/app") });
  const bad = await tool("start_plan", { repo: "not a repo" });
  assert.equal(bad.error, true);
  assert.equal(bad.reason, "bad_repo");
  assert.match(bad.text, /owner\/name/);
  const none = await tool("start_plan", { repo: "acme/secret" });
  assert.equal(none.error, true);
  assert.equal(none.reason, "no_access");
  assert.match(none.text, /can't read acme\/secret[\s\S]*Repo step/);
  assert.equal((await hub.teamById(team.id))!.repo, null, "a repo onplan can't read is not left linked");
  assert.equal(await activeRun(hub.db, team.id), undefined, "and nothing was started");
  const empty = await tool("start_plan", {});
  assert.equal(empty.reason, "no_idea");
  await hub.setRepo(team.id, "acme/app");
  const other = await tool("start_plan", { repo: "acme/other", idea: "x" });
  assert.equal(other.reason, "other_repo");
  assert.match(other.text, /already uses acme\/app[\s\S]*new_project/);
});
