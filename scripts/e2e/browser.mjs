// Browser tests against a production-like server: real Postgres, NODE_ENV=production, the start command Coolify uses,
// every variable from .env.example, and no GitHub App settings. Needs `npm run build:web` first. Run with: npm run e2e:browser
// Postgres: set E2E_DATABASE_URL to an empty database, or have Docker running (a throwaway postgres:18 container is used).
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const win = process.platform === "win32";
const dir = mkdtempSync(join(tmpdir(), "onplan-browser-"));
const logFile = join(dir, "app.log");
const procs = [];
let container;

const freePort = () => new Promise((resolve, reject) => { const s = createServer(); s.on("error", reject); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (what, fn, tries = 200) => { for (let i = 0; i < tries; i++) { try { if (await fn()) return; } catch {} await sleep(250); } throw new Error(`${what} never came up`); };
const start = (cmd, args, env, out) => { const p = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", out ?? "inherit", out ?? "inherit"], detached: !win, shell: win }); procs.push(p); return p; };
const stop = () => {
  for (const p of procs) { try { if (win) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }); else process.kill(-p.pid); } catch {} }
  if (container) spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
};

async function database() {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  const r = spawnSync("docker", ["run", "-d", "-e", "POSTGRES_PASSWORD=e2e", "-p", "127.0.0.1::5432", "postgres:18"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`Set E2E_DATABASE_URL or start Docker. ${r.stderr ?? r.error ?? ""}`);
  container = r.stdout.trim();
  // The image starts a temporary server first; only the final one listens on TCP.
  await waitFor("Postgres", () => spawnSync("docker", ["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"], { stdio: "ignore" }).status === 0);
  const port = spawnSync("docker", ["port", container, "5432/tcp"], { encoding: "utf8" }).stdout.trim().split("\n")[0].split(":").pop();
  return `postgres://postgres:e2e@127.0.0.1:${port}/postgres`;
}

/** Every name in .env.example with its example value, the way they are filled in on the host. */
function exampleEnv() {
  const env = {};
  for (const line of readFileSync(join(root, ".env.example"), "utf8").split("\n")) { const m = /^([A-Z_0-9]+)=(.*)$/.exec(line.trim()); if (m) env[m[1]] = m[2]; }
  return env;
}

let code = 1;
try {
  const [port, mockPort, ownPort, databaseUrl] = await Promise.all([freePort(), freePort(), freePort(), database()]);
  const mock = `http://127.0.0.1:${mockPort}`;
  start("node", [join(here, "mocks.mjs")], { ...process.env, MOCK_PORT: String(mockPort) }, "ignore");
  const out = openSync(logFile, "a");
  const app = (port, env, log) => start("npm", ["run", "start", "-w", "apps/web"], {
    ...process.env, ...exampleEnv(), NODE_ENV: "production", PORT: String(port),
    ONPLAN_PUBLIC_URL: `http://onplan.localhost:${port}`, ONPLAN_SESSION_SECRET: "browser-secret-browser-secret",
    ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: mock, GITHUB_API_URL: mock, GITHUB_WEB_URL: mock,
    ONPLAN_SECOND_MODEL: "deepseek-chat", ONPLAN_SECOND_BASE_URL: mock, ONPLAN_SECOND_API_KEY: "test", ...env,
  }, log);
  app(port, { DATABASE_URL: databaseUrl, PLAN_WITH_SERVER_AI: "true" }, out);
  // As onplan runs by default: people plan with their own AI.
  app(ownPort, { DATABASE_URL: "", ONPLAN_DATA_DIR: join(dir, "own") }, openSync(join(dir, "own.log"), "a"));
  await waitFor("The mocks", async () => (await fetch(`${mock}/__seen`)).ok);
  await waitFor("The app", async () => (await fetch(`http://127.0.0.1:${port}/health`)).ok);
  await waitFor("The app without its own AI", async () => (await fetch(`http://127.0.0.1:${ownPort}/health`)).ok);
  const p = spawn("npx", ["playwright", "test", "--config", "tests/browser/playwright.config.mjs", ...process.argv.slice(2)], {
    cwd: root, stdio: "inherit", shell: win, env: { ...process.env, E2E_BASE: `http://onplan.localhost:${port}`, E2E_OWN: `http://onplan.localhost:${ownPort}`, E2E_WWW: `http://www.onplan.localhost:${port}`, E2E_DIRECT: `http://127.0.0.1:${port}`, E2E_APP_LOG: logFile, E2E_DATABASE: databaseUrl },
  });
  code = await new Promise((r) => p.on("exit", (c) => r(c ?? 1)));
  if (code) console.error(`\nLast server log lines:\n${readFileSync(logFile, "utf8").split("\n").slice(-40).join("\n")}`);
} catch (e) {
  console.error(e);
  try { console.error(readFileSync(logFile, "utf8").slice(-4000)); } catch {}
} finally {
  stop();
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
}
process.exit(code);
