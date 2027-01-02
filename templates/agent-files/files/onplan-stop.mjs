#!/usr/bin/env node
// onplan Stop hook: runs the current milestone's check and blocks the agent from stopping while it fails.
// If node is missing, Claude Code treats the failed hook command as a non-blocking error, so the agent is never trapped.
// Off switches: ONPLAN_STOP_HOOK=off in the environment, or a .onplan/stop-hook-off file in the repo.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function parseMilestones(md) {
  const lines = String(md ?? "").replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let inMs = false;
  const out = [];
  for (const line of lines) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) { inMs = h[1].trim().toLowerCase() === "milestones"; continue; }
    if (!inMs) continue;
    const m = /^\s*[-*]\s+\[([ xX])\]\s+\*\*(M\d+)\*\*\s+(.*)$/.exec(line);
    if (!m) continue;
    const parts = m[3].split(/\s+—\s+/);
    const ms = { id: m[2], title: parts[0].trim(), done: m[1].toLowerCase() === "x" };
    for (const p of parts.slice(1)) {
      const chk = /^check:\s*(.+)$/i.exec(p.trim());
      if (chk) ms.check = chk[1].trim();
    }
    out.push(ms);
  }
  return out;
}

export function isRunnableCheck(check) {
  if (!check) return false;
  const t = check.trim();
  return /^https?:\/\/\S+$/i.test(t) || /`[^`]+`/.test(t) || /^(npm|node|npx|pnpm|yarn|pytest|python|cargo|go|make|bash|sh)\b/.test(t);
}

export function checkCommand(check) {
  if (!check) return "";
  const t = check.trim();
  const m = /`([^`]+)`/.exec(t);
  return m ? m[1].trim() : t;
}

/** Steps PROGRESS.md shows as done, as milestone ids (step 2 is M2), read the same way as the CI milestone checks. */
export function progressDone(md) {
  const done = new Set();
  let status = -1;
  for (const l of String(md ?? "").split(/\r?\n/)) {
    const cells = l.split("|");
    if (/^\|\s*Step\s*\|/i.test(l)) status = cells.findIndex((c) => /^\s*status\s*$/i.test(c));
    const n = /^\|\s*(?:Step\s+)?(\d+)\b/i.exec(l)?.[1];
    if (n && status > 0 && /^\W*(done|completed?|passed)\b/i.test(cells[status] ?? "")) done.add(`M${n}`);
  }
  return done;
}

/**
 * The milestone this work is for. `merged` holds the milestones already done on the default branch:
 * a .onplan/current-milestone or branch name that points at one of those is left over from earlier
 * work, so the first milestone not done there is picked instead.
 */
export function pickMilestone(milestones, opts) {
  const merged = opts.merged ?? new Set();
  const open = (m) => !m.done && !merged.has(m.id);
  const named = (id) => {
    const m = milestones.find((x) => x.id === id);
    return m && open(m) ? m : undefined;
  };
  const current = (opts.currentMilestone ?? "").trim();
  if (/^M\d+$/.test(current) && named(current)) return named(current);
  const bm = /(?:^|[^a-z0-9])m(\d+)(?![0-9])/i.exec(opts.branch ?? "");
  if (bm && named(`M${bm[1]}`)) return named(`M${bm[1]}`);
  return milestones.find((m) => open(m) && isRunnableCheck(m.check));
}

function git(cwd, args) {
  return spawnSync("git", args, { cwd, encoding: "utf8", timeout: 20_000 });
}

function defaultBranch(cwd) {
  const sym = git(cwd, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
  if (sym.status === 0 && sym.stdout.trim()) return sym.stdout.trim().replace(/^origin\//, "");
  for (const b of ["main", "master"]) {
    if (git(cwd, ["rev-parse", "--verify", b]).status === 0) return b;
  }
  return "";
}

function nothingChanged(cwd) {
  const status = git(cwd, ["status", "--porcelain"]);
  if (status.status !== 0 || status.stdout.trim()) return false;
  const base = defaultBranch(cwd);
  if (!base) return false;
  const mb = git(cwd, ["merge-base", "HEAD", base]);
  if (mb.status !== 0 || !mb.stdout.trim()) return false;
  const ahead = git(cwd, ["rev-list", "--count", `${mb.stdout.trim()}..HEAD`]);
  return ahead.status === 0 && Number(ahead.stdout.trim()) === 0;
}

/**
 * PROGRESS.md as the default branch has it, so work merged earlier counts as done. Working on the
 * default branch itself, only what has been pushed counts, so a step just marked done is still checked.
 */
function mergedDone(cwd, branch) {
  const base = defaultBranch(cwd);
  if (!base) return new Set();
  let ref = base;
  if (branch === base) {
    const up = git(cwd, ["rev-parse", "--abbrev-ref", "@{upstream}"]);
    if (up.status !== 0 || !up.stdout.trim()) return new Set();
    ref = up.stdout.trim();
  }
  const r = git(cwd, ["show", `${ref}:PROGRESS.md`]);
  return r.status === 0 ? progressDone(r.stdout) : new Set();
}

function runCheck(command, cwd, timeoutMs) {
  const r = spawnSync(command, { shell: true, cwd, timeout: timeoutMs, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, env: process.env });
  let output = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (r.error) output += `${output ? "\n" : ""}${r.error.code === "ETIMEDOUT" ? `timed out after ${timeoutMs} ms` : r.error.message}`;
  return { passed: r.status === 0 && !r.error, tail: output.slice(-2000) };
}

function readState(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return {}; }
}

function writeState(file, state) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2) + "\n");
  } catch {}
}

async function report(milestone, command, passed, outputTail) {
  const url = process.env.ONPLAN_URL;
  const token = process.env.ONPLAN_TOKEN;
  if (!url || !token) return false;
  try {
    await fetch(`${url.replace(/\/$/, "")}/api/check-report`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ milestone, command, passed, outputTail }),
      signal: AbortSignal.timeout(5000),
    });
    return true;
  } catch {
    return false;
  }
}

export async function main(argv = process.argv.slice(2)) {
  const cursor = argv.includes("--cursor");
  let raw = "";
  try { for await (const c of process.stdin) raw += c; } catch {}
  let input = {};
  try { input = JSON.parse(raw || "{}"); } catch {}
  const cwd = input.cwd && fs.existsSync(input.cwd) ? input.cwd : process.cwd();
  if (process.env.ONPLAN_STOP_HOOK === "off") return 0;
  if (fs.existsSync(path.join(cwd, ".onplan", "stop-hook-off"))) return 0;

  const planPath = path.join(cwd, "BUILD.md");
  if (!fs.existsSync(planPath)) {
    process.stderr.write("onplan: no BUILD.md in this repo; stop hook skipped.\n");
    return 0;
  }
  if (nothingChanged(cwd)) return 0;
  const milestones = parseMilestones(fs.readFileSync(planPath, "utf8"));
  let current = "";
  try { current = fs.readFileSync(path.join(cwd, ".onplan", "current-milestone"), "utf8").trim(); } catch {}
  const branchRes = git(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const branch = branchRes.status === 0 ? branchRes.stdout.trim() : "";
  const merged = mergedDone(cwd, branch);
  const m = pickMilestone(milestones, { currentMilestone: current, branch, merged });
  if (/^M\d+$/.test(current) && m && current !== m.id && merged.has(current)) {
    process.stderr.write(`onplan: .onplan/current-milestone says ${current}, which is already done; checking ${m.id} instead.\n`);
  }
  if (!m) {
    process.stderr.write("onplan: no open milestone with a runnable check in BUILD.md; stop hook skipped.\n");
    return 0;
  }
  const command = checkCommand(m.check);
  if (!command) {
    process.stderr.write(`onplan: ${m.id} has no runnable check; stop hook skipped.\n`);
    return 0;
  }
  if (/^https?:\/\//i.test(command)) {
    process.stderr.write(`onplan: ${m.id} is a URL check; onplan runs it on merge.\n`);
    return 0;
  }

  const timeoutMs = Number(process.env.ONPLAN_STOP_TIMEOUT_MS) > 0 ? Number(process.env.ONPLAN_STOP_TIMEOUT_MS) : 9 * 60_000;
  let { passed, tail } = runCheck(command, cwd, timeoutMs);
  let failed = m;
  let failedCommand = command;
  // Milestones already merged must keep passing: work on this one can break them.
  if (passed && process.env.ONPLAN_STOP_EARLIER !== "off") {
    const seen = new Set([command]);
    for (const e of milestones) {
      if (!merged.has(e.id) || e.id === m.id || !isRunnableCheck(e.check)) continue;
      const cmd = checkCommand(e.check);
      if (!cmd || /^https?:\/\//i.test(cmd) || seen.has(cmd)) continue;
      seen.add(cmd);
      const r = runCheck(cmd, cwd, timeoutMs);
      if (!r.passed) {
        passed = false;
        tail = r.tail;
        failed = e;
        failedCommand = cmd;
        break;
      }
    }
  }
  const sessionId = String(input.session_id ?? "default");
  const statePath = path.join(cwd, ".onplan", "stop-hook-state.json");

  if (passed) {
    writeState(statePath, { sessionId, count: 0, milestone: m.id });
    await report(m.id, command, true, tail);
    return 0;
  }
  await report(failed.id, failedCommand, false, tail);
  const loopCount = Number(input.loop_count ?? 0);
  if (cursor && loopCount >= 3) {
    process.stderr.write(`onplan: the check for ${m.id} still fails after 3 tries; stopping so a person can look.\n`);
    return 0;
  }
  const prev = readState(statePath);
  let count = prev.sessionId === sessionId ? Number(prev.count ?? 0) : 0;
  if (!cursor) {
    if (input.stop_hook_active === true && count >= 3) {
      process.stderr.write(`onplan: the check for ${m.id} still fails after 3 tries; stopping so a person can look.\n`);
      return 0;
    }
    count += 1;
    writeState(statePath, { sessionId, count, milestone: m.id });
  }
  const hasReporter = !!(process.env.ONPLAN_URL && process.env.ONPLAN_TOKEN);
  const reason = [
    failed === m
      ? `The check for ${m.id} (${m.title}) failed: \`${command}\`.`
      : `${m.id}'s check passes, but ${failed.id} (${failed.title}), which is already done, now fails: \`${failedCommand}\`.`,
    `Last output:\n${tail || "(no output)"}`,
    "Fix it and run the check again. If the plan doesn't settle what's needed, call raise_question instead of guessing." +
      (hasReporter ? "" : " When you have run it again, then call report_check with the result."),
  ].join("\n\n");
  if (cursor) process.stdout.write(JSON.stringify({ followup_message: reason }) + "\n");
  else process.stdout.write(JSON.stringify({ decision: "block", reason }) + "\n");
  return 0;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().then((code) => process.exit(code ?? 0), (e) => { process.stderr.write(`onplan stop hook: ${e?.message ?? e}\n`); process.exit(0); });
}
