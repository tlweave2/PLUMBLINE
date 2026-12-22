import { intakeQuestions, draftPlan, importPlan, progressFromSteps, formatSnapshot, TEMPLATES, type IntakeQuestion, type Llm } from "@plumbline/core";
import type { Hub, Team } from "./hub.js";
import type { GithubApi } from "./github.js";

export type PlanState = "intake" | "drafted" | "deciding" | "checked" | "locked";

export interface PlanSession {
  teamId: string;
  state: PlanState;
  answers: Record<string, { value: string; source: "user" | "default" }>;
  docs: Record<string, string>;
  choices: unknown[];
  gaps: unknown[];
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

export async function savePlanSession(hub: Hub, teamId: string, patch: Partial<Pick<PlanSession, "state" | "answers" | "docs" | "choices" | "gaps">>): Promise<PlanSession> {
  const cur = await ensurePlanSession(hub, teamId);
  const next = { ...cur, ...patch, updatedAt: iso(hub.now()) };
  await hub.db.query(
    `update plan_sessions set state = $2, answers = $3, docs = $4, choices = $5, gaps = $6, updated_at = $7 where team_id = $1`,
    [teamId, next.state, JSON.stringify(next.answers), JSON.stringify(next.docs), JSON.stringify(next.choices), JSON.stringify(next.gaps), next.updatedAt],
  );
  return next;
}

export interface PlanStepDeps {
  github?: GithubApi;
  llm?: Llm;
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

  if (step === "intake") {
    const description = typeof payload.description === "string" && payload.description.trim() ? payload.description.trim() : team.name;
    const questions = await intakeForTeam(hub, team, description, deps.github);
    const given = (payload.answers ?? {}) as Record<string, string | undefined>;
    const answers: PlanSession["answers"] = { ...session.answers };
    for (const q of questions) {
      const raw = given[q.id];
      const value = raw !== undefined ? String(raw) : q.default ?? "";
      const isDefault = q.default !== undefined && value === q.default;
      answers[q.id] = { value, source: isDefault ? "default" : "user" };
    }
    const next = await savePlanSession(hub, projectId, { state: session.state === "intake" ? "intake" : session.state, answers });
    await hub.event(projectId, "plan_intake", { questions: questions.length });
    return { state: next.state, docs: next.docs, choices: next.choices, questions, message: `Intake saved (${questions.length} questions).` };
  }

  if (step === "draft") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    if (!Object.keys(session.answers).length) throw new Error("Save intake answers first.");
    const description = typeof payload.description === "string" && payload.description.trim() ? payload.description.trim() : team.name;
    const questions = await intakeForTeam(hub, team, description, deps.github);
    const answers = questions.map((q) => ({ ...q, value: session.answers[q.id]?.value ?? q.default ?? "" })) as IntakeQuestion[];
    let repoSnapshot: string | undefined;
    if (team.repo && deps.github) {
      try { repoSnapshot = formatSnapshot(await deps.github.getRepoSnapshot(team.repo)); } catch {}
    }
    const templates: Record<string, string> = {
      "SPEC.md.tmpl": TEMPLATES["SPEC.md.tmpl"],
      "BUILD_STEPS.md.tmpl": TEMPLATES["BUILD_STEPS.md.tmpl"],
      "AGENTS.md.tmpl": TEMPLATES["AGENTS.md.tmpl"],
    };
    const r = await draftPlan({ idea: description, answers, buildTypes: [], templates, repoSnapshot }, deps.llm);
    const docs: Record<string, string> = {
      "SPEC.md": r.specMd,
      "BUILD_STEPS.md": r.buildStepsMd,
      "AGENTS.md": r.agentsMd,
      "CLAUDE.md": "@AGENTS.md\n",
      "DECISIONS.md": r.decisionsMd || TEMPLATES["DECISIONS.md.tmpl"],
      "PROGRESS.md": progressFromSteps(r.buildStepsMd, hub.today()),
    };
    const next = await savePlanSession(hub, projectId, { state: "drafted", docs });
    await hub.event(projectId, "plan_draft", {});
    return { state: next.state, docs: next.docs, choices: next.choices, message: "Draft written. Review it, then find open choices." };
  }

  if (step === "import") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    if (!team.repo) throw new Error("Link a GitHub repo first.");
    if (!deps.github) throw new Error("GitHub is not configured.");
    const planFiles: Record<string, string> = {};
    let total = 0;
    const candidates = ["SPEC.md", "BUILD_STEPS.md", "BUILD.md", "PLAN.md", "docs/SPEC.md", "docs/BUILD_STEPS.md", "docs/BUILD.md", "docs/PLAN.md"];
    for (const p of candidates) {
      try {
        const text = await deps.github.getFile(team.repo, p, "HEAD");
        if (text !== undefined && total + text.length <= 60_000) { planFiles[p] = text; total += text.length; }
      } catch {}
    }
    if (!Object.keys(planFiles).length) throw new Error("No existing plan files found in the linked repo.");
    const templates: Record<string, string> = {
      "SPEC.md.tmpl": TEMPLATES["SPEC.md.tmpl"],
      "BUILD_STEPS.md.tmpl": TEMPLATES["BUILD_STEPS.md.tmpl"],
      "AGENTS.md.tmpl": TEMPLATES["AGENTS.md.tmpl"],
    };
    const r = await importPlan({ planFiles, templates }, deps.llm);
    const docs: Record<string, string> = {
      "SPEC.md": r.specMd,
      "BUILD_STEPS.md": r.buildStepsMd,
      "AGENTS.md": r.agentsMd,
      "CLAUDE.md": "@AGENTS.md\n",
      "DECISIONS.md": r.decisionsMd || TEMPLATES["DECISIONS.md.tmpl"],
      "PROGRESS.md": progressFromSteps(r.buildStepsMd, hub.today()),
    };
    const choices = r.interpretations.map((x, i) => ({ id: `import-${i + 1}`, source: "import", question: `${x.where}: ${x.note}`, kind: "person", steps: [] }));
    const next = await savePlanSession(hub, projectId, { state: "drafted", docs, choices });
    await hub.event(projectId, "plan_import", { interpretations: r.interpretations.length });
    return { state: next.state, docs: next.docs, choices: next.choices, message: `Imported the existing plan (${r.interpretations.length} interpretation${r.interpretations.length === 1 ? "" : "s"} to review).` };
  }

  throw new Error(`Unknown plan step: ${step}`);
}
