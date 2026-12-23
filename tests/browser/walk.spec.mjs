// The whole path a new person takes, on a production-like server with no GitHub App.
import { test, expect } from "@playwright/test";
import { BASE, signUp, newProject, uniq } from "./helpers.mjs";

test("full walk: sign up, create a project, plan it to the end, and load every page", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = [];
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });

  await page.goto(BASE);
  await expect(page.getByRole("link", { name: "Sign up" })).toBeVisible();
  await signUp(page);
  const name = uniq("Walk");
  await newProject(page).locator("[name=name]").fill(name);
  await newProject(page).locator("[name=description]").fill("A todo app for students");
  await newProject(page).getByRole("button").click();
  await page.waitForURL("**/dashboard/t_**");
  const id = /t_[\w-]+/.exec(page.url())[0];
  await expect(page.getByText("Plan written by AI")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("0 of 2 milestones done")).toBeVisible();

  await page.getByRole("link", { name: "Plan with onplan" }).click();
  await page.fill("[name=idea]", "A command-line tool that counts words in a file.");
  await page.getByRole("button", { name: "Start the plan" }).click();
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

  for (const [path, heading] of [["/", "onplan"], ["/dashboard", "Your projects"], [`/dashboard/${id}`, name], [`/dashboard/${id}/plan`, "Plan with onplan"], ["/mission", "Mission control"], ["/demo", "Sample project"], ["/login", "Log in"], ["/login?mode=signup", "Create your account"]]) {
    await page.goto(BASE + path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  }
  await page.goto(`${BASE}/mission`);
  await expect(page.getByRole("link", { name })).toBeVisible();
  await page.goto(`${BASE}/dashboard/${id}`);
  await page.getByRole("link", { name: "public read-only page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await page.goto(`${BASE}/dashboard`);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Sign up" })).toBeVisible();
  expect(problems).toEqual([]);
});
