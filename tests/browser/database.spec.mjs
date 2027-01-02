// Runs after everything else, because it cuts every database connection the server has.
import { test, expect } from "@playwright/test";
import pg from "pg";
import { BASE, signUp, createProject, uniq } from "./helpers.mjs";

test("the site keeps working after Postgres drops its connections", async ({ page }) => {
  await signUp(page);
  const db = new pg.Client({ connectionString: process.env.E2E_DATABASE });
  await db.connect();
  const cut = await db.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'`);
  expect(cut.rowCount).toBeGreaterThan(0);
  await db.end();
  await page.waitForTimeout(500);
  const name = uniq("After restart");
  await createProject(page, name);
  await page.goto(`${BASE}/dashboard`);
  await expect(page.getByText(name)).toBeVisible();
});
