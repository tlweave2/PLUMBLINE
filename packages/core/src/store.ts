import { promises as fs } from "node:fs";
import path from "node:path";
import { appendLog, addQuestion, addDecision, parsePlan, type LogEntry, type Plan, type Question, type Decision } from "./plan.js";

/** Walk up from `start` to find BUILD.md (like git finds .git). */
export async function findBuildFile(start: string, name = "BUILD.md"): Promise<string | undefined> {
  let dir = path.resolve(start);
  for (;;) {
    const candidate = path.join(dir, name);
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      const parent = path.dirname(dir);
      if (parent === dir) return undefined;
      dir = parent;
    }
  }
}

/** File-backed plan with serialised writes so two agents can't clobber each other in-process. */
export class PlanStore {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(public readonly file: string) {}

  async read(): Promise<{ md: string; plan: Plan }> {
    const md = await fs.readFile(this.file, "utf8");
    return { md, plan: parsePlan(md) };
  }

  private async mutate<T>(fn: (md: string) => { md: string; result: T }): Promise<T> {
    const run = async () => {
      const md = await fs.readFile(this.file, "utf8");
      const out = fn(md);
      // write to a temp file then rename so a crash never leaves half a plan
      const tmp = `${this.file}.${process.pid}.tmp`;
      await fs.writeFile(tmp, out.md, "utf8");
      await fs.rename(tmp, this.file);
      return out.result;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }

  logChange(entry: LogEntry): Promise<LogEntry> {
    return this.mutate((md) => ({ md: appendLog(md, entry), result: entry }));
  }
  raiseQuestion(text: string, by: string, date: string): Promise<Question> {
    return this.mutate((md) => {
      const r = addQuestion(md, text, by, date);
      return { md: r.md, result: r.question };
    });
  }
  recordDecision(text: string, date: string): Promise<Decision> {
    return this.mutate((md) => {
      const r = addDecision(md, text, date);
      return { md: r.md, result: r.decision };
    });
  }
}

/* ---------------- local repository snapshot (for `plumbline-mcp generate`) ---------------- */
import { execFileSync } from "node:child_process";
import type { RepoSnapshot } from "./generate.js";

const SKIP = /(^|\/)(node_modules|\.git|dist|build|\.next|\.venv|__pycache__|coverage|\.plumbline)(\/|$)/;
const INTERESTING = ["README.md", "readme.md", "package.json", "pyproject.toml", "Cargo.toml", "go.mod", "requirements.txt", "CLAUDE.md", "AGENTS.md", "Gemfile", "pom.xml"];

export async function snapshotDir(dir: string): Promise<RepoSnapshot> {
  let tree: string[] = [];
  try {
    tree = execFileSync("git", ["ls-files"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 10_000_000 }).split("\n").filter(Boolean);
  } catch {
    const walk = async (d: string, rel = ""): Promise<void> => {
      for (const e of await fs.readdir(d, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (SKIP.test(r)) continue;
        if (e.isDirectory()) await walk(path.join(d, e.name), r);
        else tree.push(r);
        if (tree.length > 2000) return;
      }
    };
    await walk(dir);
  }
  tree = tree.filter((p) => !SKIP.test(p) && !/package-lock\.json$|\.lock$/.test(p));
  const files: Record<string, string> = {};
  for (const name of INTERESTING) {
    if (!tree.includes(name)) continue;
    try {
      files[name] = (await fs.readFile(path.join(dir, name), "utf8")).slice(0, 4000);
    } catch {}
  }
  let commits: string[] = [];
  try {
    commits = execFileSync("git", ["log", "-n", "40", "--pretty=%s"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
  } catch {}
  return { tree, files, commits };
}
