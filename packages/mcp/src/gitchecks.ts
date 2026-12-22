import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AgentFinding } from "@plumbline/core";

export type GitRunner = (args: string[], cwd: string) => Promise<{ code: number; stdout: string }>;

export const defaultGitRunner: GitRunner = (args, cwd) =>
  new Promise((resolve) => {
    execFile("git", args, { cwd, encoding: "utf8", maxBuffer: 20_000_000 }, (err: any, stdout) => {
      const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
      resolve({ code, stdout: stdout ?? "" });
    });
  });

const ROOT_AGENT_FILES = [
  "AGENTS.md", "CLAUDE.md", ".claude/CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md",
  "BUILD.md", ".env.example", ".claude/settings.json", ".github/copilot-instructions.md",
];

function agentFilesOnDisk(cwd: string): string[] {
  const out = new Set<string>();
  for (const f of ROOT_AGENT_FILES) if (fs.existsSync(path.join(cwd, f))) out.add(f);
  const rules = path.join(cwd, ".cursor", "rules");
  if (fs.existsSync(rules)) for (const f of fs.readdirSync(rules)) if (f.endsWith(".mdc")) out.add(`.cursor/rules/${f}`);
  const walk = (dir: string, rel: string) => {
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (["node_modules", ".git", "dist", ".next", "coverage", ".plumbline"].includes(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (rel && (e.name === "AGENTS.md" || e.name === "CLAUDE.md")) out.add(r);
    }
  };
  walk(cwd, "");
  return [...out].sort();
}

function parseProgressRows(md: string): { step: number; status: string; commit?: string }[] {
  const rows: { step: number; status: string; commit?: string }[] = [];
  for (const line of md.split(/\r?\n/)) {
    const m = /^\|\s*(?:Step\s+)?(\d+)\b[^|]*\|([^|]*)\|([^|]*)\|/.exec(line);
    if (!m) continue;
    const status = m[2].trim().toLowerCase();
    if (!/\bdone\b/.test(status)) continue;
    const commit = /`?([0-9a-f]{7,40})`?/i.exec(m[3])?.[1];
    rows.push({ step: Number(m[1]), status, commit });
  }
  return rows;
}

function stepFiles(buildSteps: string, step: number): string[] {
  const lines = buildSteps.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^##\\s+Step\\s+${step}:`).test(l));
  if (start < 0) return [];
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) { end = i; break; }
  const body = lines.slice(start + 1, end).join("\n");
  const fl = /^\s*[-*]\s*\*\*Files:\*\*\s*(.*)$/mi.exec(body)?.[1] ?? "";
  return [...fl.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((p) => /[./]/.test(p) || /\.\w+$/.test(p));
}

/** Git checks G1 to G4, P3 and P4 (DEC-29). */
export async function runGitChecks(runner: GitRunner = defaultGitRunner, cwd: string = process.cwd()): Promise<AgentFinding[]> {
  const out: AgentFinding[] = [];
  const add = (level: "block" | "warn" | "info", code: string, message: string, p?: string) => out.push({ level, code, message, ...(p ? { path: p } : {}) });
  const files = agentFilesOnDisk(cwd);
  const ls = await runner(["ls-files"], cwd);
  if (ls.code !== 0) return []; // not a git repo: no git facts, so no git findings (DEC-23)
  const tracked = new Set(ls.stdout.split(/\r?\n/).filter(Boolean));

  // G1: every agent file is tracked.
  for (const f of files) if (!tracked.has(f)) add("block", "G1", `Track ${f} in git.`, f);

  // G2: no agent file is matched by .gitignore.
  for (const f of files) {
    const r = await runner(["check-ignore", "--no-index", "--", f], cwd);
    if (r.code === 0 && r.stdout.trim()) add("block", "G2", `Stop ignoring ${f} in .gitignore.`, f);
  }

  // G3: no uncommitted changes to agent files.
  const st = await runner(["status", "--porcelain"], cwd);
  if (st.code === 0) {
    const set = new Set(files);
    for (const line of st.stdout.split(/\r?\n/).filter(Boolean)) {
      const p = line.slice(3).trim().replace(/^"|"$/g, "");
      const rel = p.includes(" -> ") ? p.split(" -> ")[1] : p;
      if (set.has(rel)) add("warn", "G3", `Commit or stash the uncommitted change to ${rel}.`, rel);
    }
  }

  // Default branch from origin/HEAD, else main.
  let branch = "main";
  const sym = await runner(["symbolic-ref", "refs/remotes/origin/HEAD"], cwd);
  if (sym.code === 0 && sym.stdout.trim()) branch = sym.stdout.trim().split("/").pop() || "main";

  // G4: local copy matches the default branch.
  for (const f of files) {
    const r = await runner(["diff", `origin/${branch}`, "--", f], cwd);
    if (r.code === 0 && r.stdout.trim()) add("warn", "G4", `${f} differs from origin/${branch}.`, f);
  }

  // P3 and P4: commits named in PROGRESS.md.
  let progress = "";
  let buildSteps = "";
  try { progress = fs.readFileSync(path.join(cwd, "PROGRESS.md"), "utf8"); } catch {}
  try { buildSteps = fs.readFileSync(path.join(cwd, "BUILD_STEPS.md"), "utf8"); } catch {}
  if (progress) {
    for (const row of parseProgressRows(progress)) {
      if (!row.commit) { add("block", "P3", `Step ${row.step} is marked done but names no commit.`, "PROGRESS.md"); continue; }
      const ex = await runner(["cat-file", "-e", `${row.commit}^{commit}`], cwd);
      if (ex.code !== 0) { add("block", "P3", `Step ${row.step} names commit ${row.commit}, which is not in the repo history.`, "PROGRESS.md"); continue; }
      const filesForStep = stepFiles(buildSteps, row.step);
      if (filesForStep.length) {
        const show = await runner(["show", "--name-only", "--pretty=format:", row.commit], cwd);
        const touched = new Set(show.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
        const hit = filesForStep.some((p) => touched.has(p) || [...touched].some((t) => t.startsWith(p.replace(/\/$/, "") + "/")));
        if (!hit) add("warn", "P4", `Commit ${row.commit} for step ${row.step} did not touch ${filesForStep.join(", ")}.`, "PROGRESS.md");
      }
    }
  }
  return out;
}
