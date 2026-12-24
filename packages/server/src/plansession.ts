import { intakeQuestions, TEMPLATES, type IntakeQuestion, type Llm } from "@onplan/core";
import type { Hub, Team } from "./hub.js";
import { activeRun } from "./runstore.js";
import { repoDefaultBranch, type GithubApi } from "./github.js";

export type PlanState = "intake" | "drafted" | "deciding" | "checked" | "locked";

export interface PlanSession {
  teamId: string;
  state: PlanState;
  answers: Record<string, { value: string; source: "user" | "default" }>;
  docs: Record<string, string>;
  choices: unknown[];
  gaps: unknown[];
  buildTypes: string[];
  description: string;
  updatedAt: string;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export async function loadPlanSession(hub: Hub, teamId: string): Promise<PlanSession | undefined> {
  const r = (await hub.db.query(`select * from plan_sessions where team_id = $1`, [teamId]))[0];
  if (!r) return undefined;
  return {
    teamId: r.team_id,
    state: r.state,
    answers: JSON.parse(r.answers ?? "{}"),
    docs: JSON.parse(r.docs ?? "{}"),
    choices: JSON.parse(r.choices ?? "[]"),
    gaps: JSON.parse(r.gaps ?? "[]"),
    buildTypes: JSON.parse(r.build_types ?? "[]"),
    description: r.description ?? "",
    updatedAt: r.updated_at,
  };
}

export async function ensurePlanSession(hub: Hub, teamId: string): Promise<PlanSession> {
  const existing = await loadPlanSession(hub, teamId);
  if (existing) return existing;
  const now = iso(hub.now());
  await hub.db.query(
    `insert into plan_sessions (team_id, created_at, state, updated_at) values ($1,$2,'intake',$3) on conflict (team_id) do nothing`,
    [teamId, now, now],
  );
  return (await loadPlanSession(hub, teamId))!;
}

export async function savePlanSession(hub: Hub, teamId: string, patch: Partial<Pick<PlanSession, "state" | "answers" | "docs" | "choices" | "gaps" | "buildTypes" | "description">>): Promise<PlanSession> {
  const cur = await ensurePlanSession(hub, teamId);
  const next = { ...cur, ...patch, updatedAt: iso(hub.now()) };
  await hub.db.query(
    `update plan_sessions set state = $2, answers = $3, docs = $4, choices = $5, gaps = $6, updated_at = $7, build_types = $8, description = $9 where team_id = $1`,
    [teamId, next.state, JSON.stringify(next.answers), JSON.stringify(next.docs), JSON.stringify(next.choices), JSON.stringify(next.gaps), next.updatedAt, JSON.stringify(next.buildTypes), next.description],
  );
  return next;
}

export interface Lesson {
  id: string;
  question: string;
  stepTitle: string;
}

/** Lessons from this owner's earlier projects that share a build type, newest first, at most 10 (DEC-71). */
export async function lessonsForUser(hub: Hub, userId: string, buildTypes: string[]): Promise<Lesson[]> {
  const rows = await hub.db.query(`select id, question, step_title, build_types from lessons where user_id = $1 order by id desc`, [userId]);
  const out: Lesson[] = [];
  for (const r of rows) {
    let types: string[] = [];
    try { types = JSON.parse(r.build_types ?? "[]"); } catch {}
    if (types.some((t) => buildTypes.includes(t))) {
      out.push({ id: String(r.id), question: r.question, stepTitle: r.step_title ?? "" });
      if (out.length >= 10) break;
    }
  }
  return out;
}

export async function projectOwner(hub: Hub, teamId: string): Promise<string | undefined> {
  return (await hub.db.query(`select user_id from memberships where team_id = $1 and role = 'owner' limit 1`, [teamId]))[0]?.user_id;
}

export async function recordLesson(hub: Hub, teamId: string, question: string, stepTitle: string, buildTypes: string[]): Promise<void> {
  const owner = await projectOwner(hub, teamId);
  if (!owner) return;
  await hub.db.query(
    `insert into lessons (team_id, created_at, user_id, build_types, question, step_title) values ($1,$2,$3,$4,$5,$6)`,
    [teamId, iso(hub.now()), owner, JSON.stringify(buildTypes), question.slice(0, 1000), stepTitle.slice(0, 200)],
  );
}

export interface PlanStepDeps {
  github?: GithubApi;
  llm?: Llm;
  secondLlm?: Llm;
}

/** Read the repo snapshot for intake when a repo is linked and readable. */
export async function intakeForTeam(hub: Hub, team: Team, description: string, github?: GithubApi): Promise<IntakeQuestion[]> {
  let tree: string[] = [];
  let manifests: Record<string, string> = {};
  if (team.repo && github) {
    try {
      const snap = await github.getRepoSnapshot(team.repo);
      tree = snap.tree;
      manifests = snap.files;
    } catch {}
  }
  return intakeQuestions(tree, manifests, description);
}

export async function runPlanStep(
  hub: Hub,
  projectId: string,
  step: string,
  payload: Record<string, unknown>,
  deps: PlanStepDeps = {},
): Promise<{ state: PlanState; docs: Record<string, string>; choices: unknown[]; questions?: IntakeQuestion[]; message: string }> {
  const team = await hub.teamById(projectId);
  if (!team) throw new Error("Project not found");
  const session = await ensurePlanSession(hub, projectId);

  if (step === "lock") {
    if (session.state !== "checked") throw new Error("Check the plan before locking it.");
    const files: Record<string, string> = { ...session.docs };
    if (!files["ACCEPTANCE.md"]) files["ACCEPTANCE.md"] = "# Acceptance criteria\n\nNo criteria written yet.\n";
    if (!team.repo || !team.installationId || !deps.github?.proposeFilesPr) {
      const next = await savePlanSession(hub, projectId, { docs: files });
      return { state: next.state, docs: next.docs, choices: next.choices, message: "Cannot open a pull request: link a repo and give the App Contents: write. The plan files are shown below as downloadable text." };
    }
    const { prUrl } = await lockPlan(projectId, files, { hub, github: deps.github });
    const next = await savePlanSession(hub, projectId, { docs: files });
    await hub.event(projectId, "plan_lock", { prUrl });
    return { state: next.state, docs: next.docs, choices: next.choices, message: `Opened a pull request: ${prUrl}. The plan stays unlocked until the pull request is merged.` };
  }

  throw new Error(`Unknown plan step: ${step}`);
}

/** Send all plan docs as one pull request and record the lock version (DEC-66). */
export async function lockPlan(
  projectId: string,
  files: Record<string, string>,
  deps: { hub: Hub; github?: GithubApi; base?: string; runId?: string },
): Promise<{ prUrl: string; committed: boolean; version: number }> {
  const team = await deps.hub.teamById(projectId);
  if (!team) throw new Error("Project not found");
  if (!team.repo) throw new Error("Link a GitHub repo first.");
  if (!deps.github?.proposeFilesPr) throw new Error("Needs Contents: write on the GitHub App");
  const prev = await deps.hub.db.query(`select count(*)::int n from plan_locks where team_id = $1`, [projectId]);
  const version = Number(prev[0]?.n ?? 0) + 1;
  const title = version === 1 ? "Plan: lock" : `Plan: update ${version - 1}`;
  const base = deps.base ?? (await repoDefaultBranch(deps.github, team.repo));
  const prFiles: Record<string, string | null> = { ...files, ".github/workflows/onplan.yml": TEMPLATES["plan-check.yml.tmpl"] };
  // A repo with no commits has nothing to open a pull request against, and nobody's work to overwrite.
  const empty = !!deps.github.firstCommit && !!deps.github.listBranches && (await deps.github.listBranches(team.repo)).length === 0;
  const prUrl = empty
    ? `https://github.com/${team.repo}/commit/${(await deps.github.firstCommit!(team.repo, prFiles as Record<string, string>, title)).sha}`
    : await deps.github.proposeFilesPr(team.repo, base, prFiles, title, "onplan locks this plan in git. Review it like any other change.");
  await deps.hub.db.query(`insert into plan_locks (team_id, created_at, version, pr_url, run_id) values ($1,$2,$3,$4,$5)`, [projectId, iso(deps.hub.now()), version, prUrl, deps.runId ?? null]);
  return { prUrl, committed: empty, version };
}

/** Where the plan being shown stands: not saved in the repo yet, waiting in a pull request, or locked. */
export async function planLockState(hub: Hub, teamId: string, run?: { id: string; createdAt: string }): Promise<{ state: "none" | "pr" | "locked"; url?: string }> {
  const session = await loadPlanSession(hub, teamId);
  const lock = (await hub.db.query(`select pr_url, created_at, run_id from plan_locks where team_id = $1 order by id desc limit 1`, [teamId]))[0];
  // A run started after the last lock (a changed decision) still has to be saved.
  // Locks from before run_id was kept go by time.
  if (run && !(lock?.run_id ? lock.run_id === run.id : lock && lock.created_at >= run.createdAt)) return { state: "none" };
  if (session?.state === "locked") return { state: "locked", url: lock?.pr_url };
  return lock && session?.state === "checked" ? { state: "pr", url: lock.pr_url } : { state: "none" };
}

/** The older plan PR that was merged since the plan was last locked, if any. */
export async function olderPlanMerged(hub: Hub, teamId: string): Promise<string | undefined> {
  const last = (await hub.db.query(`select type, meta from events where team_id = $1 and type in ('plan_lock_outdated', 'plan_locked') order by id desc limit 1`, [teamId]))[0];
  return last?.type === "plan_lock_outdated" ? String(JSON.parse(last.meta).prUrl) : undefined;
}

/** A plan PR was merged: lock the session only now that the plan is in git (DEC-66), and only for the plan the project is on now (DEC-98). */
export async function markPlanLockMerged(hub: Hub, teamId: string, prUrl: string): Promise<boolean> {
  if (!prUrl) return false;
  const locks = await hub.db.query(`select pr_url, run_id from plan_locks where team_id = $1 order by id desc`, [teamId]);
  if (!locks.some((l) => l.pr_url === prUrl)) return false;
  const latest = locks[0];
  if (latest.pr_url !== prUrl || (latest.run_id && latest.run_id !== (await activeRun(hub.db, teamId))?.id)) {
    await hub.event(teamId, "plan_lock_outdated", { prUrl });
    return false;
  }
  if ((await loadPlanSession(hub, teamId))?.state !== "checked") return false;
  await hub.db.query(`update plan_sessions set state = 'locked', updated_at = $2 where team_id = $1`, [teamId, iso(hub.now())]);
  await hub.event(teamId, "plan_locked", { prUrl });
  return true;
}
