// The site as it runs by default: onplan has no AI, so the plan is written by the person's own.
import { test, expect } from "@playwright/test";
import { newProject, signUp } from "./helpers.mjs";
import { answerPrompt } from "../../scripts/e2e/plan-answers.mjs";

const OWN = process.env.E2E_OWN;
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("plan with any AI: copy the prompt, paste a bad answer, then a good one", async ({ page }) => {
  await signUp(page, OWN);
  await page.goto(`${OWN}/new`);
  await newProject(page).locator("[name=idea]").fill("A command-line tool that counts words in a file.");
  await newProject(page).getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("heading", { name: "Plan with any AI" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("AI spend");
  await page.getByRole("button", { name: "Copy the prompt" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("[onplan:intent]");

  await page.fill("#result", "Sure, happy to help!");
  await page.getByRole("button", { name: "Check and continue" }).click();
  const refused = page.locator("div.card.flag");
  await expect(refused).toContainText("the plan hasn't moved");
  await expect(refused.locator("li")).toContainText("No JSON object found");
  await expect(page.locator("#result"), "empty, so the next answer isn't pasted after the old one").toHaveValue("");

  await page.getByRole("button", { name: "Copy the prompt" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("No JSON object found");
  await page.fill("#result", answerPrompt(await page.evaluate(() => navigator.clipboard.readText()), "own"));
  await page.getByRole("button", { name: "Check and continue" }).click();
  await expect(page.getByText("Is this what you're building?").first()).toBeVisible();
  await expect(page.locator("#result")).toHaveCount(0);
});
