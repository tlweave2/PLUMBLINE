// Planning with the person's own AI: once through the MCP tools and once by copy and paste, on a server that runs no AI.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { answerPrompt } from "./plan-answers.mjs";

const B = process.env.E2E_BASE ?? "http://localhost:3113";
const MOCK = "http://localhost:3222";
let cookie = "";
const must = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } console.log("ok  ", m); };
const form = (o) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
const req = async (path, o = {}) => {
  const r = await fetch(B + path, { redirect: "manual", ...o, headers: { origin: B, cookie, ...(o.headers ?? {}) } });
  for (const c of r.headers.getSetCookie()) {
    const kv = c.split(";")[0];
    cookie = [...cookie.split("; ").filter((x) => x && x.split("=")[0] !== kv.split("=")[0]), ...(kv.endsWith("=") ? [] : [kv])].join("; ");
  }
  return r;
};
const plain = (html) => html.replace(/<!-- -->/g, "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const page = async (path) => plain(await (await req(path)).text());
const said = (r) => decodeURIComponent(r.headers.get("location") ?? "").replace(/\+/g, " ");
const seen = async () => (await (await fetch(`${MOCK}/__seen`)).json()).length;
const aiCallsBefore = await seen();

/** What the browser sends for a step nobody changed. */
const untouched = (html) => Object.fromEntries([...html.matchAll(/<input[^>]*>/g)].map(([t]) => [/name="([^"]+)"/.exec(t)?.[1], /value="([^"]*)"/.exec(t)?.[1], t]).filter(([n, , t]) => /^(intent|answer|preview)_/.test(n ?? "") && (t.includes('type="hidden"') || t.includes("checked"))).map(([n, v]) => [n, v]));
/** The person's part: accept what is on the page, and wait until onplan has put it in the plan. */
async function personAnswers(path) {
  const html = await page(path);
  const step = html.includes("Is this what you're building?") ? "intent-answer" : html.includes("A first look") ? "preview-answer" : /Set \d+: /.test(html) ? "answer" : undefined;
  must(step, `the page asks the person something (${step})`);
  const r = await req(`/api/projects/${path.split("/")[2]}/plan-step`, form({ step, has_sensitive: "1", confirm_sensitive: "1", ...untouched(html) }));
  must(said(r).includes("Working"), `${step} is sent`);
  for (let i = 0; i < 150; i++) {
    const s = await (await req(`/api/projects/${path.split("/")[2]}/status`)).json();
    if (!["queued", "running"].includes(s.job?.status)) return must(s.job?.status === "done", `${step} is in the plan`);
    await new Promise((x) => setTimeout(x, 120));
  }
  must(false, "the answers were never put in the plan");
}

// --- connect, the way Claude does, before there is any project
await req("/api/auth/signup", form({ email: `own${Date.now()}@example.com`, password: "a long password", next: "/dashboard" }));
const cb = "https://claude.ai/api/mcp/auth_callback";
const client = await (await fetch(`${B}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [cb] }) })).json();
const verifier = randomBytes(32).toString("base64url");
const consent = await page("/oauth/authorize?" + new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: cb, state: "s", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }));
must(consent.includes("A new project") && consent.includes("write its plan with you"), "someone with no project can connect: the consent screen offers a new one and says it can plan");
const allowed = await req("/oauth/authorize", form({ blob: /name=blob value="([^"]+)"/.exec(consent)[1], team_id: "new", decision: "allow" }));
const token = await (await fetch(`${B}/oauth/token`, form({ grant_type: "authorization_code", client_id: client.client_id, code: new URL(allowed.headers.get("location")).searchParams.get("code"), redirect_uri: cb, code_verifier: verifier }))).json();
const connect = async (t) => { const c = new Client({ name: "ai", version: "1" }); await c.connect(new StreamableHTTPClientTransport(new URL(`${B}/mcp`), { requestInit: { headers: { authorization: `Bearer ${t}` } } })); return c; };
const ai = await connect(token.access_token);
const tool = async (name, args = {}) => { const r = await ai.callTool({ name, arguments: args }); return { text: r.content[0].text, error: !!r.isError, ...r.structuredContent }; };
const names = (await ai.listTools()).tools.map((t) => t.name);
must(["start_plan", "next_task", "submit_result"].every((n) => names.includes(n)), "a signed-in connection has the planning tools");
const prompt = await ai.getPrompt({ name: "plan_with_onplan", arguments: { idea: "Counts words" } });
must((await ai.listPrompts()).prompts[0].title === "Plan with onplan" && /next_task[\s\S]*submit_result/.test(prompt.messages[0].content.text), "the Plan with onplan prompt drives the loop");

// --- a whole plan through the tools
let t = await tool("next_task");
must(t.error && t.text.includes("start_plan"), "next_task before there is a plan says to start one");
t = await tool("start_plan", { idea: "A command-line tool that counts words in a file." });
must(!t.error && t.state === "task" && t.step === "intent" && t.project === "Command-line tool that counts words", "start_plan names the project from the idea and gives the first step");
const path = new URL(t.url).pathname;
must((await page(path)).includes("Plan with any AI"), "the project page shows the same step");
let bad = await tool("submit_result", { task_id: t.task_id, result: "Sure! Here is the plan." });
must(bad.error && bad.accepted === false && bad.text.includes("No JSON object found"), "an answer that isn't JSON is refused, and says so");
bad = await tool("submit_result", { task_id: t.task_id, result: { playback: { for_whom: "", problem: "x", flows: ["a"], out_of_scope: [], assumptions: [] }, examples: [] } });
must(bad.error && bad.problems.length >= 2 && bad.problems.some((e) => /example/i.test(e)), "an incomplete answer gets each problem by name: " + bad.problems[0]);
t = await tool("next_task");
must(t.task_id === bad.task_id && t.step === "intent" && t.text.includes(bad.problems[0]) && t.problems.length === bad.problems.length, "a refused answer moves nothing: next_task gives the same task, with the problems");

const steps = [];
for (let i = 0; ; i++) {
  if (i > 40) must(false, "the plan never finished");
  t = await tool("next_task");
  if (t.state === "ready") break;
  if (t.state === "person") { must(t.url.endsWith(path) && /Don't answer for them/.test(t.text), `it's the person's turn: ${t.step}`); await personAnswers(path); continue; }
  must(t.state === "task", `next_task gives the ${t.step} step`);
  const good = answerPrompt(t.text, "own");
  if (t.step === "draft") {
    must(t.slots.length > 10 && t.text.includes(t.slots[0]), `the draft step lists its ${t.slots.length} catalog slots`);
    const d = JSON.parse(good);
    const lost = await tool("submit_result", { task_id: t.task_id, result: { ...d, catalog: d.catalog.filter((c) => c.id !== t.slots[0]) } });
    must(lost.error && lost.text.includes(`no entry: ${t.slots[0]}`), "a draft with an empty catalog slot is refused by name");
    const blank = await tool("submit_result", { task_id: t.task_id, result: { ...d, spec_md: d.spec_md.replace("A command-line tool that counts words in a file.\n", "") } });
    must(blank.error && /"Purpose" is empty/.test(blank.text), "a draft with a blank section is refused: " + blank.problems[0]);
    must((await tool("next_task")).task_id === t.task_id, "the plan is still at the draft");
  }
  if (t.step === "revise") {
    const lost = await tool("submit_result", { task_id: t.task_id, result: {} });
    must(lost.error && lost.problems.length > 0, "an empty revise is refused: " + lost.problems[0]);
  }
  // A building detail the AI wrongly gives to the person.
  const sorted = t.step === "sort" ? JSON.parse(good) : undefined;
  sorted?.choices.push({ item_ids: sorted.choices[0].item_ids, question: "Which test framework runs the tests?", steps: [1], audience: "user", topic: "other", kind: "person", options: [{ label: "node:test", decision: "Use node:test.", changes: "Built in." }, { label: "Vitest", decision: "Use Vitest.", changes: "Extra dependency." }], recommended: 0, reason: "No new dependency." });
  const r = await tool("submit_result", { task_id: t.task_id, result: sorted ?? good });
  must(!r.error && r.accepted, `${t.step} is accepted`);
  steps.push(t.step);
  if (steps.length === 1) must((await tool("submit_result", { task_id: t.task_id, result: good })).text.includes("already finished"), "the same answer sent twice is not used twice");
}
must(["intent", "draft", "sort", "revise", "outline", "preview"].every((s) => steps.includes(s)), "every step went through the person's AI: " + steps.join(", "));
must(t.step === "Repo" && t.url.endsWith(path), "next_task says the plan is ready for the Repo step");
const ready = await page(path);
must(ready.includes("The plan is ready") && ready.includes("Where should the code live?"), "a plan made only through the MCP tools reaches the Repo step");
must(/Use node:test\.[^\n]*Decided by onplan/.test(ready), "a builder question was settled, not asked");
must(!ready.includes("AI spend") && !ready.includes("Models:") && !(await page(`${path}/settings`)).includes("AI spend"), "with onplan's AI off, no page talks about AI spend");
must((await (await req(`/api/projects/${path.split("/")[2]}/status`)).json()).spent === null, "and neither does the status route");
t = await tool("start_plan", { idea: "A tip calculator for waiters" });
must(t.error && t.text.includes("already has a plan") && t.text.includes("new_project"), "start_plan never replaces a plan by itself");
t = await tool("start_plan", { idea: "A tip calculator for waiters", new_project: true });
must(!t.error && t.project === "Tip calculator for waiters" && new URL(t.url).pathname !== path && (await tool("next_task")).url === t.url, "asked for another, it makes a new project and this connection moves to it");

// --- plan changes to a repo that already exists: onplan reads it first
t = await tool("start_plan", { repo: "not a repo", new_project: true });
must(t.error && t.reason === "bad_repo", "start_plan refuses something that isn't a repo, and starts nothing");
t = await tool("start_plan", { repo: "https://github.com/acme/app2", idea: "Add a due date to each todo.", new_project: true });
must(!t.error && t.step === "survey" && t.project === "app2" && /Read the repo/.test(t.text), "start_plan with a repo makes a project named after it and starts by reading it: " + t.text.slice(0, 120));
const repoPath = new URL(t.url).pathname;
t = await tool("next_task");
must(t.step === "survey" && t.text.includes("===== REPO FILE: package.json =====") && t.text.includes("## Test files (names only)"), "the survey task has the files onplan read from GitHub");
const mapped = JSON.parse(answerPrompt(t.text, "own"));
bad = await tool("submit_result", { task_id: t.task_id, result: { ...mapped, commands: { ...mapped.commands, test: { command: "npm test", evidence: "package.json" } } } });
must(bad.error && bad.problems.some((e) => /npm test/.test(e)), "a repo map with a command the repo doesn't have is refused: " + bad.problems[0]);
must((await tool("submit_result", { task_id: t.task_id, result: mapped })).accepted, "the checked repo map is accepted");
for (let i = 0; ; i++) {
  if (i > 40) must(false, "the repo plan never finished");
  t = await tool("next_task");
  if (t.state === "ready") break;
  if (t.state === "person") {
    const check = await page(repoPath);
    if (check.includes("Is this what you're building?")) {
      must(check.includes("What's there now") && check.includes("Keeps a list of todos") && check.includes("Not right") && check.includes("Add a due date to each todo."), "Check shows what's there now, each with a Not right box, and what the person wants next");
      must(!check.includes("Not checked against GitHub"), "the map was checked against GitHub's file list");
    }
    await personAnswers(repoPath);
    continue;
  }
  if (t.step === "draft" || t.step === "import") must(t.text.includes("## This plan is for an existing repo") && t.text.includes('"Add a test command"'), "the draft gets the repo map and the repo rules, with no test command so Step 1 adds one");
  const sub = await tool("submit_result", { task_id: t.task_id, result: answerPrompt(t.text, "own") });
  must(!sub.error && sub.accepted, `repo plan: ${t.step} is accepted` + (sub.error ? `: ${sub.text.slice(0, 300)}` : ""));
}
must((await page(repoPath)).includes("The plan is ready"), "a plan for an existing repo reaches the Repo step");
await ai.close();

// --- an agent token is for a project, not a person: no planning with it
const made = await req("/api/projects", form({ name: "Token only" }));
const agentToken = decodeURIComponent(/plm_flash=([^;]+)/.exec(cookie)[1]).split(".")[1];
must(made.status === 303 && agentToken.startsWith("plm_"), "a project made through the API still gets an agent token");
const agent = await connect(agentToken);
must(!(await agent.listTools()).tools.some((x) => ["start_plan", "next_task", "submit_result"].includes(x.name)), "a pasted agent token gets no planning tools");
await agent.close();

// --- no connector: copy the prompt, paste the answer. Signed in with GitHub, so the Repo step can be done too.
cookie = "";
const gh = await req("/api/auth/github");
await req(`/api/auth/github/callback?code=abc&state=${new URL(gh.headers.get("location")).searchParams.get("state")}`);
const created = await req("/api/new", form({ idea: "A command-line tool that counts words in a file." }));
const mine = new URL(created.headers.get("location")).pathname;
must(/^\/p\/t_/.test(mine) && !cookie.includes("plm_flash"), "New project works with no key on the server, and hands out no token");
const id = mine.split("/")[2];
const onPage = async () => { const h = await page(mine); return { h, prompt: /<pre id="ai-prompt">([\s\S]*?)<\/pre>/.exec(h)?.[1], task: /name="task_id" value="([^"]+)"/.exec(h)?.[1] }; };
const paste = (task_id, result) => req(`/api/projects/${id}/plan-step`, form({ step: "paste", task_id, result }));
let now = await onPage();
must(now.h.includes("Plan with any AI") && now.h.includes("Copy the prompt") && now.prompt.startsWith("[onplan:intent]") && now.h.includes(`${B}/mcp`), "the page has the step's full prompt to copy, a box for the answer, and the connector address");
must(said(await paste(now.task, "")).includes("Paste your AI's whole answer first"), "an empty box says what is missing");
let r = await paste(now.task, '{"playback": {}}');
must(said(r).includes("err=") && said(r).includes("wasn't accepted"), "a bad pasted answer is refused: " + said(r).slice(0, 140));
const again = await onPage();
must(again.task === now.task && again.h.includes("the plan hasn't moved") && again.prompt.includes("Your previous answer had these problems"), "the plan stays put, the page lists the problems and the prompt now asks to fix them");
for (let i = 0; ; i++) {
  if (i > 40) must(false, "the pasted plan never finished");
  now = await onPage();
  if (now.h.includes("The plan is ready")) break;
  if (!now.task) { await personAnswers(mine); continue; }
  r = await paste(now.task, "Here you go:\n```json\n" + answerPrompt(now.prompt, "own-paste") + "\n```");
  must(said(r).includes("Accepted"), `pasted ${/\[onplan:(\w+)\]/.exec(now.prompt)[1]} answer is accepted`);
}
must((await seen()) === aiCallsBefore, "onplan made no AI call for either plan");

// --- the Repo and Build steps, with no token anywhere
r = await req(`/api/projects/${id}/plan-step`, form({ step: "create-repo", name: "own-ai", stop_hook: "1" }));
must(said(r).includes("The plan is saved in octo-e2e/own-ai and locked."), "the plan is saved in a new repo: " + said(r));
const build = await page(mine);
must(/aria-current="step"[^>]*>Build/.test(build) && build.includes("Read AGENTS.md and build the next milestone."), "the Build step says what to tell any agent");
must(!/plm_|Bearer|agent token|claude mcp add|ONPLAN_TOKEN/i.test(build) && !cookie.includes("plm_flash"), "the Build step shows no token and asks for none");
const settings = await page(`${mine}/settings`);
must(settings.indexOf("Create a new agent token") > settings.indexOf('id="advanced"') && settings.includes('id="advanced"'), "agent tokens are only under Settings, Advanced");
const writes = (await (await fetch(`${MOCK}/__writes`)).json()).filter((w) => w.url.includes("octo-e2e/own-ai"));
must(!writes.some((w) => w.url.includes("/actions/secrets")), "no secret is put in the repo");
const files = JSON.parse(writes.find((w) => w.url.endsWith("/git/trees")).body).tree;
must(files.find((f) => f.path === "AGENTS.md").content.includes("## Build the next milestone") && !files.find((f) => f.path === ".github/workflows/onplan.yml").content.includes("ONPLAN_TOKEN"), "AGENTS.md says how to build the next milestone, and the workflow uses no token");

const github = async (event, payload) => {
  const body = JSON.stringify({ installation: { id: 9 }, repository: { full_name: "octo-e2e/own-ai", default_branch: "main" }, ...payload });
  return (await fetch(`${B}/api/github`, { method: "POST", headers: { "x-github-event": event, "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(body).digest("hex") }, body })).json();
};
const check = (checkId, name, extra) => github("check_run", { action: "completed", check_run: { id: checkId, name, head_sha: "first2", conclusion: "success", app: { slug: "github-actions" }, pull_requests: [], ...extra } });
must((await check(77, "onplan milestone checks")).milestones === 1, "the App reads the milestone checks GitHub ran");
must((await check(78, "onplan plan check", { conclusion: "failure", pull_requests: [{ number: 1 }] })).planCheck, "and the plan check of a pull request");
const after = await page(mine);
must(after.includes("last result: pass") && after.includes("src/extra.ts is not in the plan"), "progress and drift show on the project page");
must((await seen()) === aiCallsBefore, "still no AI call by onplan");
console.log("\nOWN AI PASSED");
process.exit(0);
