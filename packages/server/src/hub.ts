import { createHash, randomBytes } from "node:crypto";
import {
  parsePlan, withLog, withQuestions, setMilestoneDone, addDecision, addMilestone, lintPlan, healthText, agentFilesText, readiness, milestoneMissing,
  type LogEntry, type Plan, type Question, type Finding,
} from "@onplan/core";
import type { PlanBackend } from "@onplan/mcp";
import type { Db } from "./db.js";
import type { AgentFinding } from "@onplan/core";
import { recordAgentCheckReport } from "./milestones.js";


export interface Team {
  id: string;
  name: string;
  slug: string;
  repo: string | null;
  planMd: string;
  planUpdatedAt: string | null;
  createdAt: string;
  writeback: boolean;
  installationId: number | null;
  sourceOfTruth: "hosted" | "repo";
  /** When onplan last stored the agent token as the repo's ONPLAN_TOKEN secret. */
  secretSetAt: string | null;
}


export interface AgentFilesSummary { ready: boolean; block: number; warn: number }


const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rand = (n: number) => randomBytes(n).toString("base64url");
const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export const MAX_PLAN_BYTES = 200_000;

function rowToTeam(r: any): Team {
  return { id: r.id, name: r.name, slug: r.slug, repo: r.repo, planMd: r.plan_md, planUpdatedAt: r.plan_updated_at, createdAt: r.created_at, writeback: Number(r.writeback) === 1, installationId: r.installation_id == null ? null : Number(r.installation_id), sourceOfTruth: r.source_of_truth === "repo" ? "repo" : "hosted", secretSetAt: r.secret_set_at ?? null };
}

export class Hub {
  constructor(public readonly db: Db, public readonly now: () => Date = () => new Date()) {}
  today(): string { return this.now().toISOString().slice(0, 10); }

  /* ------------------------------ teams ------------------------------ */

  async createTeam(name: string, repo?: string, opts: { slug?: string; ownerId?: string } = {}): Promise<{ team: Team; token: string }> {
    const clean = name.trim().slice(0, 80);
    if (!clean) throw new Error("Give the project a name");
    if (repo?.trim() && (await this.teamByRepo(repo.trim()))) throw new Error(`${repo.trim()} is already linked to another project`);
    const token = `plm_${rand(24)}`;
    const id = `t_${rand(9)}`;
    const slug = opts.slug ?? rand(12);
    const values = [id, clean, slug, sha(token), repo?.trim() || null, iso(this.now()), "repo"];
    const insert = `insert into teams (id, name, slug, token_hash, repo, created_at, source_of_truth) values ($1,$2,$3,$4,$5,$6,$7)`;
    // One statement, so a failure never leaves a project without an owner.
    if (opts.ownerId) await this.db.query(`with t as (${insert} returning id) insert into memberships (user_id, team_id, role) select $8, id, 'owner' from t`, [...values, opts.ownerId]);
    else await this.db.query(insert, values);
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
  async setSecretSet(teamId: string, set: boolean): Promise<void> {
    await this.db.query(`update teams set secret_set_at = $2 where id = $1`, [teamId, set ? iso(this.now()) : null]);
  }

  async rename(teamId: string, name: string): Promise<void> {
    await this.db.query(`update teams set name = $2 where id = $1`, [teamId, name]);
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
    const other = await this.teamByRepo(repo);
    if (other && other.id !== teamId) throw new Error(`${repo} is already linked to another project`);
    await this.db.query(`update teams set installation_id = case when lower(repo) = lower($2::text) then installation_id end, secret_set_at = case when lower(repo) = lower($2::text) then secret_set_at end, repo = $2::text where id = $1`, [teamId, repo]);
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
    if (!team.planMd.trim()) throw new Error("No BUILD.md yet: this project has no finished plan. Make one on its onplan page, or with start_plan and next_task when the onplan connector offers them. To push one from a repo: onplan-mcp push.");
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
    if (!plan.milestones.length && !plan.decisions.length) throw new Error("That does not look like a onplan BUILD.md (no milestones or decisions found)");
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

  async insertLog(teamId: string, e: LogEntry) {
    await this.db.query(
      `insert into log_entries (team_id, at, author, milestone, summary, files) values ($1,$2,$3,$4,$5,$6)`,
      [teamId, e.time, e.author, e.milestone ?? null, e.summary, JSON.stringify(e.files)],
    );
  }

  /* --------------------------- project settings --------------------------- */

  async setTokenHash(teamId: string, token: string) {
    await this.db.query(`update teams set token_hash = $2 where id = $1`, [teamId, sha(token)]);
  }

  async storePlanCheck(teamId: string, report: { repo: string; commit: string; summary: string; findings: any[] }) {
    await this.db.query(
      `insert into plan_checks (team_id, created_at, repo, commit_sha, summary, findings) values ($1,$2,$3,$4,$5,$6)`,
      [teamId, iso(this.now()), report.repo, report.commit, report.summary, JSON.stringify(report.findings)],
    );
  }

  async latestPlanCheck(teamId: string): Promise<{ repo: string; commit: string; summary: string; findings: any[]; createdAt: string } | undefined> {
    const r = (await this.db.query(`select * from plan_checks where team_id = $1 order by id desc limit 1`, [teamId]))[0];
    if (!r) return undefined;
    return { repo: r.repo, commit: r.commit_sha, summary: r.summary, findings: JSON.parse(r.findings ?? "[]"), createdAt: r.created_at };
  }

  async setSourceOfTruth(teamId: string, value: "hosted" | "repo") {
    await this.db.query(`update teams set source_of_truth = $2 where id = $1`, [teamId, value]);
  }

  async setWriteback(teamId: string, on: boolean) {
    await this.db.query(`update teams set writeback = $2 where id = $1`, [teamId, on ? 1 : 0]);
  }
  async setInstallation(teamId: string, installationId: number) {
    await this.db.query(`update teams set installation_id = $2 where id = $1`, [teamId, installationId]);
  }


  raiseQuestion(team: Team, text: string, by: string, date: string): Promise<Question>;
  raiseQuestion(teamId: string, question: string): Promise<{ id: number }>;
  /** Allocate the next question number safely under concurrency. */
  async raiseQuestion(teamOrId: Team | string, text: string, by?: string, date?: string): Promise<Question | { id: number }> {
    if (typeof teamOrId === "string") {
      const team = await this.teamById(teamOrId);
      if (!team) throw new Error("Project not found");
      const q = await this.raiseQuestion(team, text, "agent", this.today());
      return { id: q.number };
    }
    const team = teamOrId;
    by = by ?? "agent";
    date = date ?? this.today();
    const fresh = (await this.teamById(team.id)) ?? team;
    const mdMax = Math.max(0, ...parsePlan(fresh.planMd).questions.map((q) => q.number));
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const rows = await this.db.query(
          `insert into questions (team_id, number, text, raised_by, raised_on)
           select $1, greatest(coalesce(max(number),0), $2) + 1, $3, $4, $5 from questions where team_id = $1
           returning number`,
          [team.id, mdMax, text.trim(), by, date],
        );
        const number = rows[0].number as number;
        await this.event(team.id, "question_raised", { by });
        const ps = (await this.db.query(`select state, choices, build_types from plan_sessions where team_id = $1`, [team.id]))[0];
        if (ps && ps.state === "locked") {
          const choices = JSON.parse(ps.choices ?? "[]");
          choices.push({ id: `question-${number}`, source: "scan", question: text.trim(), kind: "person", steps: [] });
          await this.db.query(`update plan_sessions set state = 'deciding', choices = $2, updated_at = $3 where team_id = $1`, [team.id, JSON.stringify(choices), iso(this.now())]);
          await this.event(team.id, "plan_new_choice", { question: number });
        }
        return { id: `Q${number}`, number, status: "open", text: text.trim(), raisedBy: by, date };
      } catch (e: any) {
        if (!/unique|duplicate/i.test(String(e?.message))) throw e;
      }
    }
    throw new Error("Could not allocate a question number, try again");
  }

  /** Newest-first feed of what happened on a project: agent log, flags, questions. */
  async activity(teamId: string, limit = 30): Promise<{ at: string; kind: "log" | "flag" | "question"; title: string; detail: string }[]> {
    const log = (await this.logs(teamId)).map((e) => ({ at: e.time, kind: "log" as const, title: `${e.author}${e.milestone ? ` on ${e.milestone}` : ""}`, detail: e.summary }));
    const flags = (await this.db.query(`select created_at, repo, pr_number, decision, reason from drift_checks where team_id = $1 and verdict <> 'ok' and verdict <> 'skipped'`, [teamId]))
      .map((r) => ({ at: r.created_at as string, kind: "flag" as const, title: `PR flagged: ${r.repo}#${r.pr_number}${r.decision ? ` (${r.decision})` : ""}`, detail: r.reason as string }));
    const qs = (await this.questions(teamId)).filter((q) => q.date).map((q) => ({ at: `${q.date}T00:00:00Z`, kind: "question" as const, title: `${q.raisedBy ?? "someone"} raised ${q.id}`, detail: q.text }));
    return [...log, ...flags, ...qs].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
  }

  /** Runtime context appended to get_plan: recent activity and what the plan is missing. */
  async extras(team: Team, plan: Plan): Promise<string> {
    const session = (await this.db.query(`select state from plan_sessions where team_id = $1`, [team.id]))[0];
    const health = lintPlan(plan, this.now());
    const parts: string[] = [];
    if (session && session.state !== "locked") parts.push("Plan not locked: don't start building yet.");
    const since = iso(new Date(this.now().getTime() - 3 * 86_400_000));
    const recent = (await this.activity(team.id, 8)).filter((a) => a.at >= since);
    if (recent.length) parts.push("Recent activity (last 3 days):\n" + recent.map((a) => `- ${a.at.slice(0, 10)} ${a.title}: ${a.detail.slice(0, 120)}`).join("\n"));
    if (health.some((f) => f.level === "warn")) parts.push(healthText(health));
    return parts.join("\n\n");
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
      health: (merged ? lintPlan(merged.plan, this.now()) : []) as Finding[],
      checked: Number((await this.db.query(`select count(*)::int n from drift_checks where team_id = $1 and verdict <> 'skipped'`, [team.id]))[0]?.n ?? 0),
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
        const m = await hub.merged(fresh);
        return { ...m, extras: await hub.extras(fresh, m.plan) };
      },
      async logChange(entry) {
        await hub.insertLog(team.id, entry);
        await hub.event(team.id, "log_change", { author: entry.author, milestone: entry.milestone ?? null });
        return entry;
      },
      async raiseQuestion(text, by, date) {
        const s = (await hub.db.query(`select state from plan_sessions where team_id = $1`, [team.id]))[0];
        const q = await hub.raiseQuestion(team, text, by, date);
        return s?.state === "locked" ? ({ ...q, stopWork: true } as any) : q;
      },
      reportCheck: (report) => recordAgentCheckReport(hub, team.id, report, "agent"),
    };
  }
}

/** POST /api/plan-check: agent token auth, validate PlanCheckReport, store it (DEC-82). */
export async function handlePlanCheck(hub: Hub, req: Request): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const team = token ? await hub.teamByToken(token) : undefined;
  if (!team) return Response.json({ error: "unauthorized" }, { status: 401 });
  let body: any;
  try { body = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
  if (!body || typeof body.repo !== "string" || typeof body.commit !== "string" || typeof body.summary !== "string" || !Array.isArray(body.findings)) {
    return Response.json({ error: "body must be { repo, commit, summary, findings }" }, { status: 400 });
  }
  for (const f of body.findings) {
    if (!f || typeof f.check !== "string" || typeof f.update !== "string" || typeof f.where !== "string" || typeof f.text !== "string") {
      return Response.json({ error: "each finding needs check, update, where and text" }, { status: 400 });
    }
  }
  if (!team.repo || body.repo.toLowerCase() !== team.repo.toLowerCase()) {
    return Response.json({ error: "repo does not match the project's linked repo" }, { status: 400 });
  }
  await hub.storePlanCheck(team.id, { repo: body.repo, commit: body.commit, summary: body.summary, findings: body.findings });
  await hub.event(team.id, "plan_check_report", { findings: body.findings.length });
  return Response.json({ stored: true });
}
