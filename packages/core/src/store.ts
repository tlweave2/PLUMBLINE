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
