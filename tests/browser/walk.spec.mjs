// The whole path a new person takes, on a production-like server with no GitHub App.
import { test, expect } from "@playwright/test";
import { BASE, PASSWORD, newVisitor, uniq } from "./helpers.mjs";

test("full walk: sign up, create a project, plan it to the end, and load every page", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = [];
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });

  const name = uniq("Walk");
  const email = `${uniq("walk")}@example.com`;
  await newVisitor(page.context());
  await page.goto(BASE);
  await page.fill("[name=idea]", `${name} counts words in a file`);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", PASSWORD);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.locator("[name=idea]")).toHaveValue(`${name} counts words in a file`);
  await page.locator("[name=idea]").fill(`${name} counts words in a text file`);
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByText("3. Hand it to your agent")).toHaveCount(0);
  await expect(page.locator("[name=idea]")).toHaveValue(`${name} counts words in a text file`);
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForURL("**/p/t_**");
  const id = /t_[\w-]+/.exec(page.url())[0];
  await expect(page.getByRole("heading", { name: "Is this what you're building?" })).toBeVisible({ timeout: 20_000 });
  for (const c of await page.locator("input[name^=intent_][name$=_ok]").all()) await c.check();
  await page.getByRole("button", { name: "Send answers" }).click();
  // The number of rounds depends on what the outliners still guess about.
  for (let round = 0; round < 6; round++) {
    await expect(page.getByRole("heading", { name: /your choices|Last look before/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Working:")).toHaveCount(0);
    if (await page.getByRole("heading", { name: /Last look before/ }).isVisible()) break;
    const groups = new Set(await page.locator("input[type=radio][name^=answer_]").evaluateAll((all) => all.map((x) => x.name)));
    for (const g of groups) await page.locator(`input[name="${g}"]`).first().check();
    for (const c of await page.locator("input[name^=accept_C]").all()) await c.check();
    await page.getByRole("button", { name: "Send answers" }).click();
    await expect(page.getByText("Working:")).toHaveCount(0, { timeout: 30_000 });
  }
  for (const c of await page.locator("input[name^=preview_]").all()) await c.fill("ok");
  await page.getByRole("button", { name: "Send answers" }).click();
  await expect(page.getByRole("heading", { name: "The outlines agree" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Lock the plan" })).toBeDisabled();
  await expect(page.getByText("Link a GitHub repo first")).toBeVisible();

  for (const [path, heading] of [["/", "onplan"], ["/dashboard", "Your projects"], [`/dashboard/${id}`, name], [`/p/${id}`, name], [`/dashboard/${id}/plan`, name], ["/new", "New project"], ["/help", "How it works"], ["/mission", "Mission control"], ["/demo", "Sample project"], ["/login", "Log in"], ["/login?mode=signup", "Create your account"]]) {
    await page.goto(BASE + path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  }
  await page.goto(`${BASE}/mission`);
  await expect(page.getByRole("link", { name })).toBeVisible();
  await page.goto(`${BASE}/dashboard/${id}`);
  await page.fill("[name=plan]", `# ${name}\n\n## Goal\n\nCount words.\n\n## Milestones\n\n- [ ] **M1** Count — done when: it prints the count\n`);
  await page.getByRole("button", { name: "Save plan" }).click();
  await page.getByRole("link", { name: "public read-only page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await page.goto(`${BASE}/dashboard`);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
  expect(problems).toEqual([]);
});
