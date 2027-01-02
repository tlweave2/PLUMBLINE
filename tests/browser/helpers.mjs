import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { answerPrompt } from "../../scripts/e2e/plan-answers.mjs";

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

/** Create a project without a plan and open its settings. Returns the project id. */
export async function createProject(page, name = uniq("Project"), repo) {
  await page.goto(`${BASE}/dashboard`);
  // Posted from the page, as a form would be; there is no button for this any more.
  await page.evaluate((fields) => {
    const f = Object.assign(document.createElement("form"), { method: "post", action: "/api/projects" });
    for (const [k, v] of Object.entries(fields)) f.append(Object.assign(document.createElement("input"), { name: k, value: v }));
    document.body.append(f);
    f.submit();
  }, { name, ...(repo ? { repo } : {}) });
  await page.waitForURL("**/p/t_**");
  const id = /t_[\w-]+/.exec(page.url())[0];
  await page.goto(`${BASE}/p/${id}/settings`);
  return id;
}

/** A new project's settings first show its agent token once; reload until the page shows the button that makes a new one. */
export async function tokenButton(page) {
  const button = page.getByRole("button", { name: "Create a new agent token" });
  await expect.poll(async () => {
    if (await button.count()) return true;
    await page.reload();
    return (await button.count()) > 0;
  }, { timeout: 15_000 }).toBe(true);
  return button;
}

const AI_TURN = "Plan with any AI";
const PERSON_TURN = /^(Is this what you're building\?|Set \d+: .*|A first look|The plan is ready)$/;

/** onplan runs no AI: paste what a good AI answers into each step it gives the person's AI, until the person's turn. */
export async function answerAsTheAi(page) {
  const ai = page.getByRole("heading", { name: AI_TURN });
  const person = page.getByRole("heading", { name: PERSON_TURN });
  for (let step = 0; step < 20; step++) {
    await expect(ai.or(person).first()).toBeVisible({ timeout: 30_000 });
    if (!(await ai.count())) return;
    // The prompt sits in a closed <details>, so its text is read without rendering it.
    const prompt = (await page.locator("#ai-prompt").textContent()) ?? "";
    await page.fill("#result", answerPrompt(prompt, "own"));
    await page.getByRole("button", { name: "Check and continue" }).click();
    await expect(page.locator("#ai-prompt").filter({ hasText: prompt.slice(0, 200) })).toHaveCount(0, { timeout: 30_000 });
  }
  throw new Error("the AI's steps never ended");
}

/** The person's AI answers until the page shows this heading. */
export async function reach(page, heading) {
  await answerAsTheAi(page);
  await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 20_000 });
}

/** Take every answer onplan picked, step by step, until the page shows one of these headings. The person's AI does its steps in between. */
export async function planUntil(page, heading) {
  const any = page.getByRole("heading", { name: PERSON_TURN });
  for (let step = 0; step < 9; step++) {
    await answerAsTheAi(page);
    await expect(any).toBeVisible({ timeout: 30_000 });
    if (heading.test((await any.textContent()) ?? "")) return;
    const confirm = page.getByLabel("Confirm these");
    if (await confirm.count()) await confirm.check();
    const before = await any.first().textContent();
    await page.getByRole("button", { name: /^(Looks right|Accept and continue|Continue)$/ }).click();
    // The answers go into the plan in a short job; then it's the AI's turn again, or the person's next step.
    await expect.poll(async () => (await page.getByText("This can take a few minutes.").count()) === 0 && ((await page.getByRole("heading", { name: AI_TURN }).count()) > 0 || ((await any.count()) > 0 && (await any.first().textContent()) !== before)), { timeout: 30_000 }).toBe(true);
  }
  throw new Error(`never reached ${heading}`);
}

export const serverLog = () => readFileSync(process.env.E2E_APP_LOG, "utf8");
/** The one line logged for a form post that matches every given piece of text. */
export async function expectLogged(...parts) {
  await expect.poll(() => serverLog().split("\n").some((l) => l.startsWith("[form]") && parts.every((p) => l.includes(p))), { message: `a [form] log line with ${parts.join(", ")}` }).toBe(true);
}
