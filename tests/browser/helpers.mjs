import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";

export const BASE = process.env.E2E_BASE;
export const WWW = process.env.E2E_WWW;
export const PASSWORD = "a long password";

let n = 0;
export const uniq = (prefix) => `${prefix}-${Date.now().toString(36)}${process.pid}${n++}`;

/** Every test acts as a different visitor, so the per-address sign-up limit never applies to the suite. */
export async function newVisitor(context) {
  const o = () => 1 + Math.floor(Math.random() * 250);
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${o()}.${o()}.${o()}` });
}

export async function signUp(page, base = BASE) {
  await newVisitor(page.context());
  const email = `${uniq("test")}@example.com`;
  await page.goto(`${base}/login?mode=signup`);
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", PASSWORD);
  await page.click("form button");
  await expect(page.getByRole("heading", { name: "Your projects" })).toBeVisible();
  return email;
}

/** The message at the top of the page (Next adds an empty alert of its own, so role alone is not enough). */
export const alertBox = (page) => page.locator('[data-notice="err"][role="alert"]');
export const newProject = (page) => page.locator('form[action="/api/new"]');

/** Open New project, say what to build and press Start. */
export async function startProject(page, idea) {
  await page.goto(`${BASE}/new`);
  await newProject(page).locator("[name=idea]").fill(idea);
  await newProject(page).getByRole("button", { name: "Start" }).click();
}

/** Create a project without a plan and open its settings page. Returns the project id. */
export async function createProject(page, name = uniq("Project"), repo) {
  await page.goto(`${BASE}/dashboard`);
  // Posted from the page, as a form would be; there is no button for this any more.
  await page.evaluate((fields) => {
    const f = Object.assign(document.createElement("form"), { method: "post", action: "/api/projects" });
    for (const [k, v] of Object.entries(fields)) f.append(Object.assign(document.createElement("input"), { name: k, value: v }));
    document.body.append(f);
    f.submit();
  }, { name, ...(repo ? { repo } : {}) });
  await page.waitForURL("**/dashboard/t_**");
  const id = /t_[\w-]+/.exec(page.url())[0];
  return id;
}

export const serverLog = () => readFileSync(process.env.E2E_APP_LOG, "utf8");
/** The one line logged for a form post that matches every given piece of text. */
export async function expectLogged(...parts) {
  await expect.poll(() => serverLog().split("\n").some((l) => l.startsWith("[form]") && parts.every((p) => l.includes(p))), { message: `a [form] log line with ${parts.join(", ")}` }).toBe(true);
}
