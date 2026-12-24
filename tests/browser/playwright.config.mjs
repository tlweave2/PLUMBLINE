import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const preinstalled = "/opt/pw-browsers/chromium";

export default defineConfig({
  testDir: ".",
  projects: [
    { name: "site", testMatch: ["bugs.spec.mjs", "walk.spec.mjs", "review.spec.mjs", "ownai.spec.mjs"] },
    { name: "database", testMatch: "database.spec.mjs", dependencies: ["site"] },
  ],
  fullyParallel: true,
  workers: 4,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: "../../.onplan/browser-results",
  use: {
    baseURL: process.env.E2E_BASE,
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    launchOptions: existsSync(preinstalled) ? { executablePath: preinstalled } : {},
  },
});
