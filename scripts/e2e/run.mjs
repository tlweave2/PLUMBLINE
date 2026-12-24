// End-to-end check: starts mock GitHub + Anthropic, the built web app, then drives it like a user and like Claude.
// Needs `npm run build:web` first. Run with: npm run e2e. It uses PGlite, or Postgres when E2E_DATABASE_URL names an empty database.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const dir = mkdtempSync(join(tmpdir(), "onplan-e2e-"));
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const port = 3113;
const procs = [];
const run = (cmd, args, env, cwd = root, opts = {}) => { const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "inherit", "inherit"], ...opts }); procs.push(p); return p; };
const next = join(root, "node_modules", "next", "dist", "bin", "next"); // run directly: killing npx leaves the server behind on the port
const stop = () => {
  for (const p of procs) {
    if (process.platform === "win32" && p.pid) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
    else p.kill();
  }
  rmSync(dir, { recursive: true, force: true });
};
const waitFor = async (url) => { for (let i = 0; i < 100; i++) { try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 300)); } } throw new Error("never came up: " + url); };

try {
  run("node", [join(here, "mocks.mjs")], {});
  const app = (extra) => run(process.execPath, [next, "start", "-p", String(port)], {
    DATABASE_URL: process.env.E2E_DATABASE_URL ?? "", ONPLAN_DATA_DIR: join(dir, "server-ai"), ONPLAN_PUBLIC_URL: `http://localhost:${port}`, ONPLAN_SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret",
    GITHUB_APP_ID: "1", GITHUB_WEBHOOK_SECRET: "whsec", GITHUB_APP_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    ANTHROPIC_API_KEY: "test", GITHUB_APP_CLIENT_ID: "Iv1.e2e", GITHUB_APP_CLIENT_SECRET: "e2e-secret", GITHUB_WEB_URL: "http://localhost:3222", GITHUB_APP_SLUG: "onplan-e2e", ONPLAN_ADMIN_TOKEN: "admin-e2e", ONPLAN_DIGEST_ALLOW: "http://localhost:3222/slack/", GITHUB_API_URL: "http://localhost:3222", ANTHROPIC_BASE_URL: "http://localhost:3222", ONPLAN_SECOND_MODEL: "deepseek-chat", ONPLAN_SECOND_BASE_URL: "http://localhost:3222", ONPLAN_SECOND_API_KEY: "test", ...extra,
  }, join(root, "apps", "web"));
  const withServerAi = app({ PLAN_WITH_SERVER_AI: "true" });
  await waitFor(`http://localhost:${port}/api/health`);
  await waitFor("http://localhost:3222/__seen");
  const flow = run("node", [join(here, "flow.mjs")], { E2E_BASE: `http://localhost:${port}` });
  const code = await new Promise((r) => flow.on("exit", r));
  if (code) { stop(); process.exit(code); }
  const smoke = run("node", [join(root, "scripts", "live-smoke.mjs"), `http://localhost:${port}`], {});
  const smokeCode = await new Promise((r) => smoke.on("exit", r));
  if (smokeCode) { stop(); process.exit(smokeCode); }
  // The way onplan runs by default: people plan with their own AI. The key is still set, to show that it alone turns nothing on.
  const ended = new Promise((r) => withServerAi.on("exit", r));
  withServerAi.kill();
  await ended;
  app({ PLAN_WITH_SERVER_AI: "", ONPLAN_DATA_DIR: join(dir, "own-ai") });
  await waitFor(`http://localhost:${port}/api/health`);
  const own = run("node", [join(here, "ownai.mjs")], { E2E_BASE: `http://localhost:${port}` });
  const ownCode = await new Promise((r) => own.on("exit", r));
  stop();
  process.exit(ownCode ?? 1);
} catch (e) { console.error(e); stop(); process.exit(1); }
