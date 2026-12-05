import { createHash, randomBytes } from "node:crypto";
import {
  parsePlan, withLog, withQuestions, formatQuestion,
  type LogEntry, type Plan, type Question,
} from "@plumbline/core";
import type { PlanBackend } from "@plumbline/mcp";
import type { Db } from "./db.js";

export interface Team {
  id: string;
  name: string;
  slug: string;
  repo: string | null;
  planMd: string;
  planUpdatedAt: string | null;
  createdAt: string;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rand = (n: number) => randomBytes(n).toString("base64url");
const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export const MAX_PLAN_BYTES = 200_000;

function rowToTeam(r: any): Team {
  return { id: r.id, name: r.name, slug: r.slug, repo: r.repo, planMd: r.plan_md, planUpdatedAt: r.plan_updated_at, createdAt: r.created_at };
}

export class Hub {
  constructor(public readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  /* ------------------------------ teams ------------------------------ */

  async createTeam(name: string, repo?: string): Promise<{ team: Team; token: string }> {
    const clean = name.trim().slice(0, 80);
    if (!clean) throw new Error("Team name is required");
    const token = `plm_${rand(24)}`;
    const id = `t_${rand(9)}`;
    const slug = rand(12);
    await this.db.query(
      `insert into teams (id, name, slug, token_hash, repo, created_at) values ($1,$2,$3,$4,$5,$6)`,
      [id, clean, slug, sha(token), repo?.trim() || null, iso(this.now())],
    );
    await this.event(id, "team_created");
    return { team: (await this.teamBySlug(slug))!, token };
  }

  async teamByToken(token: string): Promise<Team | undefined> {
    const rows = await this.db.query(`select * from teams where token_hash = $1`, [sha(token)]);
    return rows[0] ? rowToTeam(rows[0]) : undefined;
  }
  async teamBySlug(slug: string): Promise<Team | undefined> {
    const rows = await this.db.query(`select * from teams where slug = $1`, [slug]);
    return rows[0] ? rowToTeam(rows[0]) : undefined;
  }
  async teamById(id: string): Promise<Team | undefined> {
    const rows = await this.db.query(`select * from teams where id = $1`, [id]);
    return rows[0] ? rowToTeam(rows[0]) : undefined;
  }
  async teamByRepo(repo: string): Promise<Team | undefined> {
    const rows = await this.db.query(`select * from teams where lower(repo) = lower($1) order by created_at limit 1`, [repo]);
    return rows[0] ? rowToTeam(rows[0]) : undefined;
  }
  async setRepo(teamId: string, repo: string) {
    await this.db.query(`update teams set repo = $2 where id = $1`, [teamId, repo]);
  }

  async event(teamId: string | null, type: string, meta: Record<string, unknown> = {}) {
    await this.db.query(`insert into events (team_id, type, at, meta) values ($1,$2,$3,$4)`, [teamId, type, iso(this.now()), JSON.stringify(meta)]);
  }

  /* ------------------------- reading the plan ------------------------- */

  private async logs(teamId: string): Promise<LogEntry[]> {
    const rows = await this.db.query(`select * from log_entries where team_id = $1 order by id`, [teamId]);
    return rows.map((r) => ({ time: r.at, author: r.author, milestone: r.milestone ?? undefined, summary: r.summary, files: JSON.parse(r.files) }));
  }
  private async questions(teamId: string): Promise<Question[]> {
    const rows = await this.db.query(`select * from questions where team_id = $1 order by number`, [teamId]);
    return rows.map((r) => ({ id: `Q${r.number}`, number: r.number, status: r.status, text: r.text, raisedBy: r.raised_by ?? undefined, date: r.raised_on ?? undefined, answer: r.answer ?? undefined }));
  }

  /** The team's BUILD.md with the shared agent log and questions merged in. */
  async merged(team: Team): Promise<{ md: string; plan: Plan }> {
    if (!team.planMd.trim()) throw new Error("No BUILD.md has been pushed for this team yet. Run `plumbline-mcp push` from your repo.");
    const [log, qs] = await Promise.all([this.logs(team.id), this.questions(team.id)]);
    const md = withQuestions(withLog(team.planMd, log), qs);
    return { md, plan: parsePlan(md) };
  }

  /* ------------------------- pushing the plan ------------------------- */

  /**
   * Store a plan pushed from a repo. Log entries and questions already in the
   * pushed file (e.g. written locally by an agent) are imported, de-duplicated.
   */
  async pushPlan(team: Team, md: string): Promise<{ imported: { log: number; questions: number } }> {
    if (Buffer.byteLength(md) > MAX_PLAN_BYTES) throw new Error("BUILD.md is too large");
    const plan = parsePlan(md);
    if (!plan.milestones.length && !plan.decisions.length) throw new Error("That does not look like a Plumbline BUILD.md (no milestones or decisions found)");
    await this.db.query(`update teams set plan_md = $2, plan_updated_at = $3 where id = $1`, [team.id, md, iso(this.now())]);

    let nLog = 0;
    const existing = new Set((await this.logs(team.id)).map((e) => `${e.time}|${e.author}|${e.summary}`));
    for (const e of plan.log) {
      if (existing.has(`${e.time}|${e.author}|${e.summary}`)) continue;
      await this.insertLog(team.id, e);
      nLog++;
    }

    let nQ = 0;
    const have = await this.questions(team.id);
    for (const q of plan.questions) {
      const same = have.find((h) => h.text === q.text);
      if (same) {
        if (same.status !== q.status || same.answer !== q.answer) {
          await this.db.query(`update questions set status=$3, answer=$4 where team_id=$1 and number=$2`, [team.id, same.number, q.status, q.answer ?? null]);
        }
        continue;
      }
      const taken = have.some((h) => h.number === q.number);
      const number = taken ? Math.max(0, ...have.map((h) => h.number), ...plan.questions.map((x) => x.number)) + 1 : q.number;
      await this.db.query(
        `insert into questions (team_id, number, text, status, raised_by, raised_on, answer) values ($1,$2,$3,$4,$5,$6,$7)`,
        [team.id, number, q.text, q.status, q.raisedBy ?? null, q.date ?? null, q.answer ?? null],
      );
      have.push({ ...q, number, id: `Q${number}` });
      nQ++;
    }
    await this.event(team.id, "plan_pushed", { log: nLog, questions: nQ });
    return { imported: { log: nLog, questions: nQ } };
  }

  private async insertLog(teamId: string, e: LogEntry) {
    await this.db.query(
      `insert into log_entries (team_id, at, author, milestone, summary, files) values ($1,$2,$3,$4,$5,$6)`,
      [teamId, e.time, e.author, e.milestone ?? null, e.summary, JSON.stringify(e.files)],
    );
  }

  /* ----------------------------- team page ----------------------------- */

  async teamView(slug: string) {
    const team = await this.teamBySlug(slug);
    if (!team) return undefined;
    const merged = team.planMd.trim() ? await this.merged(team) : undefined;
    const flags = await this.db.query(
      `select repo, pr_number, verdict, decision, reason, created_at from drift_checks
       where team_id = $1 and verdict <> 'ok' order by id desc limit 10`, [team.id]);
    const byAuthor = new Map<string, LogEntry[]>();
    for (const e of [...(merged?.plan.log ?? [])].reverse()) {
      const list = byAuthor.get(e.author) ?? [];
      if (list.length < 5) list.push(e);
      byAuthor.set(e.author, list);
    }
    return {
      team: { name: team.name, repo: team.repo, planUpdatedAt: team.planUpdatedAt },
      plan: merged?.plan,
      recent: [...(merged?.plan.log ?? [])].reverse().slice(0, 15),
      byAuthor: [...byAuthor.entries()].map(([author, entries]) => ({ author, entries })),
      openQuestions: (merged?.plan.questions ?? []).filter((q) => q.status === "open"),
      driftFlags: flags as { repo: string; pr_number: number; verdict: string; decision: string | null; reason: string; created_at: string }[],
    };
  }

  /* ----------------------- backend for the MCP tools ----------------------- */

  backendFor(team: Team): PlanBackend {
    const hub = this;
    return {
      async read() {
        const fresh = (await hub.teamById(team.id)) ?? team;
        await hub.event(team.id, "get_plan");
        return hub.merged(fresh);
      },
      async logChange(entry) {
        await hub.insertLog(team.id, entry);
        await hub.event(team.id, "log_change", { author: entry.author, milestone: entry.milestone ?? null });
        return entry;
      },
      async raiseQuestion(text, by, date) {
        const fresh = (await hub.teamById(team.id)) ?? team;
        const mdMax = Math.max(0, ...parsePlan(fresh.planMd).questions.map((q) => q.number));
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            const rows = await hub.db.query(
              `insert into questions (team_id, number, text, raised_by, raised_on)
               select $1, greatest(coalesce(max(number),0), $2) + 1, $3, $4, $5 from questions where team_id = $1
               returning number`,
              [team.id, mdMax, text.trim(), by, date],
            );
            const number = rows[0].number as number;
            await hub.event(team.id, "question_raised", { by });
            const q: Question = { id: `Q${number}`, number, status: "open", text: text.trim(), raisedBy: by, date };
            void formatQuestion;
            return q;
          } catch (e: any) {
            if (!/unique|duplicate/i.test(String(e?.message))) throw e;
          }
        }
        throw new Error("Could not allocate a question number, try again");
      },
    };
  }
}
