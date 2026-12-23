// One test per bug in docs/LIVE-BUGS.md. Each one failed before its fix.
import { test, expect } from "@playwright/test";
import pg from "pg";
import { BASE, WWW, PASSWORD, uniq, newVisitor, signUp, alertBox, newProject, startProject, createProject, expectLogged, serverLog } from "./helpers.mjs";

test("bug 1: signing up from the www address ends signed in, on the main address", async ({ page }) => {
  await signUp(page, WWW);
  expect(new URL(page.url()).host).toBe(new URL(BASE).host);
  const name = uniq("From www");
  await page.goto(`${WWW}/dashboard?x=1`);
  expect(page.url()).toBe(`${BASE}/dashboard?x=1`);
  await page.goto(`${WWW}/new`);
  await newProject(page).locator("[name=idea]").fill(name);
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.goto(`${WWW}/mission`);
  await expect(page.getByText(name)).toBeVisible();
});

test("bug 2: Create project works with only a description", async ({ page }) => {
  await signUp(page);
  await startProject(page, "A todo app for students who forget homework");
  await page.waitForURL("**/p/t_**");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/todo app/i);
  await page.goto(`${BASE}/mission`);
  await expect(page.locator("tbody tr")).toHaveCount(1);
});

test("bug 2b: Create project with nothing filled in says what is missing and logs it", async ({ page }) => {
  await signUp(page);
  await startProject(page, "");
  await expect(alertBox(page)).toContainText("say what you're building");
  await expectLogged("/api/new", "err=");
});

test("bug 3: GitHub links are accepted the way people paste them", async ({ page }) => {
  await signUp(page);
  const repo = `octo/${uniq("pasted")}`;
  await createProject(page, "Pasted", `github.com/${repo}/`);
  await expect(page.locator('form[action$="/repo"] [name=repo]')).toHaveValue(repo);
  await page.locator('form[action$="/repo"] [name=repo]').fill(`https://www.github.com/${repo}-2/tree/main`);
  await page.getByRole("button", { name: "Link repo" }).click();
  await expect(page.locator('form[action$="/repo"] [name=repo]')).toHaveValue(`${repo}-2`);
});

test("bug 4: a refused form keeps what was typed and shows the reason", async ({ page }) => {
  await signUp(page);
  await page.goto(`${BASE}/new`);
  const f = newProject(page);
  await f.locator("[name=idea]").fill("Everything I typed about the idea");
  await f.getByText("Start from an existing repo instead").click();
  await f.locator("[name=repo]").fill("not a repo");
  await f.getByText("More options").click();
  await f.locator("[name=must_have]").fill("Keep me");
  await f.getByRole("button", { name: "Start" }).click();
  await expect(alertBox(page)).toContainText("owner/name");
  await expect(f.locator("[name=idea]")).toHaveValue("Everything I typed about the idea");
  await expect(f.locator("[name=repo]")).toHaveValue("not a repo");
  await expect(f.locator("[name=must_have]")).toHaveValue("Keep me");
  await expect(f.locator("[name=must_have]")).toBeVisible();
});

test("bug 5: creating a project after the session ended says nothing was saved and keeps the text", async ({ page, context }) => {
  const email = await signUp(page);
  await page.goto(`${BASE}/new`);
  await newProject(page).locator("[name=idea]").fill("Typed before the session ended");
  await context.clearCookies();
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await page.waitForURL("**/login**");
  await expect(alertBox(page)).toContainText("nothing was saved");
  await expectLogged("/api/new", "session=no");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", PASSWORD);
  await page.click("form button");
  await expect(newProject(page).locator("[name=idea]")).toHaveValue("Typed before the session ended");
});

test("bug 6: a project button pressed after the session ended shows a page, not bare text", async ({ page, context }) => {
  await signUp(page);
  await createProject(page);
  await context.clearCookies();
  await page.getByRole("button", { name: "Invite a teammate" }).click();
  await page.waitForURL("**/login**");
  await expect(alertBox(page)).toContainText("Log in");
});

test("bug 7: a refused cross-site check comes back to the page with a message", async ({ page }) => {
  await signUp(page);
  await page.goto(`${BASE}/new`);
  // What privacy add-ons do: with no referrer allowed, the browser sends "Origin: null".
  await page.evaluate(() => { const m = document.createElement("meta"); m.name = "referrer"; m.content = "no-referrer"; document.head.append(m); });
  await newProject(page).locator("[name=idea]").fill("Refused");
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await expect(alertBox(page)).toContainText("Reload the page");
  await expect(page.getByRole("heading", { name: "New project" })).toBeVisible();
  await expectLogged("/api/new", "same_origin=no", "origin=null");
});

test("bug 8: quick start for a repo that can't be read says so and leaves no broken project", async ({ page }) => {
  await signUp(page);
  await page.goto(`${BASE}/new?repo=${encodeURIComponent(`nobody/${uniq("missing")}`)}`);
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await expect(alertBox(page)).toContainText("on GitHub");
  await page.goto(`${BASE}/mission`);
  await expect(page.getByText("No projects yet")).toBeVisible();
});

test("bug 9: starting again with a repo you already use opens that project", async ({ page }) => {
  await signUp(page);
  const repo = `octo/${uniq("again")}`;
  const id = await createProject(page, "First", repo);
  await page.goto(`${BASE}/new`);
  await newProject(page).getByText("Start from an existing repo instead").click();
  await newProject(page).locator("[name=repo]").fill(repo);
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await page.waitForURL(`**/p/${id}**`);
  await expect(alertBox(page)).toContainText("already");
});

test("bug 10: the Working message goes away when the job ends, and other people's jobs don't hold it up", async ({ browser }) => {
  const slow = await (await browser.newContext()).newPage();
  const quick = await (await browser.newContext()).newPage();
  await Promise.all([signUp(slow), signUp(quick)]);
  await startProject(slow, "SLOWAI a slow idea");
  await expect(slow.getByText("Working: starting the plan run")).toHaveCount(1);
  await startProject(quick, "A quick idea");
  await expect(quick.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 10_000 });
  await expect(quick.getByText("Working:")).toHaveCount(0);
  await expect(slow.getByText("Working: starting the plan run")).toHaveCount(1);
  await expect(slow.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 20_000 });
  await expect(slow.getByText("Working:")).toHaveCount(0);
});

test("bug 11: text typed while a job runs is not wiped by the page refresh", async ({ page }) => {
  await signUp(page);
  await startProject(page, "SLOWAI typing while it works");
  await page.waitForURL("**/p/t_**");
  await page.goto(page.url().replace("/p/", "/dashboard/"));
  const slack = page.locator("[name=slack]");
  await slack.fill("https://hooks.slack.com/services/typed");
  await expect(page.getByText("This step finished")).toBeVisible({ timeout: 25_000 });
  await expect(slack).toHaveValue("https://hooks.slack.com/services/typed");
});

test("bug 12: Mission control says why a row is empty and links to the project", async ({ page }) => {
  await signUp(page);
  await page.goto(`${BASE}/mission`);
  await expect(page.getByText("No projects yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Your projects" })).toBeVisible();
  const id = await createProject(page, "No repo here");
  await createProject(page, "Bad repo", `nobody/${uniq("gone")}`);
  await page.goto(`${BASE}/mission`);
  await expect(page.getByRole("row", { name: /No repo here/ })).toContainText("No repo linked");
  await expect(page.getByRole("row", { name: /No repo here/ })).toContainText("not checked yet");
  await expect(page.getByRole("row", { name: /Bad repo/ })).toContainText("GitHub error");
  await expect(page.getByRole("row", { name: /Bad repo/ })).toContainText("GitHub App is not set up on this server");
  await expect.poll(() => serverLog()).toContain("[mission]");
  await page.getByRole("link", { name: "No repo here" }).click();
  await page.waitForURL(`**/p/${id}`);
});

test("bug 13: a slow button says Working and can't be pressed twice", async ({ page }) => {
  await signUp(page);
  let posts = 0;
  // 204 keeps the page open, like a server that has not answered yet.
  await page.route("**/api/new", (route) => { posts++; return route.fulfill({ status: 204 }); });
  await page.goto(`${BASE}/new`);
  await newProject(page).locator("[name=idea]").fill("Once");
  const b = newProject(page).locator("button");
  await b.click();
  await expect(b).toHaveText("Working…");
  await expect(b).toBeDisabled();
  await newProject(page).evaluate((f) => f.requestSubmit());
  await page.waitForTimeout(300);
  expect(posts).toBe(1);
});

test("bug 14: unknown pages and projects explain themselves and link home", async ({ page }) => {
  await signUp(page);
  for (const path of ["/nope", "/dashboard/t_nope", "/t/nope"]) {
    const r = await page.goto(BASE + path);
    expect(r.status()).toBe(404);
    await expect(page.getByText("isn't here")).toBeVisible();
    await expect(page.getByRole("link", { name: "Your projects" })).toBeVisible();
  }
});

test("bug 15: messages in the planner are written for the website, not the command line", async ({ page }) => {
  await signUp(page);
  const id = await createProject(page, "Planner words");
  await page.goto(`${BASE}/p/${id}`);
  await page.fill("[name=idea]", "A tool that counts words in a file.");
  await page.getByRole("button", { name: "Start the plan" }).click();
  await expect(page.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("body")).not.toContainText("npm run plan");
  await expect(page.locator("body")).not.toContainText("answers.md");
  await page.locator("[name=intent_E1_text]").fill("My long correction");
  await page.getByRole("button", { name: "Send answers" }).click();
  await expect(alertBox(page)).toContainText("Still to answer");
  await expect(alertBox(page)).not.toContainText("answers file");
  await expect(page.locator("[name=intent_E1_text]")).toHaveValue("My long correction");
});

test("bug 16: every form post is logged without secrets", async ({ page }) => {
  await signUp(page);
  await createProject(page);
  await expectLogged("route=/api/auth/signup", "-> 303 /dashboard");
  await expectLogged("route=/api/projects", "session=yes", "same_origin=yes", "-> 303 /dashboard/t_");
  await page.getByRole("button", { name: "Invite a teammate" }).click();
  const link = await page.locator("pre", { hasText: "/invite/" }).innerText();
  await page.goto(link);
  await page.getByRole("button", { name: "Join project" }).click();
  await expectLogged("route=/api/invite/[token]");
  const log = serverLog();
  expect(log).not.toMatch(/plminv_|plm_[\w-]{20}|plm_session|@example\.com/);
});

test("bug 17: a crash inside a form shows a message on the page and is logged", async ({ page }) => {
  await signUp(page);
  await page.goto(`${BASE}/new`);
  // Postgres refuses a zero byte in text, which used to end in a bare 500 or a raw database error.
  await page.evaluate(() => { document.querySelector('form[action="/api/new"] [name=idea]').value = "x"; document.querySelector('form[action="/api/new"]').addEventListener("formdata", (e) => e.formData.set("idea", "bad\u0000name")); });
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await expect(alertBox(page)).toContainText("Something went wrong on the server");
  await expect(alertBox(page)).not.toContainText("encoding");
  await expectLogged("/api/new", "err=\"Something went wrong");
  expect(serverLog()).toContain("[error] error: invalid byte sequence");
});

test("bug 18: settings left blank, as in .env.example, use their defaults", async ({ page }) => {
  await signUp(page);
  const id = await createProject(page, "Blank budget");
  await page.goto(`${BASE}/p/${id}`);
  await page.fill("[name=idea]", "A tool that counts words in a file.");
  await page.getByRole("button", { name: "Start the plan" }).click();
  await expect(page.getByText(/Spend on this run: \$0\.\d\d of \$20\.00/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 20_000 });
});

test("bug 19: a job cut off by a restart is picked up again instead of locking every button", async ({ page }) => {
  await signUp(page);
  const id = await createProject(page, "Cut off");
  const db = new pg.Client({ connectionString: process.env.E2E_DATABASE });
  await db.connect();
  const ago = new Date(Date.now() - 110_000).toISOString().replace(/\.\d+Z$/, "Z"); // a redeploy less than two minutes ago
  await db.query(`insert into jobs (team_id, kind, payload, status, created_at, started_at, heartbeat_at) values ($1,'generate-plan','{"description":"A todo app"}','running',$2,$2,$2)`, [id, ago]);
  await db.end();
  await page.goto(`${BASE}/dashboard/${id}`);
  await expect(page.getByText("Working: writing the plan")).toBeVisible();
  await expect(page.getByText("Plan written by AI")).toBeVisible({ timeout: 38_000 });
  await expect(page.getByRole("button", { name: "Invite a teammate" })).toBeEnabled();
});

test("bug 20: a plan that fails partway can be tried again or started over", async ({ page }) => {
  await signUp(page);
  const id = await createProject(page, "Partway");
  const plan = `${BASE}/p/${id}`;
  for (const button of ["Try again", "Start over"]) {
    await page.goto(plan);
    await page.fill("[name=idea]", `A tool that counts words in a file. FAILONCE-${uniq("x").replace(/-/g, "")}`);
    await page.getByRole("button", { name: "Start the plan" }).click();
    await expect(page.getByText(/^Error: .*refused this once/)).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: button }).click();
    if (button === "Try again") {
      await expect(page.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 20_000 });
      const db = new pg.Client({ connectionString: process.env.E2E_DATABASE });
      await db.connect();
      await db.query(`update plan_runs set status = 'archived' where team_id = $1`, [id]);
      await db.end();
    } else await expect(page.getByRole("button", { name: "Start the plan" })).toBeVisible();
  }
});

test("bug 21: a choice the plan already answered can be kept, and the way to do it is visible", async ({ page }) => {
  await signUp(page);
  const id = await createProject(page, "Already answered");
  await page.goto(`${BASE}/p/${id}`);
  await page.fill("[name=idea]", "A tool that counts words in a file.");
  await page.getByRole("button", { name: "Start the plan" }).click();
  await expect(page.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 20_000 });
  for (const c of await page.locator("input[name^=intent_][name$=_ok]").all()) await c.check();
  await page.getByRole("button", { name: "Send answers" }).click();
  await expect(page.getByRole("heading", { name: "Round 0: your choices" })).toBeVisible({ timeout: 20_000 });
  // Seen on the live site: the sorter marks a stack question as already answered by the plan.
  const db = new pg.Client({ connectionString: process.env.E2E_DATABASE });
  await db.connect();
  const { rows } = await db.query(`select body from plan_run_files where team_id = $1 and path = 'rounds/00/choices.json'`, [id]);
  const choices = [...JSON.parse(rows[0].body), { id: "C9", item_ids: [], question: "Is node a library?", steps: [1], topic: "stack", kind: "answered_by_plan", proposed_decision: "Node 22 is the runtime.", reason: "SPEC.md says so." }];
  await db.query(`update plan_run_files set body = $2 where team_id = $1 and path = 'rounds/00/choices.json'`, [id, JSON.stringify(choices)]);
  await db.end();
  await page.reload();
  await page.locator("[name=accept_C1]").check();
  await page.locator("[name=answer_C2]").first().check();
  await page.getByLabel("Keep the plan's answer").check();
  await page.getByRole("button", { name: "Send answers" }).click();
  await expect(page.getByRole("heading", { name: /Round 1: your choices|Last look before/ })).toBeVisible({ timeout: 30_000 });
});

test("API clients still get plain status codes, and health works on any host", async ({ request }) => {
  const direct = process.env.E2E_DIRECT;
  const www = { host: new URL(WWW).host };
  const r = await request.post(`${direct}/api/projects/t_x/plan`, { headers: { host: new URL(BASE).host, origin: "http://evil.example.com" }, form: { plan: "x" }, maxRedirects: 0 });
  expect(r.status()).toBe(401);
  for (const p of ["/api/health", "/health"]) expect((await request.get(direct + p, { headers: www, maxRedirects: 0 })).status()).toBe(200);
  expect((await request.post(`${direct}/mcp`, { headers: www, data: {}, maxRedirects: 0 })).status()).toBe(401);
  const page = await request.get(`${direct}/mission?a=b`, { headers: www, maxRedirects: 0 });
  expect([page.status(), page.headers().location]).toEqual([308, `${BASE}/mission?a=b`]);
});
