#!/usr/bin/env node
// Proves the same commands Coolify's Railpack runs produce a working server.
// Assumes `npm run build:web` already ran. Prints "start check: ok" or "start check: FAIL reason".
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const port = 3999;
const dir = join(tmpdir(), `plumbline-start-check-${process.pid}`);
const env = { ...process.env, PORT: String(port), PLUMBLINE_DATA_DIR: dir };
delete env.DATABASE_URL;

const child = spawn("npm", ["run", "start", "-w", "apps/web"], {
  env,
  stdio: ["ignore", "ignore", "ignore"],
  shell: true,
  detached: process.platform !== "win32",
});

let done = false;
const kill = () => {
  if (done) return;
  done = true;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-child.pid);
  } catch {}
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
};

const finish = (ok, reason = "") => {
  kill();
  console.log(ok ? "start check: ok" : `start check: FAIL ${reason}`);
  process.exit(ok ? 0 : 1);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let last = "no answer yet";
for (let i = 0; i < 60; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    const j = await res.json().catch(() => ({}));
    if (j.ok === true && typeof j.commit === "string") finish(true);
    last = `health returned ok=${j.ok} commit=${typeof j.commit}`;
  } catch (e) {
    last = e instanceof Error ? e.message : String(e);
  }
  await sleep(1000);
}
finish(false, last);
