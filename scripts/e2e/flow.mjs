import { createHash, createHmac, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { PLAN } from "./plan.mjs";
import { answerPrompt } from "./plan-answers.mjs";
const B = process.env.E2E_BASE ?? "http://localhost:3113"; let cookie = ""; const log = (...a) => console.log(...a);
const must = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } log("ok  ", m); };
const req = async (path, o = {}) => { const r = await fetch(B + path, { redirect: "manual", ...o, headers: { origin: B, cookie, ...(o.headers ?? {}) } }); const sc = r.headers.getSetCookie?.() ?? []; for (const c of sc) { const kv = c.split(";")[0]; if (kv.endsWith("=")) continue; cookie = [...cookie.split("; ").filter((c) => c && c.split("=")[0] !== kv.split("=")[0]), kv].join("; "); } return r; };
/** The agent token in the one-time cookie, which holds "<project id>.<token>". */
const newToken = () => decodeURIComponent((cookie.match(/plm_flash=([^;]+)/) ?? [])[1] ?? "").split(".")[1] ?? "";
const form = (o) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** onplan runs no AI: when the page gives a step to the person's AI, paste what a good AI answers. */
const pasteTask = async (path, html) => {
  const task = /name="task_id" value="([^"]+)"/.exec(html)?.[1];
  const prompt = /<pre id="ai-prompt">([\s\S]*?)<\/pre>/.exec(html)?.[1];
  if (!task || !prompt) return false;
  const r = await req(`/api/projects/${path.split("/")[2].split("?")[0]}/plan-step`, form({ step: "paste", task_id: task, result: answerPrompt(decode(prompt), "own") }));
  if (!decodeURIComponent(r.headers.get("location") ?? "").includes("Accepted")) { console.error("FAIL: the pasted answer was refused:", decodeURIComponent(r.headers.get("location") ?? "").slice(0, 400)); process.exit(1); }
  return true;
};
const waitPage = async (path, text, label) => {
  const end = Date.now() + 30000;
  let html = "";
  for (;;) {
    html = await (await req(path)).text();
    if (html.includes(text)) return html;
    if (await pasteTask(path, html)) continue;
    if (Date.now() > end) { console.error("FAIL:", label, "(never saw: " + text + ")"); const ps = [...html.matchAll(/<p[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]).filter((s) => /working|error|saved|choice|started|already|failed|draft/i.test(s)); console.error("page says:", ps.slice(0, 10).join(" | ")); process.exit(1); }
    await new Promise((r) => setTimeout(r, 120));
  }
};
/** The page once no job is running and it asks something, or the plan is done. */
const waitStep = async (path) => { for (let i = 0; i < 250; i++) { const h = await (await req(path)).text(); if (!h.includes("This can take a few minutes") && /The plan is ready|Set \d+:|A first look/.test(h)) return h; if (await pasteTask(path, h)) continue; await new Promise((r) => setTimeout(r, 120)); } const last = await (await req(path)).text(); console.error("FAIL: no next step at", path, "\n" + last.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900)); process.exit(1); };
/** What a browser sends when nothing on the step is changed: hidden fields and picked options. */
const allOk = (html) => Object.fromEntries([...html.matchAll(/<input[^>]*>/g)].map(([t]) => [/name="([^"]+)"/.exec(t)?.[1], /value="([^"]*)"/.exec(t)?.[1], t]).filter(([n, , t]) => /^(answer|preview)_/.test(n ?? "") && (t.includes('type="hidden"') || t.includes("checked"))).map(([n, v]) => [n, v]));

// --- sign up, create project with AI plan from description + repo
let r = await req("/api/auth/signup", form({ email: `tim${Date.now()}@example.com`, password: "a long password", next: "/dashboard" }));
must(r.status === 303 && cookie.includes("plm_session"), "sign up sets a session");
r = await req("/api/projects", form({ name: "Todo App", repo: "acme/app", description: "A todo app for students", generate: "1", from_repo: "1" }));
must(r.headers.get("location").endsWith("/new?repo=acme%2Fapp") && cookie.includes("plm_idea="), "asking /api/projects for a plan goes to New project with the repo and description carried over");
must((await (await req("/new?repo=acme%2Fapp")).text()).includes("A todo app for students"), "New project shows the carried description");
r = await req("/api/projects", form({ name: "Todo App", repo: "acme/app" }));
const manage = r.headers.get("location"); must(manage.includes("/p/t_"), "project created: " + manage);
const teamId = manage.match(/p\/(t_[^?]+)/)[1];
const token0 = newToken();
await req(`/api/projects/${teamId}/plan`, form({ plan: PLAN }));
const html = await waitPage(`/p/${teamId}`, "Persistence", "a project with a plan and no planner run goes straight to Build");
must(/aria-current="step"[^>]*>Build/.test(html) && html.includes("Your first build") && html.includes("Read AGENTS.md and build the next milestone.") && html.includes("git clone http://localhost:3222/acme/app.git") && !html.includes(token0) && !html.includes("Bearer"), "Build view says what to tell any agent, with the clone and no token");
must((await req(`/dashboard/${teamId}?msg=hi`)).headers.get("location").endsWith(`/p/${teamId}?msg=hi`), "the old project address goes to the new page");
const token = newToken();
must(token.startsWith("plm_") && (await (await req(`/p/${teamId}/settings`)).text()).includes(token), "Settings shows the one-time agent token");
must((await req("/p/t_other", {})).status === 404 && (await req("/p/t_other/settings", {})).status === 404, "someone else's project id is a 404");
must((await fetch(B + `/api/projects/${teamId}/plan`, { ...form({ plan: "x" }), headers: { origin: "http://evil.example.com", cookie, "content-type": "application/x-www-form-urlencoded" } })).status === 403, "cross-site form post is refused");

// --- Claude custom connector flow
r = await fetch(B + "/mcp", { method: "POST", body: "{}" });
const ch = r.headers.get("www-authenticate"); must(r.status === 401 && ch.includes("/.well-known/oauth-protected-resource"), "unauthenticated /mcp -> 401 with resource_metadata challenge");
const prm = await (await fetch(ch.match(/resource_metadata="([^"]+)"/)[1])).json(); must(prm.resource === B + "/mcp", "protected-resource metadata");
const asm = await (await fetch(prm.authorization_servers[0] + "/.well-known/oauth-authorization-server")).json(); must(asm.code_challenge_methods_supported[0] === "S256", "authorization-server metadata");
const cb = "https://claude.ai/api/mcp/auth_callback";
const reg = await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [cb], token_endpoint_auth_method: "none" }) })).json(); must(reg.client_id, "dynamic client registration");
const verifier = randomBytes(32).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url");
const qs = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: cb, state: "st8", code_challenge: challenge, code_challenge_method: "S256" });
const anon = await fetch(asm.authorization_endpoint + "?" + qs, { redirect: "manual" }); must(anon.status === 303 && anon.headers.get("location").includes("/login?next="), "authorize while logged out -> login");
const consent = await (await req("/oauth/authorize?" + qs)).text(); must(consent.includes("Connect Claude") && consent.includes("Todo App"), "consent screen lists the user's projects");
const blob = consent.match(/name=blob value="([^"]+)"/)[1].replace(/&amp;/g, "&");
const allow = await req("/oauth/authorize", form({ blob, team_id: teamId, decision: "allow" })); const loc = new URL(allow.headers.get("location"));
must(allow.status === 302 && loc.origin + loc.pathname === cb && loc.searchParams.get("state") === "st8", "approve redirects to Claude's callback with code+state");
const tok = await (await fetch(asm.token_endpoint, form({ grant_type: "authorization_code", client_id: reg.client_id, code: loc.searchParams.get("code"), redirect_uri: cb, code_verifier: verifier }))).json(); must(tok.access_token?.startsWith("plmat_") && tok.refresh_token, "token exchange with PKCE");

// --- real MCP client using the OAuth token
const connect = async (t, who) => { const c = new Client({ name: who, version: "1" }); await c.connect(new StreamableHTTPClientTransport(new URL(B + "/mcp"), { requestInit: { headers: { authorization: `Bearer ${t}` } } })); return c; };
const claude = await connect(tok.access_token, "claude"); const code = await connect(token, "claude-code");
must((await claude.listTools()).tools.map((t) => t.name).sort().join() === "get_plan,log_change,next_task,raise_question,report_check,start_plan,submit_result", "connector sees the plan tools and the planning tools");
const gp = await claude.callTool({ name: "get_plan", arguments: {} }); must(gp.content[0].text.includes("Todo App: 0/2") && !gp.content[0].text.includes("Plan health"), "get_plan returns the plan (complete plan, so no health gaps listed)");
await code.callTool({ name: "log_change", arguments: { summary: "started persistence", milestone: "M2", author: "claude-code", files: ["src/db.ts"] } });
const ref = await (await fetch(asm.token_endpoint, form({ grant_type: "refresh_token", client_id: reg.client_id, refresh_token: tok.refresh_token }))).json(); must(ref.access_token && ref.access_token !== tok.access_token, "refresh token rotation");

// --- merge -> logged under the milestone its title names; a merge never ticks a milestone
const pay = JSON.stringify({ action: "closed", installation: { id: 42 }, repository: { full_name: "acme/app" }, pull_request: { number: 6, merged: true, user: { type: "User" }, base: { ref: "main" }, head: { sha: "abc" } } });
const wh = await fetch(B + "/api/github", { method: "POST", headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(pay).digest("hex") }, body: pay });
const whj = await wh.json(); must(whj.merged && whj.logged, "merge webhook logged the PR: " + JSON.stringify(whj));
const gp2 = await claude.callTool({ name: "get_plan", arguments: {} }); must(gp2.content[0].text.includes("0/2 milestones") && gp2.content[0].text.includes("Merged PR #6") && gp2.content[0].text.includes("started persistence") && gp2.content[0].text.includes("Next:"), "agents see the merged PR and the log in get_plan, and the next check");

// --- delete
r = await req(`/api/projects/${teamId}/delete`, form({ confirm: "wrong" })); must(decodeURIComponent(r.headers.get("location")).includes("exactly"), "delete needs the project name typed");
r = await req(`/api/projects/${teamId}/delete`, form({ confirm: "Todo App" })); must(decodeURIComponent(r.headers.get("location")).includes("was deleted"), "owner deletes the project");
must((await fetch(B + "/mcp", { method: "POST", headers: { authorization: `Bearer ${tok.access_token}`, "content-type": "application/json" }, body: "{}" })).status === 401, "connector access died with the project");

// --- home, help and the idea carried through sign-up
cookie = "";
const homePage = await (await req("/")).text(); must(homePage.includes("What are you building, and for whom?") && !homePage.includes("/demo"), "home is one idea box");
must((await req("/help")).status === 200 && (await (await req("/help")).text()).includes("What is a milestone check?"), "/help loads without signing in");
r = await req("/api/start", form({ idea: "A chess clock for schools" }));
must(r.headers.get("location").endsWith("/login?mode=signup&next=/start") && /plm_idea=[^;]+; Path=\/; HttpOnly/.test(r.headers.get("set-cookie")), "Start while signed out keeps the idea and goes to sign-up");
r = await req("/api/start", form({ idea: "x".repeat(2049) })); must(decodeURIComponent(r.headers.get("location")).includes("too long"), "an idea too long to carry is refused with a reason");
r = await req("/api/auth/signup", form({ email: `idea${Date.now()}@example.com`, password: "a long password", next: "/start" })); must(r.headers.get("location").endsWith("/start"), "sign-up continues with the idea");
r = await req("/start"); const carried = new URL(r.headers.get("location")).pathname; must(/^\/p\/t_/.test(carried) && /plm_idea=;.*Max-Age=0/.test(r.headers.get("set-cookie")), "after sign-up the project is made without a second Start, and the idea cookie is cleared");
await waitPage(carried, "Is this what you're building?", "and its plan starts by itself");
cookie = cookie.split("; ").filter((c) => !c.startsWith("plm_idea=")).join("; ");
must((await req("/start")).headers.get("location").endsWith("/new"), "opening /start again makes no second project");
r = await req("/api/start", form({ idea: "An egg timer for campers" })); const oneP = new URL(r.headers.get("location")).pathname; must(/^\/p\/t_/.test(oneP), "signed in, one press of Start on the home page makes the project");
must((await waitPage(oneP, "Is this what you're building?", "and starts its plan")).includes("Egg timer for campers"), "named from the idea");
must(decodeURIComponent((await req("/api/start", form({ idea: " " }))).headers.get("location")).includes("Say what you're building"), "Start with an empty box says what is missing");
must((await fetch(B + "/api/start", { ...form({ idea: "x" }), redirect: "manual", headers: { origin: "http://evil.example.com", cookie, "content-type": "application/x-www-form-urlencoded" } })).status === 403, "another site can't press Start for you");
r = await req("/new"); const ideaPage = await r.text();
must(ideaPage.includes("3. Hand it to your agent"), "first-run cards show to a new person");
await req("/api/intro", form({})); must(!(await (await req("/new")).text()).includes("3. Hand it to your agent"), "Got it hides the cards for good");
r = await req("/api/new", form({ idea: "A chess clock for schools" })); const ideaProject = new URL(r.headers.get("location")).pathname; must(/^\/p\/t_/.test(ideaProject), "Start makes the project and opens its page");
must((await waitPage(ideaProject, "Is this what you're building?", "the planner starts by itself")).includes("Chess clock for schools"), "the project is named from the idea");
must((await req(ideaProject.replace("/p/", "/dashboard/") + "/plan?msg=hi")).headers.get("location").endsWith(ideaProject + "?msg=hi"), "the old plan address goes to the new page");

// --- GitHub sign-in, quick start, demo, digest, agent files
cookie = "";
r = await req("/api/auth/github?next=/dashboard"); const gl = r.headers.get("location");
must(r.status === 303 && gl.startsWith("http://localhost:3222/login/oauth/authorize?client_id=Iv1.e2e") && cookie.includes("plm_gh="), "Continue with GitHub redirects to GitHub with a state cookie");
const gstate = new URL(gl).searchParams.get("state");
r = await req("/api/auth/github/callback?code=abc&state=forged"); must(r.headers.get("location").includes("/login?error="), "forged state is refused");
cookie = ""; r = await req("/api/auth/github"); const gl2 = r.headers.get("location"); const gs2 = new URL(gl2).searchParams.get("state");
r = await req(`/api/auth/github/callback?code=abc&state=${gs2}`); must(r.status === 303 && r.headers.get("location").endsWith("/dashboard") && cookie.includes("plm_session"), "GitHub callback signs the user in");
const newPage = await (await req("/new")).text();
must(newPage.includes("octo-e2e") && newPage.includes("acme/app2") && newPage.includes("Start from an existing repo instead"), "New project shows the GitHub login and their repos to pick from");
r = await req("/api/projects", form({ repo: "acme/app2" })); const qs2 = decodeURIComponent(r.headers.get("location"));
must(qs2.includes("/p/t_"), "a repo alone makes a project: " + qs2);
const qid = qs2.match(/p\/(t_[^?]+)/)[1];
const qtoken = newToken();
let qpage = await (await req(`/p/${qid}`)).text();
must(qpage.includes("Start a plan"), "a project without a plan starts at the idea");
let qset = await (await req(`/p/${qid}/settings`)).text();
must(qset.includes("App installed on this repo"), "a new project finds the App's installation without waiting for a webhook");
must(qset.includes("No plan yet"), "settings of a project without a plan say so and link to the planner");
must(qset.includes(".cursor/mcp.json") && qset.includes(".vscode/mcp.json") && qset.includes("sync-agents"), "settings have per-agent setup (Cursor, Copilot, Codex)");
must((await fetch(B + "/api/plan", { method: "PUT", body: PLAN, headers: { authorization: `Bearer ${qtoken}`, "content-type": "text/markdown" } })).ok, "an agent token can push a plan");
qpage = await (await req(`/p/${qid}`)).text();
must(qpage.includes("Persistence") && qpage.includes("not built"), "Build view shows which Design items are built and not built");
must((await (await req(`/p/${qid}?plan=new`)).text()).includes("Start a plan"), "a project with a plan can be planned again");

r = await req(`/api/projects/${qid}/repo`, form({ repo: "acme/agents" }));
const granted = JSON.stringify({ action: "added", installation: { id: 9 }, repositories_added: [{ full_name: "acme/agents" }] });
must((await fetch(B + "/api/github", { method: "POST", headers: { "x-github-event": "installation_repositories", "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(granted).digest("hex") }, body: granted })).ok, "giving the App a repo links it to the project");
const parseW = (w) => ({ ...w, body: typeof w.body === "string" && w.body ? (() => { try { return JSON.parse(w.body); } catch { return w.body; } })() : w.body });

// --- planning workflow: planner engine on the website (intake + image, topic default, screens, change decision)
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const pngSha = createHash("sha256").update(png).digest("hex");
const startForm = new FormData();
for (const [k, v] of Object.entries({
  step: "start",
  idea: "A web app that counts words in a file.",
  users_who: "Writers", users_how_many: "20", users_technical: "low",
  must_have: "Count words", must_not_have: "Login",
  stack_language: "you choose", stack_framework: "you choose", stack_database: "Postgres",
  hosting: "Coolify", budget_hosting: "$5", budget_ai: "$0",
  look_references: "like Notion",
})) startForm.set(k, v);
startForm.set("images", new Blob([png], { type: "image/png" }), "sketch.png");
r = await req(`/api/projects/${qid}/plan-step`, { method: "POST", body: startForm });
must(decodeURIComponent(r.headers.get("location") ?? "").includes("Give the first step to your AI"), "plan started with intake and an image; the first step is for the person's AI");
let planPage = await waitPage(`/p/${qid}`, "Is this what you're building?", "plan run stops at intent_answer");
const words = planPage.replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
must(words.includes("(which is my guess), when a file has any") && words.includes("<code>stdout</code>") && !/DEC-\d|R1–R12/.test(words), "Check fixes punctuation, shows code as code and hides internal ids");
must(words.replaceAll("&#x27;", "'").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").includes("'Drink\u2423\u2423water' and 'Drink water'"), "a double space can be told from a single one");
must(planPage.includes("Looks right") && !planPage.includes("AI spend") && !planPage.includes("Models: drafter"), "Check step shows its button, and no models or spend: onplan runs no AI");
const anonUpload = await fetch(`${B}/api/projects/${qid}/uploads/${pngSha}`);
must(anonUpload.status === 401, "upload is not served to anonymous visitors");
const memberUpload = await req(`/api/projects/${qid}/uploads/${pngSha}`);
must(memberUpload.status === 200 && memberUpload.headers.get("content-type") === "image/png" && memberUpload.headers.get("x-content-type-options") === "nosniff" && memberUpload.headers.get("content-disposition") === "inline", "member gets the upload with sniffed type and nosniff");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "intent-answer" }));
must(decodeURIComponent(r.headers.get("location") ?? "").includes("no answer yet"), "missing intent answers show the parser error");
must(words.includes("Your calls") && words.includes("What tone should the words have?") && words.includes("Short and plain.") && words.includes('name="intent_T1_ok"'), "a web plan asks its taste calls up front, each already set to the suggested answer");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "intent-answer", intent_P1_ok: "1", intent_P1_text: "", intent_T1_ok: "1", intent_T2_ok: "1", intent_T2_text: "A terminal and a phone.", intent_T3_ok: "1", intent_T4_ok: "1", intent_E1_ok: "1", intent_E2_ok: "1", intent_E3_ok: "1" }));
planPage = await waitPage(`/p/${qid}`, "Set 1: 2 questions", "intent answers saved and choices shown");
must(planPage.includes("Which TypeScript version?") && planPage.replace(/<[^>]+>/g, "").includes("We picked: Pin typescript 5.7.2.") && planPage.includes("Confirm these") && planPage.includes("These change cost, who it's for, or how it's built") && planPage.includes("What should an empty file show?") && planPage.includes("Recommended"), "every choice arrives picked, and the sensitive ones sit under one Confirm these box");
must(!planPage.includes("test framework") && !/>[^<]*DEC-\d/.test(planPage.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")), "a building detail is never asked, and no internal id shows");
if (process.env.E2E_DATABASE_URL) must(planPage.includes("<b>Free, with no payments</b>") && planPage.includes("What onplan assumed (") && planPage.includes("Will anyone pay money through the product?"), "with the requirements catalog in Postgres, the page lists what onplan assumed, in words");
else must(!planPage.includes("What onplan assumed"), "without the requirements catalog nothing is listed as assumed");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "answer", answer_C2: "1" }));
must(decodeURIComponent(r.headers.get("location") ?? "").includes("C1: no answer yet"), "a stack default is not silently accepted");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "answer", has_sensitive: "1", answer_C2: "1" }));
must(decodeURIComponent(r.headers.get("location") ?? "").includes("Tick Confirm these"), "the sensitive group needs its one Confirm these box");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "answer", has_sensitive: "1", confirm_sensitive: "1", answer_C1_text: "", answer_C2: "1", answer_C2_text: "" }));
const anonStatus = await fetch(`${B}/api/projects/${qid}/status`); must(anonStatus.status === 401, "plan status needs a login");
const st = await (await req(`/api/projects/${qid}/status`)).json(); must(st.job?.label && ["queued", "running", "done"].includes(st.job.status) && typeof st.phase === "string" && !("spent" in st), "plan status names the phase and the job: " + JSON.stringify(st));
// With one AI there is one outline, so any further set is answered as picked until the preview.
for (let round = 0; ; round++) {
  planPage = await waitStep(`/p/${qid}`);
  if (planPage.includes("A first look")) break;
  if (round > 6) must(false, "the plan never reached the preview");
  await req(`/api/projects/${qid}/plan-step`, form({ step: "answer", has_sensitive: "1", confirm_sensitive: "1", ...allOk(planPage) }));
}
must(planPage.includes("A first look"), "outlines agree and preview is shown");
must(planPage.includes("words: 2") && planPage.includes("rough layouts, not the final style") && planPage.includes("Word count"), "preview shows each confirmed example and the rough screen layout");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "preview-answer", preview_E1: "ok", preview_E2: "ok", preview_E3: "ok", preview_SCR1: "ok" }));
planPage = await waitPage(`/p/${qid}`, "The plan is ready", "preview approved and plan finished");
must(planPage.includes("SPEC.md") && planPage.includes("DECISIONS.md") && /Decided by onplan/.test(planPage) && planPage.includes("Lock the plan") && planPage.includes("Block the agent from finishing while the check fails"), "done screen lists final files, decisions, the hook box and the Lock button: " + JSON.stringify([planPage.includes("SPEC.md"), planPage.includes("DECISIONS.md"), /Decided by onplan/.test(planPage), planPage.includes("Lock the plan"), planPage.includes("Block the agent from finishing")]));
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "lock", stop_hook: "1" }));
let lockLoc = new URL(r.headers.get("location"));
await waitPage(lockLoc.pathname + lockLoc.search, "stays unlocked until the pull request is merged", "plan PR opened and stays unlocked until merged");
let allWrites = (await (await fetch("http://localhost:3222/__writes")).json()).map(parseW);
const lockPrs = allWrites.filter((w) => w.url.endsWith("/repos/acme/agents/pulls") && w.body?.title === "Plan: lock");
must(lockPrs.length === 1, "mock GitHub received one Plan: lock pull request");
const lockTree = allWrites.find((w) => w.url.endsWith("/repos/acme/agents/git/trees") && w.body?.tree?.some((e) => e.path === "onplan-record.json"));
const lockPaths = (lockTree?.body?.tree ?? []).map((e) => e.path).sort();
// A web plan with "Done in the app" criteria also gets the checker agent, its browser and the plan check (DEC-110).
const expectedLock = [".claude/agents/onplan-checker.md", ".claude/hooks/onplan-stop.mjs", ".claude/settings.json", ".cursor/hooks.json", ".github/workflows/onplan.yml", ".gitignore", ".mcp.json", "AGENTS.md", "BUILD.md", "BUILD_STEPS.md", "CLAUDE.md", "DECISIONS.md", "EXAMPLES.md", "INTAKE.md", "INTENT.md", "LOOK.md", "PLAN_CHECK.md", "PREVIEW.md", "PROGRESS.md", "SPEC.md", "onplan-record.json"];
must(JSON.stringify(lockPaths) === JSON.stringify(expectedLock), "lock PR has the final files including INTAKE.md, LOOK.md, the checker agent and the plan check: " + lockPaths.join(", "));
must(!allWrites.some((w) => w.body?.ref === "refs/heads/main" || w.body?.branch === "main" || w.url.includes("refs/heads/main")), "no plan write to the base branch");
const qclient = new Client({ name: "q", version: "1" });
await qclient.connect(new StreamableHTTPClientTransport(new URL(B + "/mcp"), { requestInit: { headers: { authorization: `Bearer ${qtoken}` } } }));
const qgp = await qclient.callTool({ name: "get_plan", arguments: {} });
const qtxt = qgp.content[0].text;
must(qtxt.startsWith("Plan not locked") && qtxt.includes("Next:") && qtxt.includes("Design: 0/1 items built") && qtxt.includes("## Design") && qtxt.includes("**S1**"), "MCP get_plan answers after lock with Next, a Design line and the not-locked warning");
await qclient.close();
const msList = await fetch(B + "/api/milestones", { headers: { authorization: `Bearer ${qtoken}` } });
const msJson = await msList.json();
must(msList.status === 200 && msJson.milestones.some((m) => m.id === "M1" && m.check === "npm test"), "GET /api/milestones lists the open milestone and its check");
const mc = await fetch(B + "/api/milestone-check", { method: "POST", headers: { authorization: `Bearer ${qtoken}`, "content-type": "application/json" }, body: JSON.stringify({ repo: "acme/agents", commit: "agents1", results: [{ milestone: "M1", passed: true, outputTail: "" }] }) });
must(mc.status === 200 && (await mc.json()).stored === 1, "POST /api/milestone-check accepts a passing result on the default branch");
/** onplan's plan PR is merged: GitHub reports it with the App, a bot, as the author. */
const mergePlanPr = async (loc) => {
  const body = JSON.stringify({ action: "closed", number: 1, installation: { id: 9 }, repository: { full_name: "acme/agents" }, pull_request: { number: 1, merged: true, html_url: /https?:\S+?(?=\.? |\.?$)/.exec(decodeURIComponent(loc.search.replace(/\+/g, " ")))?.[0], user: { type: "Bot" }, base: { ref: "main" } } });
  return (await fetch(B + "/api/github", { method: "POST", headers: { "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + createHmac("sha256", "whsec").update(body).digest("hex") }, body })).json();
};
must((await (await req(`/p/${qid}`)).text()).includes("Merge the plan PR on GitHub"), "until the merge the page links to the plan PR");
must((await mergePlanPr(lockLoc)).planLocked, "merging the plan PR locks the plan");
const donePage = await (await req(`/p/${qid}`)).text();
must(donePage.includes("M1") && donePage.includes("last result: pass") && donePage.includes("built"), "Build view shows the milestone done and the Design item built");
must((await (await req(`/p/${qid}/settings`)).text()).includes("Change this decision"), "settings list the decisions to change");
r = await fetch(B + "/api/milestone-check", { method: "POST", headers: { authorization: `Bearer ${qtoken}`, "content-type": "application/json" }, body: JSON.stringify({ repo: "acme/agents", commit: "agents1", results: [{ milestone: "M1", passed: false, outputTail: "1 test failed: counts words" }] }) });
must((await (await req(`/p/${qid}`)).text()).includes("1 test failed: counts words"), "Build view shows a failing check with its output");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "change-decision", decision_id: "DEC-01", new_decision: "Users are editors who write long documents", why: "the product is for editors" }));
must((r.headers.get("location") ?? "").length > 0, "decision change starts a replan run");
planPage = await waitPage(`/p/${qid}`, "Set 1: ", "change decision replan asks the person");
must(planPage.includes("The person changed an earlier decision from") && planPage.includes("Users are editors"), "replan item names the changed decision");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "answer", answer_C1: "1" }));
planPage = await waitPage(`/p/${qid}`, "The plan is ready", "changed decision run finishes");
must(planPage.includes("replaced by DEC-") && planPage.includes("Users are editors who write long documents"), "old decision is marked replaced and the new decision is recorded");
r = await req(`/api/projects/${qid}/plan-step`, form({ step: "lock", stop_hook: "1" }));
lockLoc = new URL(r.headers.get("location"));
await waitPage(lockLoc.pathname + lockLoc.search, "stays unlocked until the pull request is merged", "update plan PR opened");
allWrites = (await (await fetch("http://localhost:3222/__writes")).json()).map(parseW);
const updatePrs = allWrites.filter((w) => w.url.endsWith("/repos/acme/agents/pulls") && w.body?.title === "Plan: update 1");
must(updatePrs.length === 1, "mock GitHub received one Plan: update 1 pull request");
must((await mergePlanPr(lockLoc)).planLocked, "merging the update locks the plan again");

// --- the Repo step: onplan makes a private repo and saves the plan in it
r = await req("/api/new", form({ idea: "A tool that counts words, made from scratch" }));
const rid = /p\/(t_[^?]+)/.exec(r.headers.get("location"))[1];
await waitPage(`/p/${rid}`, "Is this what you're building?", "a project with no repo gets planned");
await req(`/api/projects/${rid}/plan-step`, form({ step: "intent-answer", intent_P1_ok: "1", intent_E1_ok: "1", intent_E2_ok: "1", intent_E3_ok: "1" }));
for (let round = 0, page = ""; ; round++) {
  page = await waitStep(`/p/${rid}`);
  if (page.includes("The plan is ready")) break;
  if (round > 8) { console.error("FAIL: the plan never finished"); process.exit(1); }
  await req(`/api/projects/${rid}/plan-step`, page.includes("A first look") ? form({ step: "preview-answer", ...allOk(page) }) : form({ step: "answer", has_sensitive: "1", confirm_sensitive: "1", ...allOk(page) }));
}
let repoPage = await (await req(`/p/${rid}`)).text();
must(repoPage.includes("Where should the code live?") && repoPage.includes("Create private repo octo-e2e/tool-that-counts-words-made"), "the Repo step names the repo it would create");
must(!(await (await fetch("http://localhost:3222/__writes")).json()).some((w) => w.url === "/user/repos"), "nothing is created before the button is pressed");
r = await req(`/api/projects/${rid}/plan-step`, form({ step: "create-repo", name: "taken", stop_hook: "1" }));
repoPage = await (await req(new URL(r.headers.get("location")).pathname + new URL(r.headers.get("location")).search)).text();
must(repoPage.includes("already have a repo called taken") && repoPage.includes("/new?name=taken&amp;visibility=private"), "a taken name is explained, with a way to create it on GitHub");
r = await req(`/api/projects/${rid}/plan-step`, form({ step: "create-repo", name: "word-counter", stop_hook: "1" }));
must(decodeURIComponent(r.headers.get("location")).includes("Created octo-e2e/word-counter. The plan is saved in octo-e2e/word-counter and locked."), "the repo is made and the plan is locked in one press: " + decodeURIComponent(r.headers.get("location")));
const madeWrites = (await (await fetch("http://localhost:3222/__writes")).json()).map(parseW).filter((w) => w.url.includes("octo-e2e/word-counter") || w.url.startsWith("/user/"));
must(JSON.stringify(madeWrites.slice(-6).map((w) => `${w.method} ${w.url.replace("/repos/octo-e2e/word-counter", "")}`)) === JSON.stringify(["POST /user/repos", "PUT /user/installations/9/repositories/700", "PUT /contents/INTENT.md", "POST /git/trees", "POST /git/commits", "PATCH /git/refs/heads/main"]), "create, give access, first commit, and no secret: " + madeWrites.map((w) => `${w.method} ${w.url}`).join(", "));
const builtPage = await (await req(`/p/${rid}`)).text();
must(/aria-current="step"[^>]*>Build/.test(builtPage) && builtPage.includes("Read AGENTS.md and build the next milestone.") && !/plm_|Bearer|One step by hand/.test(builtPage), "the project is at Build, with no token and no secret to add by hand");

// an old plan without a Design section keeps working and shows a prompt to add one
r = await req(`/api/projects/${qid}/source-setting`, form({ source: "hosted" }));
must(decodeURIComponent(r.headers.get("location") ?? "").includes("Source of truth: the hosted copy"), "source switched to hosted for the old-plan check");
r = await req(`/api/projects/${qid}/plan`, form({ plan: "# Old\n\n## Goal\n\nA simple old plan with no Design section.\n\n## Milestones\n\n- [ ] **M1** Old — owner: x — done when: y\n\n## Decisions\n\n- **D1** (2026-12-01) Keep it.\n" }));
const oldPage = await (await req(`/p/${qid}`)).text();
must(oldPage.includes("no Design section yet"), "old plans show a prompt to add a Design section");
log("\nALL PASSED"); await claude.close(); await code.close();
