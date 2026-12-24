import { createHash, randomBytes } from "node:crypto";
import {
  parsePlan, withLog, withQuestions, setMilestoneDone, addDecision, addMilestone, lintPlan, healthText, agentFilesText, readiness, milestoneMissing,
  type LogEntry, type Plan, type Question, type Finding,
} from "@onplan/core";
import type { PlanBackend, ClaimResult } from "@onplan/mcp";
import type { Db } from "./db.js";
import type { AgentCheckResult } from "./agentcheck.js";
import type { AgentFinding } from "@onplan/core";
import type { RaceResult } from "@onplan/mcp";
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
  digestSlack: string | null;
  digestEmail: boolean;
  lastDigestAt: string | null;
  sourceOfTruth: "hosted" | "repo";
  /** When onplan last stored the agent token as the repo's ONPLAN_TOKEN secret. */
  secretSetAt: string | null;
  deployKind: "none" | "coolify" | "github";
  coolifyUrl: string | null;
  coolifyTokenEnc: string | null;
  coolifyAppUuid: string | null;
  coolifyHookHash: string | null;
}

export const CLAIM_TTL_MS = 4 * 3600_000;

export interface AgentFilesSummary { ready: boolean; block: number; warn: number }

export interface Claim { milestone: string; claimant: string; claimedAt: string; expiresAt: string }
export interface Proposal { id: number; kind: "complete_milestone" | "add_decision" | "raise_question" | "add_milestone"; payload: Record<string, string>; reason: string; source: string; status: string; createdAt: string }

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rand = (n: number) => randomBytes(n).toString("base64url");
const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export const MAX_PLAN_BYTES = 200_000;

function rowToTeam(r: any): Team {
  return { id: r.id, name: r.name, slug: r.slug, repo: r.repo, planMd: r.plan_md, planUpdatedAt: r.plan_updated_at, createdAt: r.created_at, writeback: Number(r.writeback) === 1, installationId: r.installation_id == null ? null : Number(r.installation_id), digestSlack: r.digest_slack ?? null, digestEmail: Number(r.digest_email) === 1, lastDigestAt: r.last_digest_at ?? null, sourceOfTruth: r.source_of_truth === "repo" ? "repo" : "hosted", secretSetAt: r.secret_set_at ?? null, deployKind: r.deploy_kind === "coolify" ? "coolify" : r.deploy_kind === "github" ? "github" : "none", coolifyUrl: r.coolify_url ?? null, coolifyTokenEnc: r.coolify_token_enc ?? null, coolifyAppUuid: r.coolify_app_uuid ?? null, coolifyHookHash: r.coolify_hook_hash ?? null };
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
  async setDigest(teamId: string, slack: string | null, email: boolean) {
    await this.db.query(`update teams set digest_slack = $2, digest_email = $3 where id = $1`, [teamId, slack, email ? 1 : 0]);
  }
  async markDigestSent(teamId: string, at: string) {
    await this.db.query(`update teams set last_digest_at = $2 where id = $1`, [teamId, at]);
  }

  async storeAgentCheck(teamId: string, result: AgentCheckResult) {
    await this.db.query(
      `insert into agent_checks (team_id, created_at, repo, ref, commit_sha, findings) values ($1,$2,$3,$4,$5,$6)`,
      [teamId, iso(this.now()), result.repo, result.ref, result.commitSha, JSON.stringify(result.findings)],
    );
  }
  async latestAgentCheck(teamId: string): Promise<AgentCheckResult | undefined> {
    const r = (await this.db.query(`select * from agent_checks where team_id = $1 order by id desc limit 1`, [teamId]))[0];
    if (!r) return undefined;
    return { repo: r.repo, ref: r.ref, commitSha: r.commit_sha, findings: JSON.parse(r.findings) };
  }
  async agentFilesSummary(teamId: string): Promise<{ summary: AgentFilesSummary; findings: AgentFinding[] }> {
    const check = await this.latestAgentCheck(teamId);
    const findings = check?.findings ?? [];
    const r = readiness(findings);
    return { summary: { ready: r.ready, block: r.block, warn: r.warn }, findings };
  }

  async storeRaceResults(teamId: string, results: RaceResult[]) {
    for (const r of results) {
      await this.db.query(
        `insert into races (team_id, created_at, step, agent, passed, seconds, cost_usd, input_tokens, output_tokens, files, added, removed, branch, exit_code, timed_out)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [teamId, iso(this.now()), String(r.step), r.agent, r.passed ? 1 : 0, Math.round(r.seconds), r.costUsd, r.inputTokens, r.outputTokens, JSON.stringify(r.files ?? []), r.added ?? 0, r.removed ?? 0, r.branch, r.exitCode ?? 0, r.timedOut ? 1 : 0],
      );
    }
  }

  async recentRaceResults(teamId: string): Promise<RaceResult[]> {
    const rows = await this.db.query(`select * from races where team_id = $1 order by id desc limit 20`, [teamId]);
    return rows.map((r) => ({
      step: /^\d+$/.test(String(r.step)) ? Number(r.step) : r.step,
      agent: r.agent,
      passed: Number(r.passed) === 1,
      seconds: Number(r.seconds),
      costUsd: r.cost_usd == null ? null : Number(r.cost_usd),
      inputTokens: r.input_tokens == null ? null : Number(r.input_tokens),
      outputTokens: r.output_tokens == null ? null : Number(r.output_tokens),
      files: JSON.parse(r.files ?? "[]"),
      added: Number(r.added),
      removed: Number(r.removed),
      branch: r.branch,
      exitCode: Number(r.exit_code),
      timedOut: Number(r.timed_out) === 1,
    }));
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

  async setDeployConfig(teamId: string, cfg: { deployKind: "none" | "coolify" | "github"; coolifyUrl?: string | null; coolifyTokenEnc?: string | null; coolifyAppUuid?: string | null; coolifyHookHash?: string | null }) {
    await this.db.query(
      `update teams set deploy_kind = $2, coolify_url = $3, coolify_token_enc = $4, coolify_app_uuid = $5, coolify_hook_hash = $6 where id = $1`,
      [teamId, cfg.deployKind, cfg.coolifyUrl ?? null, cfg.coolifyTokenEnc ?? null, cfg.coolifyAppUuid ?? null, cfg.coolifyHookHash ?? null],
    );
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

  /* -------------------------------- claims -------------------------------- */

  async activeClaims(teamId: string): Promise<Claim[]> {
    const rows = await this.db.query(
      `select milestone, claimant, claimed_at, expires_at from claims where team_id = $1 and released_at is null and expires_at > $2 order by id`,
      [teamId, iso(this.now())],
    );
    return rows.map((r) => ({ milestone: r.milestone, claimant: r.claimant, claimedAt: r.claimed_at, expiresAt: r.expires_at }));
  }

  async claim(team: Team, milestone: string, who: string, action: "claim" | "release"): Promise<ClaimResult> {
    const fresh = (await this.teamById(team.id)) ?? team;
    const plan = parsePlan(fresh.planMd);
    const m = plan.milestones.find((x) => x.id === milestone);
    if (!m) return { ok: false, message: `Unknown milestone ${milestone}. Known: ${plan.milestones.map((x) => x.id).join(", ") || "none"}.` };
    const nowIso = iso(this.now());

    if (action === "release") {
      const r = await this.db.query(
        `update claims set released_at = $4 where team_id = $1 and milestone = $2 and lower(claimant) = lower($3) and released_at is null returning id`,
        [team.id, milestone, who, nowIso],
      );
      return r.length ? { ok: true, message: `Released ${milestone}.` } : { ok: false, message: `You don't hold a claim on ${milestone}.` };
    }

    if (m.done) return { ok: false, message: `${milestone} (${m.title}) is already done. Pick another milestone.` };
    const expires = iso(new Date(this.now().getTime() + CLAIM_TTL_MS));
    const active = (await this.activeClaims(team.id)).find((c) => c.milestone === milestone);
    if (active && active.claimant.toLowerCase() !== who.toLowerCase()) return this.conflict(active);
    if (active) {
      await this.db.query(`update claims set expires_at = $4 where team_id = $1 and milestone = $2 and lower(claimant) = lower($3) and released_at is null`, [team.id, milestone, who, expires]);
      return { ok: true, message: `Still yours: ${milestone} ${m.title}. Claim extended to ${expires}.` };
    }
    const ins = await this.db.query(`insert into claims (team_id, milestone, claimant, claimed_at, expires_at) values ($1,$2,$3,$4,$5) returning id`, [team.id, milestone, who, nowIso, expires]);
    // two agents racing: the earliest active claim wins, the loser backs out
    const winner = (await this.db.query(`select id, claimant from claims where team_id = $1 and milestone = $2 and released_at is null and expires_at > $3 order by id limit 1`, [team.id, milestone, nowIso]))[0];
    if (winner && winner.id !== ins[0].id) {
      await this.db.query(`delete from claims where id = $1`, [ins[0].id]);
      return this.conflict({ milestone, claimant: winner.claimant, claimedAt: nowIso, expiresAt: expires });
    }
    await this.event(team.id, "claim", { milestone });
    return { ok: true, message: `Claimed ${milestone} ${m.title} until ${expires}. Call log_change on it to keep the claim alive, or claim_milestone with action release when you stop.` };
  }
  private conflict(c: Claim): ClaimResult {
    return { ok: false, message: `${c.milestone} is already claimed by ${c.claimant} (since ${c.claimedAt}, expires ${c.expiresAt}). Pick another milestone or ask them.` };
  }
  private async releaseAll(teamId: string, milestone: string) {
    await this.db.query(`update claims set released_at = $3 where team_id = $1 and milestone = $2 and released_at is null`, [teamId, milestone, iso(this.now())]);
  }

  /* ------------------------------ proposals ------------------------------ */

  async addProposal(teamId: string, kind: Proposal["kind"], payload: Record<string, string>, reason: string, source: string): Promise<boolean> {
    const body = JSON.stringify(payload);
    const dup = await this.db.query(`select 1 from proposals where team_id = $1 and kind = $2 and payload = $3 and status = 'open'`, [teamId, kind, body]);
    if (dup.length) return false;
    await this.db.query(`insert into proposals (team_id, kind, payload, reason, source, created_at) values ($1,$2,$3,$4,$5,$6)`, [teamId, kind, body, reason.slice(0, 400), source, iso(this.now())]);
    return true;
  }
  async openProposals(teamId: string): Promise<Proposal[]> {
    const rows = await this.db.query(`select * from proposals where team_id = $1 and status = 'open' order by id`, [teamId]);
    return rows.map((r) => ({ id: r.id, kind: r.kind, payload: JSON.parse(r.payload), reason: r.reason, source: r.source, status: r.status, createdAt: r.created_at }));
  }
  async dismissProposal(teamId: string, id: number): Promise<boolean> {
    return (await this.db.query(`update proposals set status = 'dismissed' where id = $1 and team_id = $2 and status = 'open' returning id`, [id, teamId])).length > 0;
  }
  /** Apply one proposal to the hosted plan. A human always triggers this. */
  async applyProposal(teamId: string, id: number): Promise<string> {
    const rows = await this.db.query(`select * from proposals where id = $1 and team_id = $2 and status = 'open'`, [id, teamId]);
    if (!rows.length) throw new Error("That proposal is no longer open");
    const p = rows[0];
    const payload = JSON.parse(p.payload) as Record<string, string>;
    const team = (await this.teamById(teamId))!;
    let summary: string;
    if (p.kind === "complete_milestone") {
      const plan = parsePlan(team.planMd);
      const ms = plan.milestones.find((m) => m.id === payload.milestone);
      if (!ms) throw new Error(`No milestone ${payload.milestone} in plan`);
      const missing = milestoneMissing(plan, ms);
      if (missing.length) throw new Error(`Milestone ${ms.id} is not done yet: ${missing.join("; ")}`);
      const md = setMilestoneDone(team.planMd, payload.milestone, true);
      await this.db.query(`update teams set plan_md = $2, plan_updated_at = $3 where id = $1`, [teamId, md, iso(this.now())]);
      await this.releaseAll(teamId, payload.milestone);
      summary = `Marked ${payload.milestone} done`;
    } else if (p.kind === "add_milestone") {
      const r = addMilestone(team.planMd, payload.title, payload.doneWhen);
      await this.db.query(`update teams set plan_md = $2, plan_updated_at = $3 where id = $1`, [teamId, r.md, iso(this.now())]);
      summary = `Added ${r.milestone.id}`;
    } else if (p.kind === "add_decision") {
      const r = addDecision(team.planMd, payload.text, this.today());
      await this.db.query(`update teams set plan_md = $2, plan_updated_at = $3 where id = $1`, [teamId, r.md, iso(this.now())]);
      summary = `Recorded ${r.decision.id}`;
    } else {
      const q = await this.raiseQuestion(team, payload.text, "onplan", this.today());
      summary = `Raised ${q.id}`;
    }
    await this.db.query(`update proposals set status = 'applied' where id = $1`, [id]);
    await this.event(teamId, "proposal_applied", { kind: p.kind });
    return summary;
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
          const owner = (await this.db.query(`select user_id from memberships where team_id = $1 and role = 'owner' limit 1`, [team.id]))[0]?.user_id;
          if (owner) await this.db.query(`insert into lessons (team_id, created_at, user_id, build_types, question, step_title) values ($1,$2,$3,$4,$5,$6)`, [team.id, iso(this.now()), owner, ps.build_types ?? "[]", text.trim().slice(0, 1000), "During the build"]);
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

  /** Runtime context appended to get_plan: who holds what, and what the plan is missing. */
  async extras(team: Team, plan: Plan): Promise<string> {
    const claims = await this.activeClaims(team.id);
    const session = (await this.db.query(`select state from plan_sessions where team_id = $1`, [team.id]))[0];
    const health = lintPlan(plan, this.now());
    const parts: string[] = [];
    if (session && session.state !== "locked") parts.push("Plan not locked: don't start building yet.");
    if (claims.length) parts.push("Active claims:\n" + claims.map((c) => `- ${c.milestone} — ${c.claimant} (since ${c.claimedAt})`).join("\n"));
    const since = iso(new Date(this.now().getTime() - 3 * 86_400_000));
    const recent = (await this.activity(team.id, 8)).filter((a) => a.at >= since);
    if (recent.length) parts.push("Recent activity (last 3 days):\n" + recent.map((a) => `- ${a.at.slice(0, 10)} ${a.title}: ${a.detail.slice(0, 120)}`).join("\n"));
    if (health.some((f) => f.level === "warn")) parts.push(healthText(health));
    const check = await this.latestAgentCheck(team.id);
    parts.push(agentFilesText(check?.findings ?? []));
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
      claims: await this.activeClaims(team.id),
      proposals: await this.openProposals(team.id),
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
        if (entry.milestone) {
          await hub.db.query(
            `update claims set expires_at = $4 where team_id = $1 and milestone = $2 and lower(claimant) = lower($3) and released_at is null`,
            [team.id, entry.milestone, entry.author, iso(new Date(hub.now().getTime() + CLAIM_TTL_MS))],
          );
        }
        await hub.event(team.id, "log_change", { author: entry.author, milestone: entry.milestone ?? null });
        return entry;
      },
      async raiseQuestion(text, by, date) {
        const s = (await hub.db.query(`select state from plan_sessions where team_id = $1`, [team.id]))[0];
        const q = await hub.raiseQuestion(team, text, by, date);
        return s?.state === "locked" ? ({ ...q, stopWork: true } as any) : q;
      },
      claim: (milestone, who, action) => hub.claim(team, milestone, who, action),
      reportCheck: (report) => recordAgentCheckReport(hub, team.id, report, "agent"),
    };
  }
}

/** POST /api/races: agent token auth, validate results, store them (DEC-49). */
export async function handleRaceUpload(hub: Hub, req: Request): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const team = token ? await hub.teamByToken(token) : undefined;
  if (!team) return Response.json({ error: "unauthorized" }, { status: 401 });
  let body: any;
  try { body = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
  const results = body?.results;
  if (!Array.isArray(results) || results.length === 0) return Response.json({ error: "results must be a non-empty array" }, { status: 400 });
  for (const r of results) {
    if (!r || r.step === undefined || typeof r.agent !== "string" || typeof r.passed !== "boolean" || typeof r.seconds !== "number" || typeof r.branch !== "string") {
      return Response.json({ error: "each result needs step, agent, passed, seconds and branch" }, { status: 400 });
    }
  }
  await hub.storeRaceResults(team.id, results as RaceResult[]);
  await hub.event(team.id, "race_upload", { results: results.length });
  return Response.json({ stored: results.length });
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
