#!/usr/bin/env node
// onplan Stop hook: runs the current milestone's check and blocks the agent from stopping while it fails. For a step
// with "Done in the app" criteria it also waits for a passing report from the onplan-checker agent, and in one-shot
// mode (.onplan/run-all or ONPLAN_RUN_ALL=1) it sends the agent on to the next milestone until the plan is done.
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


/** The "Done in the app" line of a milestone's step in BUILD_STEPS.md (M3 is Step 3), when it has criteria. */
export function appCriteria(buildStepsMd, milestoneId) {
  const n = Number(String(milestoneId).slice(1));
  const part = String(buildStepsMd ?? "").replace(/\r\n/g, "\n").split(/^## Step\s+/m).slice(1).find((p) => new RegExp(`^${n}\\s*[:.]`).test(p));
  const line = part ? /^-\s+\*\*Done in the app:\*\*\s*(.*)$/m.exec(part)?.[1]?.trim() ?? "" : "";
  return line && !/^none\b/i.test(line) ? line : "";
}

/** The pass marks in .claude/agents/onplan-checker.md: every criterion, function 8 or more, the rest 6 or more. */
export const PASS_MARKS = { function: 8, craft: 6, design: 6, depth: 6 };

/** The pass marks SPEC.md sets under "## How the checker grades" ("- **Challenge (pass 7):** ..."), or the defaults. */
export function gradeMarks(specMd) {
  const part = String(specMd ?? "").replace(/\r\n/g, "\n").split(/^## /m).find((p) => /^How the checker grades\b/i.test(p));
  const marks = {};
  for (const line of (part ?? "").split("\n")) {
    const g = /^-\s+\*\*([^*(]+?)\s*\(pass\s+(\d+)\)/i.exec(line.trim());
    if (g) marks[g[1].trim().toLowerCase()] = Number(g[2]);
  }
  return Object.keys(marks).length ? marks : { ...PASS_MARKS };
}

/** Whether a checker report passes, worked out here from its parts rather than taken from the report. */
export function judgeReport(r, marks = PASS_MARKS) {
  const problems = [];
  const criteria = Array.isArray(r?.criteria) ? r.criteria : [];
  if (!criteria.length) problems.push("the report lists no criteria");
  for (const c of criteria) if (c?.pass !== true) problems.push(`criterion ${c?.n ?? "?"} failed: ${c?.text ?? ""}${c?.saw ? ` (saw: ${c.saw})` : ""}`);
  const scores = Object.fromEntries(Object.entries(r?.scores ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const why = Object.fromEntries(Object.entries(r?.why ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  for (const [k, min] of Object.entries(marks)) {
    const v = Number(scores[k]);
    if (!(v >= min)) problems.push(`${k} scored ${Number.isFinite(v) ? v : "nothing"}, under ${min}${why[k] ? `: ${why[k]}` : ""}`);
  }
  return { passed: problems.length === 0, problems, bugs: Array.isArray(r?.bugs) ? r.bugs.map(String) : [] };
}

/** Files changed since the checker's commit, leaving out PROGRESS.md and .onplan/. */
function changedSince(cwd, commit) {
  const out = new Set();
  const diff = git(cwd, ["diff", "--name-only", commit]);
  if (diff.status !== 0) return ["(the report's commit isn't in this repo)"];
  for (const f of diff.stdout.split("\n")) if (f.trim()) out.add(f.trim());
  const untracked = git(cwd, ["ls-files", "--others", "--exclude-standard"]);
  for (const f of (untracked.stdout ?? "").split("\n")) if (f.trim()) out.add(f.trim());
  return [...out].filter((f) => f !== "PROGRESS.md" && !f.startsWith(".onplan/"));
}

/** What still stands between this milestone and done in the app: null when the checker's report passes. */
export function checkerGate(cwd, m, buildStepsMd, specMd = "") {
  if (!appCriteria(buildStepsMd, m.id)) return null;
  const file = path.join(cwd, ".onplan", "checks", `${m.id}.json`);
  const ask = `Ask the onplan-checker agent to check ${m.id} (in Claude Code, the Task tool with subagent onplan-checker and the prompt "Check ${m.id}"). It opens the app in a browser, does each "Done in the app" criterion and writes .onplan/checks/${m.id}.json.`;
  let r;
  try { r = JSON.parse(fs.readFileSync(file, "utf8")); } catch {
    return { kind: "missing", text: `${m.id}'s check passes, but nobody has checked it in the running app yet. Commit the work, then: ${ask}` };
  }
  const changed = r?.commit ? changedSince(cwd, String(r.commit)) : ["(the report has no commit)"];
  if (changed.length) return { kind: "stale", text: `The checker's report for ${m.id} is older than the code: ${changed.slice(0, 5).join(", ")} changed since. Commit, then: ${ask}` };
  const j = judgeReport(r, gradeMarks(specMd));
  if (j.passed) return null;
  return { kind: "failed", commit: String(r.commit), text: [`The checker failed ${m.id} in the running app.`, ...j.problems.map((p) => `- ${p}`), ...(j.bugs.length ? ["Bugs it found:", ...j.bugs.slice(0, 15).map((b) => `- ${b}`)] : []), `Fix them, commit, and ${ask.charAt(0).toLowerCase()}${ask.slice(1)}`].join("\n") };
}

/** What a milestone's step says a person must do, or "" when it needs nobody ("No", "None"). */
export function needsPerson(buildStepsMd, milestoneId) {
  const n = Number(String(milestoneId).slice(1));
  const part = String(buildStepsMd ?? "").replace(/\r\n/g, "\n").split(/^## Step\s+/m).slice(1).find((p) => new RegExp(`^${n}\\s*[:.]`).test(p));
  const line = part ? /^-\s+\*\*Needs a person:\*\*\s*(.*)$/m.exec(part)?.[1]?.trim() ?? "" : "";
  return line && !/^(no|none|nobody|nothing)\b/i.test(line) ? line : "";
}

/** One-shot mode: .onplan/run-all or ONPLAN_RUN_ALL=1 keeps the agent going until every milestone is done. */
export function runAllNext(cwd, milestones, m, buildStepsMd = "") {
  if (process.env.ONPLAN_RUN_ALL !== "1" && !fs.existsSync(path.join(cwd, ".onplan", "run-all"))) return null;
  let done = new Set();
  try { done = progressDone(fs.readFileSync(path.join(cwd, "PROGRESS.md"), "utf8")); } catch {}
  // A step that waits on a person (approving a mockup, playing a build) ends the run there: they answer, then it goes on.
  const person = needsPerson(buildStepsMd, m.id);
  if (person) {
    process.stderr.write(`onplan: ${m.id} needs a person (${person}); stopping the run here.\n`);
    return null;
  }
  if (!done.has(m.id)) return `${m.id} passes. Set its step's Status to done in PROGRESS.md and commit, then go on to the next milestone.`;
  const next = milestones.find((x) => !x.done && !done.has(x.id));
  if (!next) return null;
  return `${m.id} is done. Keep going with the whole plan: write ${next.id} to .onplan/current-milestone, build Step ${next.id.slice(1)} of BUILD_STEPS.md (${next.title}), run its check, commit, and have the onplan-checker agent check it in the app.`;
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
    await report(m.id, command, true, tail);
    // The tests pass; the milestone is done only when the checker has seen it work in the running app too.
    let buildSteps = "";
    try { buildSteps = fs.readFileSync(path.join(cwd, "BUILD_STEPS.md"), "utf8"); } catch {}
    let spec = "";
    try { spec = fs.readFileSync(path.join(cwd, "SPEC.md"), "utf8"); } catch {}
    const gate = process.env.ONPLAN_CHECKER === "off" ? null : checkerGate(cwd, m, buildSteps, spec);
    if (gate) {
      // Count each failed report once (by its commit), so stopping again without a new check doesn't use up a round.
      const prev = readState(statePath);
      const same = prev.sessionId === sessionId && prev.milestone === m.id;
      const failedCommits = same && Array.isArray(prev.failedCommits) ? prev.failedCommits : [];
      if (gate.kind === "failed" && gate.commit && !failedCommits.includes(gate.commit)) failedCommits.push(gate.commit);
      const rounds = Number(process.env.ONPLAN_CHECKER_ROUNDS) > 0 ? Number(process.env.ONPLAN_CHECKER_ROUNDS) : 3;
      if (gate.kind === "failed" && failedCommits.length > rounds) {
        writeState(statePath, { sessionId, count: 0, milestone: m.id, failedCommits });
        process.stderr.write(`onplan: the checker has failed ${m.id} ${failedCommits.length} times; stopping so a person can look.\n`);
        return 0;
      }
      writeState(statePath, { sessionId, count: 0, milestone: m.id, failedCommits });
      const text = gate.text;
      if (cursor) process.stdout.write(JSON.stringify({ followup_message: text }) + "\n");
      else process.stdout.write(JSON.stringify({ decision: "block", reason: text }) + "\n");
      return 0;
    }
    writeState(statePath, { sessionId, count: 0, milestone: m.id });
    const next = runAllNext(cwd, milestones, m, buildSteps);
    if (next) {
      if (cursor) process.stdout.write(JSON.stringify({ followup_message: next }) + "\n");
      else process.stdout.write(JSON.stringify({ decision: "block", reason: next }) + "\n");
    }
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
