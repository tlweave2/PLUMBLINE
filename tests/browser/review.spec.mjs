// Findings from the review of the Repo step and Build view pull requests.
import { test, expect } from "@playwright/test";
import pg from "pg";
import { BASE, signUp, createProject } from "./helpers.mjs";

const PLAN = "# Counter\n\n## Goal\n\nCount words.\n\n## Milestones\n\n- [ ] **M1** Count — check: `npm test` — done when: it counts\n";
const flash = async (page) => (await page.context().cookies()).filter((c) => c.name === "plm_flash" && c.value);
const seenToken = async (page) => /plm_[\w-]{10,}/.exec(await page.locator("main").innerText())?.[0];

/** A project with a plan, so its page is the Build view, and with no token waiting to be shown. */
async function planned(page, name) {
  const id = await createProject(page, name);
  await page.fill("[name=plan]", PLAN);
  await page.getByRole("button", { name: "Save plan" }).click();
  await page.waitForURL(`**/p/${id}/settings?**`);
  await page.context().clearCookies({ name: "plm_flash" });
  return id;
}

/** Press "Create a new agent token" on the page that is open. Returns the token shown and the cookie the server sent. */
async function newToken(page) {
  const posted = page.waitForResponse((r) => r.url().endsWith("/rotate"));
  await page.getByRole("button", { name: "Create a new agent token" }).click();
  const cookie = /plm_flash=([^;]+)/.exec((await (await posted).allHeaders())["set-cookie"])[1];
  await expect(page.locator("main")).toContainText(/plm_[\w-]{10,}/);
  return { token: await seenToken(page), cookie };
}

test("an agent token never shows on another project's Build view or Settings", async ({ page, context }) => {
  await signUp(page);
  const [a, b] = [await planned(page, "First"), await planned(page, "Second")];
  await page.goto(`${BASE}/p/${a}/settings`);
  const { token, cookie } = await newToken(page);
  for (const path of [`/p/${b}`, `/p/${b}/settings`]) {
    await page.goto(BASE + path);
    expect(await page.content(), path).not.toContain(token);
  }
  // Even when the browser does send the first project's cookie.
  for (const path of [`/p/${b}`, `/p/${b}/settings`]) {
    await context.addCookies([{ name: "plm_flash", value: cookie, domain: new URL(BASE).hostname, path: "/" }]);
    await page.goto(BASE + path);
    expect(await page.content(), path).not.toContain(token);
    expect(await seenToken(page), path).toBeUndefined();
  }
});

test("an agent token shows once on its own project", async ({ page }) => {
  await signUp(page);
  const id = await planned(page, "Counter");
  const settings = `${BASE}/p/${id}/settings`;
  await page.goto(settings);
  const { token } = await newToken(page);
  expect(token).toMatch(/^plm_/);
  await expect.poll(async () => (await flash(page)).length, { message: "the cookie is cleared once the token is on the page" }).toBe(0);
  await page.goto(settings);
  expect(await seenToken(page)).toBeUndefined();
  await expect(page.getByRole("button", { name: "Create a new agent token" })).toBeVisible();
  // The Build view neither shows a token nor makes one.
  await page.goto(`${BASE}/p/${id}`);
  expect(await seenToken(page)).toBeUndefined();
  await expect(page.getByRole("button", { name: "Create a new agent token" })).toHaveCount(0);
});

test("the project page says when an older plan pull request was merged", async ({ page }) => {
  await signUp(page);
  const id = await createProject(page, "Stale");
  const db = new pg.Client({ connectionString: process.env.E2E_DATABASE });
  await db.connect();
  const event = (type, n) => db.query(`insert into events (team_id, type, at, meta) values ($1,$2,$3,$4)`, [id, type, new Date().toISOString(), JSON.stringify({ prUrl: `https://github.com/acme/app/pull/${n}` })]);
  const line = page.getByText("An older plan pull request was merged; the current plan still waits for its own");
  await event("plan_lock_outdated", 1);
  await page.goto(`${BASE}/p/${id}`);
  await expect(line).toBeVisible();
  await expect(line.getByRole("link")).toHaveAttribute("href", "https://github.com/acme/app/pull/1");
  await event("plan_locked", 2);
  await page.goto(`${BASE}/p/${id}`);
  await expect(line).toHaveCount(0);
  await db.end();
});

for (const [what, cookieName, secret, make] of [
  ["invite link", "plm_invite", /plminv_[\w-]{10,}/, async (page) => { await page.getByRole("button", { name: "Invite a teammate" }).click(); }],
  ["Coolify notification address", "plm_coolify_hook", /(?<=\/api\/coolify\/)[\w-]{10,}/, async (page) => {
    await page.selectOption("[name=kind]", "coolify");
    await page.fill("[name=coolify_url]", "https://coolify.example.com");
    await page.fill("[name=coolify_token]", "read-token");
    await page.fill("[name=coolify_app_uuid]", "app-1");
    await page.getByRole("button", { name: "Save deploy settings" }).click();
  }],
])
  test(`a new ${what} shows once, and only on its own project`, async ({ page, context }) => {
    await signUp(page);
    const [a, b] = [await createProject(page, "First"), await createProject(page, "Second")];
    await page.goto(`${BASE}/p/${a}/settings`);
    const posted = page.waitForResponse((r) => r.request().method() === "POST" && r.status() === 303);
    await make(page);
    const cookie = new RegExp(`${cookieName}=([^;]+)`).exec((await (await posted).allHeaders())["set-cookie"])[1];
    await expect(page.locator("main")).toContainText(secret);
    const shown = secret.exec(await page.locator("main").innerText())[0];
    await expect.poll(async () => (await context.cookies()).filter((c) => c.name === cookieName && c.value).length, { message: "cleared once shown" }).toBe(0);
    await page.goto(`${BASE}/p/${a}/settings`);
    expect(await page.content(), "shown once").not.toContain(shown);
    await context.addCookies([{ name: cookieName, value: cookie, domain: new URL(BASE).hostname, path: "/" }]);
    await page.goto(`${BASE}/p/${b}/settings`);
    expect(await page.content(), "another project").not.toContain(shown);
    expect(await page.locator("main").innerText()).not.toMatch(secret);
  });
