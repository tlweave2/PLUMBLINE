// The whole path a new person takes, on a production-like server with no GitHub App.
import { test, expect } from "@playwright/test";
import { BASE, PASSWORD, createProject, newVisitor, planUntil, signUp, uniq } from "./helpers.mjs";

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
  await page.waitForURL("**/p/t_**"); // one press of Start: no second form after sign-up
  const id = /t_[\w-]+/.exec(page.url())[0];
  await expect(page.locator("[data-spent]").or(page.getByRole("heading", { name: "Is this what you're building?" }))).toBeVisible();
  await expect(page.locator(".steps [aria-current=step]")).toHaveText("Check");
  await planUntil(page, /^Set 1: .*$/);
  await expect(page.locator(".steps [aria-current=step]")).toContainText("Choices");
  await planUntil(page, /^A first look$/);
  await expect(page.locator(".steps [aria-current=step]")).toContainText("Look");
  await planUntil(page, /^The plan is ready$/);
  await expect(page.locator(".steps [aria-current=step]")).toContainText("Repo");
  await expect(page.getByRole("heading", { name: "Where should the code live?" })).toBeVisible();
  await expect(page.getByText("The GitHub App is not set up on this server yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lock the plan" })).toHaveCount(0);

  for (const [path, heading] of [["/", "onplan"], ["/dashboard", "Your projects"], [`/dashboard/${id}`, name], [`/p/${id}/settings`, `${name}`], [`/p/${id}`, name], [`/dashboard/${id}/plan`, name], ["/new", "New project"], ["/help", "How it works"], ["/mission", "Mission control"], ["/demo", "Sample project"], ["/login", "Log in"], ["/login?mode=signup", "Create your account"]]) {
    await page.goto(BASE + path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  }
  await page.goto(`${BASE}/mission`);
  await expect(page.getByRole("link", { name })).toBeVisible();
  await page.goto(`${BASE}/p/${id}/settings`);
  await page.fill("[name=plan]", `# ${name}\n\n## Goal\n\nCount words.\n\n## Milestones\n\n- [ ] **M1** Count — done when: it prints the count\n`);
  await page.getByRole("button", { name: "Save plan" }).click();
  await page.getByRole("link", { name: "public read-only page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await page.goto(`${BASE}/dashboard`);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("New project: Got it hides the first-run cards and keeps what was typed", async ({ page }) => {
  await signUp(page);
  await page.goto(`${BASE}/new`);
  await page.locator("[name=idea]").fill("Counts words in a text file");
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByText("3. Hand it to your agent")).toHaveCount(0);
  await expect(page.locator("[name=idea]")).toHaveValue("Counts words in a text file");
});

test("Build view: a project with a plan shows the command, the next milestone and a working copy button, on a phone too", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signUp(page);
  const id = await createProject(page, "Counter", `octo/${uniq("counter")}`);
  await page.fill("[name=plan]", "# Counter\n\n## Goal\n\nCount words.\n\n## Milestones\n\n- [ ] **M1** Count — check: `npm test` — done when: it follows D1\n\n## Decisions\n\n- **D1** (2026-12-01) Words are split on spaces.\n");
  await page.getByRole("button", { name: "Save plan" }).click();
  await page.waitForURL(`**/p/${id}/settings?**`);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`${BASE}/p/${id}`);
  await expect(page.locator(".steps [aria-current=step]")).toHaveText("Build");
  await expect(page.getByRole("region", { name: "Your first build" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "M1 Count" })).toBeVisible();
  await expect(page.getByText("Words are split on spaces.")).toBeVisible();
  await page.getByRole("button", { name: "Create a new agent token" }).click(); // the first one was shown in Settings
  await page.getByRole("button", { name: "Copy the command" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^git clone https?:\/\/\S+\/octo\/counter\S+\.git\ncd counter\S+\nclaude mcp add .*Bearer plm_\S+"\nclaude$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing wider than the screen").toBe(true);
  await page.goto(`${BASE}/p/${id}/settings`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing wider than the screen").toBe(true);
});
