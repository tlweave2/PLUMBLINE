import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openFromEnv, healthFeatures } from "../src/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("the GitHub App manifest asks for the write permissions and events plans need", () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, "github-app-manifest.json"), "utf8"));
  assert.equal(m.public, true);
  assert.deepEqual(m.default_permissions, { contents: "write", pull_requests: "write", workflows: "write", secrets: "write", checks: "read", metadata: "read" });
  for (const e of ["pull_request", "push", "check_run", "installation_repositories"]) assert.ok(m.default_events.includes(e), e);
});

test("production refuses to start on local PGlite unless ONPLAN_DATA_DIR is set on purpose", async () => {
  await assert.rejects(() => openFromEnv({ NODE_ENV: "production" }), /DATABASE_URL must be set in production/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-db-"));
  const db = await openFromEnv({ NODE_ENV: "production", ONPLAN_DATA_DIR: dir });
  dbs.push(db);
  await db.query("select 1");
});

test("/health feature fields are booleans and labels, never secret values", () => {
  const h = healthFeatures({
    ANTHROPIC_API_KEY: "sk-ant-secret-value",
    ONPLAN_SECOND_MODEL: "deepseek-chat",
    ONPLAN_SECOND_BASE_URL: "https://api.deepseek.com/anthropic",
    ONPLAN_SECOND_API_KEY: "deepseek-secret-value",
    GITHUB_APP_ID: "1",
    GITHUB_APP_PRIVATE_KEY: "private-key-secret",
    GITHUB_WEBHOOK_SECRET: "webhook-secret",
    GITHUB_APP_CLIENT_ID: "client-id-value",
    GITHUB_APP_CLIENT_SECRET: "client-secret-value",
    ONPLAN_SESSION_SECRET: "session-secret-value",
    ONPLAN_PUBLIC_URL: "https://onplan.dev",
    ONPLAN_ADMIN_TOKEN: "admin-secret-value",
    DATABASE_URL: "postgres://user:pass@host/db",
  });
  assert.equal(h.ok, true);
  assert.equal(h.database, "postgres");
  for (const k of ["githubApp", "githubSignIn", "sessionSecret", "publicUrl"] as const) assert.equal(h[k], true, k);
  const text = JSON.stringify(h);
  for (const secret of ["sk-ant-secret-value", "deepseek-secret-value", "private-key-secret", "webhook-secret", "client-secret-value", "session-secret-value", "admin-secret-value", "user:pass"]) assert.ok(!text.includes(secret), secret);
  assert.equal(healthFeatures({}).database, "pglite");
  assert.equal("ai" in healthFeatures({ ANTHROPIC_API_KEY: "k" }), false, "onplan runs no AI of its own");
  assert.equal(healthFeatures({}).commit, "unknown");
});

test("the deploy guide only ever names main as the branch to deploy", () => {
  const md = fs.readFileSync(path.join(root, "docs/DEPLOY.md"), "utf8");
  assert.match(md, /^3\. Branch: `main`\.$/m);
  assert.doesNotMatch(md, /claude\/|overnight|PR #\d/);
});

test("the guide and /help say the same about where the plan goes", () => {
  for (const f of ["docs/USING.md", "apps/web/app/help/page.tsx"]) {
    const text = fs.readFileSync(path.join(root, f), "utf8");
    assert.match(text, /An empty repo, new or one you pick, gets the plan straight away as its first commits/, f);
    assert.match(text, /A repo with commits gets one pull request, and merging it locks the plan/, f);
  }
});
