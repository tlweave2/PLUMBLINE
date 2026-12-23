import { intakeQuestions, intakeTypes, draftPlan, importPlan, progressFromSteps, formatSnapshot, TEMPLATES, findChoices, renderDecisions, rewriteDecisionsLines, revisePlan, validateChoiceAnswers, acceptAllNonPerson, strangerRead, agentLint, outlineBuild, diffOutlines, outlineDiff, writeAcceptance, writeTestStubs, detectRepoShape, type IntakeQuestion, type Llm, type ChoiceCandidate, type ChoiceAnswer } from "@onplan/core";
import type { Hub, Team } from "./hub.js";
import { repoDefaultBranch, type GithubApi } from "./github.js";
import { meteredLlm } from "./usage.js";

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
  if (deps.llm) deps.llm = meteredLlm(hub, projectId, `plan:${step}`, deps.llm);
  if (deps.secondLlm) deps.secondLlm = meteredLlm(hub, projectId, `plan:${step}:second`, deps.secondLlm);

  if (step === "intake") {
    const description = typeof payload.description === "string" && payload.description.trim() ? payload.description.trim() : team.name;
    const baseQuestions = await intakeForTeam(hub, team, description, deps.github);
    let tree: string[] = [];
    let manifests: Record<string, string> = {};
    if (team.repo && deps.github) {
      try { const snap = await deps.github.getRepoSnapshot(team.repo); tree = snap.tree; manifests = snap.files; } catch {}
    }
    const buildTypes = intakeTypes(tree, manifests, description);
    const owner = await projectOwner(hub, projectId);
    const lessons = owner ? await lessonsForUser(hub, owner, buildTypes) : [];
    const questions: IntakeQuestion[] = [
      ...baseQuestions,
      ...lessons.map((l) => ({ id: `lesson-${l.id}`, question: l.question, group: "Earlier builds needed to decide" })),
    ];
    const given = (payload.answers ?? {}) as Record<string, string | undefined>;
    const answers: PlanSession["answers"] = { ...session.answers };
    for (const q of questions) {
      const raw = given[q.id];
      const value = raw !== undefined ? String(raw) : q.default ?? "";
      const isDefault = q.default !== undefined && value === q.default;
      answers[q.id] = { value, source: isDefault ? "default" : "user" };
    }
    const next = await savePlanSession(hub, projectId, { state: session.state === "intake" ? "intake" : session.state, answers, buildTypes, description });
    await hub.event(projectId, "plan_intake", { questions: questions.length });
    return { state: next.state, docs: next.docs, choices: next.choices, questions, message: `Intake saved (${questions.length} questions).` };
  }

  if (step === "draft") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    if (!Object.keys(session.answers).length) throw new Error("Save intake answers first.");
    const description = session.description.trim() || (typeof payload.description === "string" && payload.description.trim() ? payload.description.trim() : team.name);
    const questions = await intakeForTeam(hub, team, description, deps.github);
    const answers = questions.map((q) => ({ ...q, value: session.answers[q.id]?.value ?? q.default ?? "" })) as IntakeQuestion[];
    let repoSnapshot: string | undefined;
    let tree: string[] = [];
    let manifests: Record<string, string> = {};
    if (team.repo && deps.github) {
      try {
        const snap = await deps.github.getRepoSnapshot(team.repo);
        tree = snap.tree;
        manifests = snap.files;
        repoSnapshot = formatSnapshot(snap);
      } catch {}
    }
    const buildTypes = session.buildTypes.length ? session.buildTypes : intakeTypes(tree, manifests, description);
    const templates: Record<string, string> = {
      "SPEC.md.tmpl": TEMPLATES["SPEC.md.tmpl"],
      "BUILD_STEPS.md.tmpl": TEMPLATES["BUILD_STEPS.md.tmpl"],
      "AGENTS.md.tmpl": TEMPLATES["AGENTS.md.tmpl"],
    };
    const r = await draftPlan({ idea: description, answers, buildTypes, templates, repoSnapshot }, deps.llm);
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

  if (step === "choices") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    if (!session.docs["SPEC.md"] || !session.docs["BUILD_STEPS.md"]) throw new Error("Draft the plan first.");
    const planFiles = { "SPEC.md": session.docs["SPEC.md"], "BUILD_STEPS.md": session.docs["BUILD_STEPS.md"], "DECISIONS.md": session.docs["DECISIONS.md"] ?? "" };
    let tree: string[] = [];
    if (team.repo && deps.github) {
      try { tree = (await deps.github.getRepoSnapshot(team.repo)).tree; } catch {}
    }
    const choices = await findChoices({ planFiles, tree, existingChoices: session.choices as ChoiceCandidate[] }, deps.llm);
    const next = await savePlanSession(hub, projectId, { state: "deciding", choices });
    await hub.event(projectId, "plan_choices", { choices: choices.length });
    return { state: next.state, docs: next.docs, choices: next.choices, message: `Found ${choices.length} open choice${choices.length === 1 ? "" : "s"}.` };
  }

  if (step === "decide") {
    const choices = session.choices as ChoiceCandidate[];
    if (!choices.length) throw new Error("Find open choices first.");
    const given = (payload.answers ?? {}) as Record<string, string>;
    const accept = (payload.accept ?? {}) as Record<string, string>;
    let answers: ChoiceAnswer[] = [];
    for (const c of choices) {
      const text = String(given[c.id] ?? "").trim();
      if (text) answers.push({ choiceId: c.id, action: "pick", text });
      else if (accept[c.id] === "dismiss") answers.push({ choiceId: c.id, action: "dismiss" });
      else if (accept[c.id] === "accept") answers.push({ choiceId: c.id, action: "accept" });
    }
    if (payload.accept_all === "1") answers = acceptAllNonPerson(choices, answers);
    const errors = validateChoiceAnswers(choices, answers);
    if (errors.length) throw new Error(errors.join("; "));
    const decisionsMd = renderDecisions(choices, answers, hub.today());
    let specMd = session.docs["SPEC.md"] ?? "";
    let buildStepsMd = rewriteDecisionsLines(session.docs["BUILD_STEPS.md"] ?? "", choices);
    let agentsMd = session.docs["AGENTS.md"] ?? "";
    if (deps.llm) {
      const r = await revisePlan({ specMd, buildStepsMd, agentsMd, decisionsMd }, deps.llm);
      specMd = r.specMd;
      buildStepsMd = r.buildStepsMd;
      agentsMd = r.agentsMd;
    }
    const docs = { ...session.docs, "SPEC.md": specMd, "BUILD_STEPS.md": buildStepsMd, "AGENTS.md": agentsMd, "DECISIONS.md": decisionsMd };
    const next = await savePlanSession(hub, projectId, { state: "deciding", docs, choices });
    await hub.event(projectId, "plan_decide", { decisions: decisionsMd.split("\n").filter((l) => l.startsWith("- **DEC-")).length });
    return { state: next.state, docs: next.docs, choices: next.choices, message: "Decisions saved." };
  }

  if (step === "check") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    const docs = session.docs;
    if (!docs["SPEC.md"] || !docs["BUILD_STEPS.md"]) throw new Error("Draft the plan first.");
    let repoTree: string[] = [];
    let repoFiles: Record<string, string> = {};
    if (team.repo && deps.github) {
      try {
        const snap = await deps.github.getRepoSnapshot(team.repo);
        repoTree = snap.tree;
        repoFiles = snap.files;
      } catch {}
    }
    const files: Record<string, string> = { ...docs };
    const tree = [...new Set([...Object.keys(docs), ...repoTree])];
    const blockFindings = agentLint({ files, tree }).filter((f) => f.level === "block");
    if (blockFindings.length) {
      const gaps = blockFindings.map((f) => ({ where: f.path ? `${f.path} (${f.code})` : f.code, question: f.message }));
      const next = await savePlanSession(hub, projectId, { state: "deciding", gaps });
      return { state: next.state, docs: next.docs, choices: next.choices, message: `Check found ${gaps.length} blocking problem${gaps.length === 1 ? "" : "s"}; back to the choices step.` };
    }
    const planFiles: Record<string, string> = {};
    for (const name of ["AGENTS.md", "CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "DECISIONS.md", "PROGRESS.md", "ACCEPTANCE.md"]) if (docs[name] !== undefined) planFiles[name] = docs[name];
    const stranger = await strangerRead({ planFiles, repoFiles }, deps.llm);
    if (!stranger.couldBuild || stranger.gaps.length) {
      const next = await savePlanSession(hub, projectId, { state: "deciding", gaps: stranger.gaps });
      await hub.event(projectId, "plan_check", { ok: false, gaps: stranger.gaps.length });
      return { state: next.state, docs: next.docs, choices: next.choices, message: `The stranger read found ${stranger.gaps.length} gap${stranger.gaps.length === 1 ? "" : "s"}; back to the choices step.` };
    }
    const next = await savePlanSession(hub, projectId, { state: "checked", gaps: [] });
    await hub.event(projectId, "plan_check", { ok: true });
    return { state: next.state, docs: next.docs, choices: next.choices, message: "Check passed: no blocking findings and the plan can be built." };
  }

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

  if (step === "outline") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    if (!deps.secondLlm) throw new Error("Needs ONPLAN_SECOND_MODEL");
    if (!session.docs["SPEC.md"] || !session.docs["BUILD_STEPS.md"]) throw new Error("Draft the plan first.");
    const planFiles: Record<string, string> = {};
    for (const name of ["AGENTS.md", "CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "DECISIONS.md", "PROGRESS.md"]) if (session.docs[name] !== undefined) planFiles[name] = session.docs[name];
    const a = await outlineBuild({ planFiles }, deps.llm, "plan-model");
    const b = await outlineBuild({ planFiles }, deps.secondLlm, "second-model");
    const fileDiffs = diffOutlines(a, b);
    const aiDiffs = await outlineDiff(a, b, deps.llm);
    const existing = session.choices as ChoiceCandidate[];
    const added: ChoiceCandidate[] = [];
    let n = 0;
    for (const d of fileDiffs) {
      added.push({ id: `outline-file-${++n}`, source: "outline", question: `Step ${d.step}: the two outlines list different files (A: ${d.a || "none"}; B: ${d.b || "none"}). Which files should this step touch?`, kind: "person", steps: [d.step] });
    }
    for (const d of aiDiffs) {
      added.push({ id: `outline-ai-${++n}`, source: "outline", question: d.question || `Step ${d.step}: the outlines differ.`, kind: "person", steps: d.step ? [d.step] : [] });
    }
    const docs = { ...session.docs, "outline-a.json": JSON.stringify(a), "outline-b.json": JSON.stringify(b) };
    const next = await savePlanSession(hub, projectId, { state: "deciding", docs, choices: [...existing, ...added] });
    await hub.event(projectId, "plan_outline", { differences: added.length });
    return { state: next.state, docs: next.docs, choices: next.choices, message: `Two outlines compared: ${added.length} difference${added.length === 1 ? "" : "s"} added as choices.` };
  }

  if (step === "acceptance") {
    if (!deps.llm) throw new Error("Needs ANTHROPIC_API_KEY");
    const docs = session.docs;
    if (!docs["SPEC.md"] || !docs["BUILD_STEPS.md"]) throw new Error("Draft the plan first.");
    let tree: string[] = [];
    let manifests: Record<string, string> = {};
    if (team.repo && deps.github) {
      try { const snap = await deps.github.getRepoSnapshot(team.repo); tree = snap.tree; manifests = snap.files; } catch {}
    }
    const planFiles: Record<string, string> = {};
    for (const name of ["AGENTS.md", "CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "DECISIONS.md", "PROGRESS.md"]) if (docs[name] !== undefined) planFiles[name] = docs[name];
    const stepNums = [...docs["BUILD_STEPS.md"].matchAll(/^##\s+Step\s+(\d+):/gm)].map((m) => Number(m[1]));
    if (!stepNums.length) throw new Error("BUILD_STEPS.md has no numbered steps.");
    const shape = detectRepoShape(tree, manifests);
    const sections: string[] = [];
    const stubs: Record<string, string> = {};
    const openChoices: ChoiceCandidate[] = [];
    for (const n of stepNums) {
      const a = await writeAcceptance({ planFiles, step: n }, deps.llm);
      sections.push(a.markdown);
      Object.assign(stubs, writeTestStubs(a, shape));
      a.openChoices.forEach((q, i) => openChoices.push({ id: `acceptance-${n}-${i + 1}`, source: "acceptance", question: q, kind: "person", steps: [n] }));
    }
    const nextDocs = { ...docs, "ACCEPTANCE.md": `# Acceptance criteria\n\n${sections.join("\n\n")}\n`, ...stubs };
    const choices = [...(session.choices as ChoiceCandidate[]), ...openChoices];
    const next = await savePlanSession(hub, projectId, { state: openChoices.length ? "deciding" : session.state, docs: nextDocs, choices });
    await hub.event(projectId, "plan_acceptance", { steps: stepNums.length, stubs: Object.keys(stubs).length });
    return { state: next.state, docs: next.docs, choices: next.choices, message: `Acceptance criteria written for ${stepNums.length} step${stepNums.length === 1 ? "" : "s"}${Object.keys(stubs).length ? ` and ${Object.keys(stubs).length} test stub file${Object.keys(stubs).length === 1 ? "" : "s"}` : ""}.` };
  }

  throw new Error(`Unknown plan step: ${step}`);
}

/** Send all plan docs as one pull request and record the lock version (DEC-66). */
export async function lockPlan(
  projectId: string,
  files: Record<string, string>,
  deps: { hub: Hub; github?: GithubApi; base?: string },
): Promise<{ prUrl: string }> {
  const team = await deps.hub.teamById(projectId);
  if (!team) throw new Error("Project not found");
  if (!team.repo) throw new Error("Link a GitHub repo first.");
  if (!deps.github?.proposeFilesPr) throw new Error("Needs Contents: write on the GitHub App");
  const prev = await deps.hub.db.query(`select count(*)::int n from plan_locks where team_id = $1`, [projectId]);
  const version = Number(prev[0]?.n ?? 0) + 1;
  const title = version === 1 ? "Plan: lock" : `Plan: update ${version - 1}`;
  const base = deps.base ?? (await repoDefaultBranch(deps.github, team.repo));
  const prFiles: Record<string, string | null> = { ...files, ".github/workflows/onplan.yml": TEMPLATES["plan-check.yml.tmpl"] };
  const prUrl = await deps.github.proposeFilesPr(team.repo, base, prFiles, title, "onplan locks this plan in git. Review it like any other change.");
  await deps.hub.db.query(`insert into plan_locks (team_id, created_at, version, pr_url) values ($1,$2,$3,$4)`, [projectId, iso(deps.hub.now()), version, prUrl]);
  return { prUrl };
}

/** A plan PR was merged: lock the session only now that the plan is in git (DEC-66). */
export async function markPlanLockMerged(hub: Hub, teamId: string, prUrl: string): Promise<boolean> {
  if (!prUrl) return false;
  const lock = (await hub.db.query(
    `select l.id from plan_locks l join plan_sessions s on s.team_id = l.team_id where l.team_id = $1 and l.pr_url = $2 and s.state = 'checked' order by l.id desc limit 1`,
    [teamId, prUrl],
  ))[0];
  if (!lock) return false;
  await hub.db.query(`update plan_sessions set state = 'locked', updated_at = $2 where team_id = $1`, [teamId, iso(hub.now())]);
  await hub.event(teamId, "plan_locked", { prUrl });
  return true;
}
