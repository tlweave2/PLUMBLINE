import { formatSnapshot, generatePlan, generatedGaps, draftDesign, completeDesignPlan, type DesignItem, type Finding, type Llm } from "@onplan/core";
import type { Hub, Team } from "./hub.js";
import { repoDefaultBranch, type GithubApi } from "./github.js";
import { meteredLlm } from "./usage.js";

export interface GenerateOptions {
  description?: string;
  /** Read the project's linked repo to ground the plan. */
  fromRepo?: boolean;
  github?: GithubApi;
  /** Replace an existing plan. Off by default so nobody loses edits. */
  overwrite?: boolean;
}

async function readPlanSnapshot(fresh: Team, o: GenerateOptions): Promise<string | undefined> {
  if (!o.fromRepo) return undefined;
  if (!fresh.repo) throw new Error("Link a GitHub repo (owner/name) to this project first");
  if (!o.github) throw new Error("GitHub access is not configured on this server");
  try {
    return formatSnapshot(await o.github.getRepoSnapshot(fresh.repo));
  } catch (e: any) {
    throw new Error(`Could not read ${fresh.repo}: ${e.message}. Is it public, or is the GitHub App installed on it?`);
  }
}

export interface DesignDraftRecord {
  teamId: string;
  description: string;
  snapshot: string;
  design: DesignItem[];
  questions: string[];
  answers: string;
  status: "questions" | "awaiting_approval" | "approved";
}

export async function loadDesignDraft(hub: Hub, teamId: string): Promise<DesignDraftRecord | undefined> {
  const r = (await hub.db.query(`select * from design_drafts where team_id = $1`, [teamId]))[0];
  if (!r) return undefined;
  return { teamId: r.team_id, description: r.description ?? "", snapshot: r.snapshot ?? "", design: JSON.parse(r.design ?? "[]"), questions: JSON.parse(r.questions ?? "[]"), answers: r.answers ?? "", status: r.status };
}

/** Step 1 of drafting: the AI drafts the Design section and asks about every unclear point (no milestones yet). */
export async function startDesignDraft(hub: Hub, team: Team, llm: Llm, o: GenerateOptions): Promise<DesignDraftRecord> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (fresh.planMd.trim() && !o.overwrite) throw new Error("This project already has a plan. Edit it, or choose to replace it.");
  const snapshot = await readPlanSnapshot(fresh, o);
  const d = await draftDesign(meteredLlm(hub, fresh.id, "design-draft", llm), { description: o.description, snapshot, today: hub.today() });
  const status: DesignDraftRecord["status"] = d.questions.length ? "questions" : "awaiting_approval";
  const now = hub.now().toISOString().replace(/\.\d+Z$/, "Z");
  await hub.db.query(
    `insert into design_drafts (team_id, created_at, updated_at, description, snapshot, design, questions, answers, status)
     values ($1,$2,$2,$3,$4,$5,$6,'',$7)
     on conflict (team_id) do update set updated_at = $2, description = $3, snapshot = $4, design = $5, questions = $6, answers = '', status = $7`,
    [fresh.id, now, o.description ?? "", snapshot ?? "", JSON.stringify(d.design), JSON.stringify(d.questions), status],
  );
  await hub.event(fresh.id, "design_drafted", { items: d.design.length, questions: d.questions.length });
  return { teamId: fresh.id, description: o.description ?? "", snapshot: snapshot ?? "", design: d.design, questions: d.questions, answers: "", status };
}

/** The person answered the design questions; the AI revises the Design and asks any remaining questions. */
export async function answerDesignQuestions(hub: Hub, team: Team, llm: Llm, answers: string): Promise<DesignDraftRecord> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  const cur = await loadDesignDraft(hub, fresh.id);
  if (!cur) throw new Error("Start a design draft first");
  const allAnswers = [cur.answers, answers].filter(Boolean).join("\n").trim();
  if (!allAnswers) throw new Error("Write answers to the design questions first");
  const d = await draftDesign(meteredLlm(hub, fresh.id, "design-answer", llm), { description: cur.description, snapshot: cur.snapshot, answers: allAnswers, today: hub.today() });
  const status: DesignDraftRecord["status"] = d.questions.length ? "questions" : "awaiting_approval";
  await hub.db.query(`update design_drafts set updated_at = $2, design = $3, questions = $4, answers = $5, status = $6 where team_id = $1`, [fresh.id, hub.now().toISOString().replace(/\.\d+Z$/, "Z"), JSON.stringify(d.design), JSON.stringify(d.questions), allAnswers, status]);
  await hub.event(fresh.id, "design_answered", { items: d.design.length, questions: d.questions.length });
  return { ...cur, design: d.design, questions: d.questions, answers: allAnswers, status };
}

/** The person approved the Design; now (and only now) the AI writes the milestones. */
export async function approveDesign(hub: Hub, team: Team, llm: Llm): Promise<{ attempts: number; gaps: Finding[] }> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  const cur = await loadDesignDraft(hub, fresh.id);
  if (!cur) throw new Error("Start a design draft first");
  if (cur.status === "questions" || cur.questions.length) throw new Error("Answer the design questions before approving the design");
  const { md, attempts } = await completeDesignPlan(meteredLlm(hub, fresh.id, "design-approve", llm), { description: cur.description, snapshot: cur.snapshot, today: hub.today() }, cur.design, cur.answers);
  await hub.pushPlan(fresh, md);
  await hub.db.query(`update design_drafts set updated_at = $2, status = 'approved' where team_id = $1`, [fresh.id, hub.now().toISOString().replace(/\.\d+Z$/, "Z")]);
  await hub.event(fresh.id, "design_approved", { attempts });
  await hub.event(fresh.id, "plan_generated", { fromRepo: !!fresh.repo, attempts });
  return { attempts, gaps: generatedGaps(md) };
}

/** AI drafts BUILD.md for a project (from a description and/or its repo) and stores it. */
export async function generateProjectPlan(hub: Hub, team: Team, llm: Llm, o: GenerateOptions): Promise<{ attempts: number; gaps: Finding[] }> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (fresh.planMd.trim() && !o.overwrite) throw new Error("This project already has a plan. Edit it, or choose to replace it.");
  const snapshot = await readPlanSnapshot(fresh, o);
  const { md, attempts } = await generatePlan(meteredLlm(hub, fresh.id, "generate", llm), { description: o.description, snapshot, today: hub.today() });
  await hub.pushPlan(fresh, md);
  await hub.event(fresh.id, "plan_generated", { fromRepo: !!o.fromRepo, attempts });
  return { attempts, gaps: generatedGaps(md) };
}

/**
 * Opt-in write-back: open a PR that puts the hosted plan into the repo's BUILD.md.
 * Never pushes to the default branch; a human merges the PR. Needs contents: write.
 */
/** Save the dashboard plan editor: in repo mode send a PR when possible, else save the hosted copy (DEC-40). */
export async function savePlan(hub: Hub, team: Team, md: string, github: GithubApi, baseBranch?: string): Promise<{ prUrl?: string; message: string }> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (fresh.sourceOfTruth === "repo" && fresh.repo && fresh.installationId && github.proposeFilesPr) {
    const base = baseBranch ?? (await repoDefaultBranch(github, fresh.repo));
    const url = await github.proposeFilesPr(fresh.repo, base, { "BUILD.md": md }, "Update BUILD.md from onplan", "onplan proposes this update to the shared plan. Review it like any other change; nothing is applied until you merge.");
    await hub.event(fresh.id, "plan_pr", { url });
    return { prUrl: url, message: `Opened a pull request: ${url}` };
  }
  const r = await hub.pushPlan(fresh, md);
  if (fresh.sourceOfTruth === "repo") return { message: "Saved here only: link a repo and give the App Contents: write to send this as a pull request" };
  return { message: `Plan saved (${r.imported.log} log entries and ${r.imported.questions} questions imported from it).` };
}

export async function writebackPlan(hub: Hub, team: Team, github: GithubApi, baseBranch?: string): Promise<string> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (!fresh.writeback) throw new Error("Write-back is off for this project");
  if (!fresh.repo) throw new Error("No GitHub repo linked");
  if (!fresh.planMd.trim()) throw new Error("This project has no plan yet. Write or generate one first.");
  const { md } = await hub.merged(fresh);
  const base = baseBranch ?? (await repoDefaultBranch(github, fresh.repo));
  const url = await github.proposePlanPr(fresh.repo, base, md, "Update BUILD.md from onplan", "onplan proposes this update to the shared plan after recent merges. Review it like any other change; nothing is applied until you merge.");
  await hub.event(fresh.id, "writeback_pr", { url });
  return url;
}
