import { activeJob, latestJob } from "./jobs.js";
import { readRequirements } from "./catalog.js";
import { nameFromIdea } from "./accounts.js";
import { readEnv, buildMdFromPlanFiles, TEMPLATES } from "@onplan/core";
import {
  PlanRun,
  BudgetReached,
  ModelCallError,
  anthropicClient,
  costOf,
  sourceFromIdea,
  sourceFromSnapshot,
  renderAnswers,
  parseAnswers,
  renderIntentAnswers,
  intentAnswerIds,
  parseIntentAnswers,
  renderPreviewAnswers,
  parsePreviewAnswers,
  exampleIds,
  SENSITIVE_TOPICS,
  normaliseIntake,
  sniffImage,
  type IntakeForm,
  type PlanConfig,
  type ModelClient,
  type ModelSpec,
  type Source,
  type Deps,
  type IntentDraft,
  type Preview,
  type Choice,
  type Item,
  type PlanFiles,
  type RunResult,
  type CatalogAddition,
} from "@onplan/planner";
import type { Hub, Team } from "./hub.js";
import type { GithubApi } from "./github.js";
import { repoDefaultBranch } from "./github.js";
import { DbStore, createDbStore, activeRun, latestRun, saveRunMeta, type PlanRunRow } from "./runstore.js";
import { assertBudget, recordUsage, priceFor } from "./usage.js";
import { lockPlan, loadPlanSession, savePlanSession } from "./plansession.js";
import { getUpload, uploadSha } from "./uploads.js";
import { OWN_MODEL, isOwnConfig, openTask, ownAiClient, ownAiConfig, saveTask, serverAiOn, submitAnswer, type PlanTask, type Submitted } from "./ownai.js";

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export const ONE_OUTLINER_NOTE = "Only one outline model is set, so the cross-company check is off.";

export interface PlanModelInfo {
  planModel: string;
  outlineModel: string;
  secondModel?: string;
  secondBaseUrl?: string;
  note?: string;
  maxRounds: number;
  budgetUsd: number;
}

export function planModelInfo(env: Record<string, string | undefined> = process.env): PlanModelInfo {
  const planModel = readEnv("PLAN_MODEL", env) || "claude-sonnet-5-6";
  const outlineModel = readEnv("MODEL", env) || "claude-haiku-5-5";
  const secondModel = readEnv("SECOND_MODEL", env);
  const secondBaseUrl = readEnv("SECOND_BASE_URL", env);
  const secondApiKey = readEnv("SECOND_API_KEY", env);
  const hasSecond = !!(secondModel && secondBaseUrl && secondApiKey);
  // An empty value (a name pasted from .env.example and left blank) means the default, not zero.
  const rounds = Number(readEnv("PLAN_MAX_ROUNDS", env) || 2);
  const maxRounds = Number.isFinite(rounds) && rounds >= 1 ? Math.floor(rounds) : 2;
  const budget = Number(readEnv("PLAN_RUN_BUDGET_USD", env) || 20);
  const budgetUsd = Number.isFinite(budget) && budget >= 0 ? budget : 20;
  return {
    planModel,
    outlineModel,
    secondModel: hasSecond ? secondModel : undefined,
    secondBaseUrl: hasSecond ? secondBaseUrl : undefined,
    note: hasSecond ? undefined : ONE_OUTLINER_NOTE,
    maxRounds,
    budgetUsd,
  };
}

export function buildPlanConfig(env: Record<string, string | undefined> = process.env): PlanConfig {
  const info = planModelInfo(env);
  const models: ModelSpec[] = [
    { id: "claude", api: "anthropic", model: info.planModel, maxTokens: 32000, effort: "medium", pricePerMTok: priceFor(info.planModel, env) },
    { id: "claude-outline", api: "anthropic", model: info.outlineModel, maxTokens: 16000, effort: "low", pricePerMTok: priceFor(info.outlineModel, env) },
  ];
  if (info.secondModel) {
    models.push({ id: "second", api: "anthropic", model: info.secondModel, baseUrl: info.secondBaseUrl, maxTokens: 8000, pricePerMTok: priceFor(info.secondModel, env) });
  }
  return {
    drafter: "claude",
    sorter: "claude",
    reviser: "claude",
    generalizer: "claude",
    outliners: info.secondModel ? ["claude-outline", "second"] : ["claude-outline"],
    models,
    maxRounds: info.maxRounds,
    whenKeyMissing: "error",
    budgetUsd: info.budgetUsd,
  };
}

export function buildPlanClients(hub: Hub, teamId: string, config: PlanConfig, env: Record<string, string | undefined> = process.env): Record<string, ModelClient> {
  const key = env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("AI plan generation needs ANTHROPIC_API_KEY on the server.");
  const out: Record<string, ModelClient> = {};
  for (const spec of config.models) {
    const apiKey = spec.id === "second" ? readEnv("SECOND_API_KEY", env) ?? "" : key;
    const raw = anthropicClient(spec, apiKey);
    out[spec.id] = {
      spec: raw.spec,
      async call(req) {
        // The month's budget stops the whole plan, whichever model was next.
        await assertBudget(hub, teamId, env).catch((e) => { throw Object.assign(e, { stopsPlan: true }); });
        const record = (u: { input: number; output: number }) => recordUsage(hub, teamId, spec.model ?? spec.id, { inputTokens: u.input, outputTokens: u.output }, "plan", env);
        try {
          const r = await raw.call(req);
          if (r.usage) await record(r.usage);
          return r;
        } catch (e) {
          if (e instanceof ModelCallError && e.usage) await record(e.usage);
          throw e;
        }
      },
    };
  }
  return out;
}

export interface PlanRunJobDeps {
  env?: Record<string, string | undefined>;
  config?: PlanConfig;
  clients?: Record<string, ModelClient>;
  github?: GithubApi;
  readRepoFile?: (rel: string) => string | undefined | Promise<string | undefined>;
  loadImage?: (path: string) => import("@onplan/planner").CallImage | undefined | Promise<import("@onplan/planner").CallImage | undefined>;
  today?: () => string;
  requirements?: typeof readRequirements;
  /** Start the plan with the person's own AI even when the server has one. */
  own?: boolean;
  relay?: ReturnType<typeof ownAiClient>;
}

/** Who does the thinking in a run: the person's own AI, unless the server's is on and the run was started with it. */
async function runConfig(hub: Hub, teamId: string, runId: string | undefined, env: Record<string, string | undefined>): Promise<PlanConfig> {
  if (!serverAiOn(env)) return ownAiConfig(env);
  const saved = runId ? (await hub.db.query(`select body from plan_run_files where team_id = $1 and run_id = $2 and path = 'config.json'`, [teamId, runId]))[0] : undefined;
  return saved && isOwnConfig(JSON.parse(saved.body)) ? ownAiConfig(env) : buildPlanConfig(env);
}

async function baseDeps(hub: Hub, team: Team, opts: PlanRunJobDeps, runId?: string) {
  const env = opts.env ?? process.env;
  const config = opts.config ?? (opts.own ? ownAiConfig(env) : await runConfig(hub, team.id, runId, env));
  const relay = !opts.clients && isOwnConfig(config) ? (opts.relay ?? ownAiClient()) : undefined;
  const clients = opts.clients ?? (relay ? { [OWN_MODEL]: relay } : buildPlanClients(hub, team.id, config, env));
  let readRepoFile = opts.readRepoFile;
  if (!readRepoFile && opts.github && team.repo) {
    const base = await repoDefaultBranch(opts.github, team.repo);
    readRepoFile = async (rel) => {
      try {
        return await opts.github!.getFile(team.repo!, rel, base);
      } catch {
        return undefined;
      }
    };
  }
  return { env, config, clients, relay, readRepoFile };
}

function withStore(hub: Hub, team: Team, base: Awaited<ReturnType<typeof baseDeps>>, store: DbStore, opts: PlanRunJobDeps): Deps {
  const loadImage =
    opts.loadImage ??
    (async (p: string) => {
      const sha = uploadSha(p);
      if (!sha) return undefined;
      const up = await getUpload(hub, team.id, sha, store.runId);
      if (!up) return undefined;
      const mediaType = sniffImage(up.bytes);
      if (!mediaType) return undefined;
      return { path: p, mediaType, data: up.bytes.toString("base64"), sha256: sha };
    });
  return { config: base.config, clients: base.clients, store, readRepoFile: base.readRepoFile, today: opts.today, env: base.env, loadImage, requirements: () => (opts.requirements ?? readRequirements)(hub.db), onEvent: (type, meta) => hub.event(team.id, type, { runId: store.runId, ...meta }) };
}

/** A project named from the first words of its idea takes the product name the draft settled on. A name a person typed stays. */
async function nameFromDraft(hub: Hub, teamId: string, store: DbStore): Promise<void> {
  if (!store.exists("rounds/00/draft-catalog.json") || !store.exists("input/source.txt")) return;
  const drafted = (JSON.parse(store.read("rounds/00/draft-catalog.json")) as { id: string; answer?: string }[]).find((c) => c.id === "product.name")?.answer;
  const name = (drafted ?? "").replace(/\s+/g, " ").replace(/^["'“]+|["'”.]+$/g, "").trim();
  const team = await hub.teamById(teamId);
  if (!team || !name || name.length > 60 || team.name !== nameFromIdea(store.read("input/source.txt"))) return;
  await hub.rename(teamId, name);
}

async function finishRun(hub: Hub, teamId: string, run: PlanRun, store: DbStore, { config, relay }: Awaited<ReturnType<typeof baseDeps>>, result: RunResult): Promise<RunResult> {
  await run.flush();
  if (relay) await saveTask(hub, teamId, store.runId, relay.waiting);
  await nameFromDraft(hub, teamId, store);
  await saveRunMeta(hub.db, teamId, store.runId, { phase: run.state.phase, round: run.state.round, spentUsd: costOf(run.state, config) });
  return result;
}

async function safeRun(fn: () => Promise<RunResult>, run: PlanRun): Promise<RunResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof BudgetReached) return { phase: run.state.phase, message: e.message, files: [] };
    throw e;
  }
}

/** "plan-run": start a new run (payload.start) or resume the active one. */
export async function runPlanStartJob(hub: Hub, teamId: string, payload: Record<string, unknown> = {}, opts: PlanRunJobDeps = {}): Promise<RunResult> {
  const team = await hub.teamById(teamId);
  if (!team) throw new Error("Project not found");
  if (payload.start) {
    const base = await baseDeps(hub, team, opts);
    let source: Source;
    if (payload.useRepo) {
      if (!team.repo) throw new Error("Link a GitHub repo first.");
      if (!opts.github) throw new Error("GitHub is not configured.");
      const snap = await opts.github.getRepoSnapshot(team.repo);
      const branch = await repoDefaultBranch(opts.github, team.repo);
      const existingPlan: Record<string, string> = {};
      let used = 0;
      for (const name of ["BUILD_STEPS.md", "SPEC.md", "DECISIONS.md", "AGENTS.md", "CLAUDE.md", "BUILD.md", "PLAN.md", "PROGRESS.md"]) {
        try {
          const t = await opts.github.getFile(team.repo, name, branch);
          if (t !== undefined && used + t.length <= 90_000) {
            existingPlan[name] = t;
            used += t.length;
          }
        } catch {}
      }
      source = sourceFromSnapshot(snap.tree, snap.files, existingPlan);
      // The idea box of a repo plan is what the person wants next (DEC-103).
      source.want = String(payload.idea ?? "").trim();
    } else {
      const idea = String(payload.idea ?? "").trim();
      if (!idea) throw new Error("Write the idea first.");
      const intake = payload.intake ? normaliseIntake(payload.intake as Partial<IntakeForm>) : undefined;
      source = sourceFromIdea(idea, intake);
    }
    if (payload.intake && source.kind === "repo") source.intake = normaliseIntake(payload.intake as Partial<IntakeForm>);
    const store = typeof payload.runId === "string" && payload.runId ? await DbStore.open(hub.db, teamId, payload.runId) : await createDbStore(hub.db, teamId);
    const run = PlanRun.start(store.runId, source, withStore(hub, team, base, store, opts));
    await store.flush();
    const result = await safeRun(() => run.run(), run);
    return finishRun(hub, teamId, run, store, base, result);
  }
  const row = await activeRun(hub.db, teamId);
  if (!row) throw new Error("Start a plan run first.");
  const base = await baseDeps(hub, team, opts, row.id);
  const store = await DbStore.open(hub.db, teamId, row.id);
  const run = PlanRun.open(row.id, { ...withStore(hub, team, base, store, opts), config: base.config });
  const result = await safeRun(() => run.run(), run);
  return finishRun(hub, teamId, run, store, base, result);
}

function fillAnswerLines(rendered: string, ids: string[], values: Record<string, string>): string {
  const wanted = new Set(ids);
  const parts = rendered.split(/^## /m);
  const out = [parts[0]];
  for (const part of parts.slice(1)) {
    const id = /^([A-Za-z0-9]+)\b/.exec(part)?.[1];
    if (id && wanted.has(id) && values[id] !== undefined) {
      out.push(part.replace(/^Answer:[ \t]*.*$/m, () => `Answer: ${values[id].replace(/\r?\n/g, " ").trim()}`));
    } else out.push(part);
  }
  return out.join("## ");
}

async function answerTextFor(store: DbStore, phase: string, values: Record<string, string>, stateRound: number, opts: { acceptAllOther?: boolean; confirmSensitive?: boolean } = {}): Promise<{ file: string; text: string; errors: string[] }> {
  if (phase === "intent_answer") {
    const draft = JSON.parse(store.read("intent/intent-draft.json")) as IntentDraft;
    const rendered = renderIntentAnswers(draft, ".");
    const text = fillAnswerLines(rendered, intentAnswerIds(draft), values);
    return { file: "intent/answers.md", text, errors: parseIntentAnswers(text, draft).errors };
  }
  if (phase === "answer") {
    const dir = `rounds/${String(stateRound).padStart(2, "0")}`;
    const choices = JSON.parse(store.read(`${dir}/choices.json`)) as Choice[];
    const items = JSON.parse(store.read(`${dir}/items.json`)) as Item[];
    for (const c of choices) {
      if (values[c.id] !== undefined || c.kind === "person" || c.kind === "not_a_choice") continue;
      if (SENSITIVE_TOPICS.includes(c.topic ?? "other") ? opts.confirmSensitive : opts.acceptAllOther) values[c.id] = "accept";
    }
    const rendered = renderAnswers(stateRound, ".", choices, items);
    const text = fillAnswerLines(rendered, choices.map((c) => c.id), values);
    return { file: `${dir}/answers.md`, text, errors: parseAnswers(text, choices).errors };
  }
  if (phase === "preview_answer") {
    const pv = JSON.parse(store.read("preview/preview.json")) as Preview;
    const examples = store.read("plan/EXAMPLES.md");
    const rendered = renderPreviewAnswers(pv, examples, ".");
    const ids = [...new Set([...pv.previews.map((p) => p.example), ...exampleIds(examples), ...(pv.screens ?? []).map((sc) => sc.id)])];
    const text = fillAnswerLines(rendered, ids, values);
    return { file: "preview/answers.md", text, errors: parsePreviewAnswers(text, ids).errors };
  }
  throw new Error(`Nothing to answer at phase "${phase}".`);
}

/** Build the same answers.md text the CLI uses from the website's form values, and report parser errors. */
export async function buildPlanAnswers(hub: Hub, teamId: string, phase: string, values: Record<string, string>, opts: { acceptAllOther?: boolean; confirmSensitive?: boolean } = {}): Promise<{ file: string; text: string; errors: string[] }> {
  const row = await activeRun(hub.db, teamId);
  if (!row) throw new Error("Start a plan run first.");
  const store = await DbStore.open(hub.db, teamId, row.id);
  const state = JSON.parse(store.read("state.json")) as { round: number };
  return answerTextFor(store, phase, values, state.round, opts);
}

/** "plan-apply": write the person's answers and continue the run. */
export async function runPlanApplyJob(hub: Hub, teamId: string, payload: Record<string, unknown> = {}, opts: PlanRunJobDeps = {}): Promise<RunResult> {
  const team = await hub.teamById(teamId);
  if (!team) throw new Error("Project not found");
  const row = await activeRun(hub.db, teamId);
  if (!row) throw new Error("Start a plan run first.");
  const store = await DbStore.open(hub.db, teamId, row.id);
  const base = await baseDeps(hub, team, opts, row.id);
  const run = PlanRun.open(row.id, { ...withStore(hub, team, base, store, opts), config: base.config });
  const phase = typeof payload.phase === "string" && payload.phase ? payload.phase : run.state.phase;
  let file: string;
  let text: string;
  if (typeof payload.text === "string") {
    file = phase === "intent_answer" ? "intent/answers.md" : phase === "answer" ? `${run.roundDir()}/answers.md` : phase === "preview_answer" ? "preview/answers.md" : "";
    if (!file) throw new Error(`Nothing to apply at phase "${phase}".`);
    text = payload.text;
  } else {
    const built = await answerTextFor(store, phase, (payload.values ?? {}) as Record<string, string>, run.state.round, { acceptAllOther: payload.acceptAllOther === true });
    if (built.errors.length) throw new Error(`The answers file isn't finished:\n${built.errors.map((e) => `- ${e}`).join("\n")}`);
    file = built.file;
    text = built.text;
  }
  store.write(file, text);
  const result = await safeRun(async () => {
    await run.apply();
    return run.run();
  }, run);
  return finishRun(hub, teamId, run, store, base, result);
}

export interface PlanStep {
  /** task: the AI's turn. person: the person answers on the page. working: onplan is busy. ready: the plan is finished. stopped: the server's AI stopped partway. */
  state: "none" | "task" | "person" | "working" | "ready" | "stopped";
  task?: PlanTask;
  phase?: string;
}

/** Whose turn it is on a project's plan. */
export async function planStep(hub: Hub, teamId: string, opts: PlanRunJobDeps = {}): Promise<PlanStep> {
  if (await activeJob(hub, teamId)) return { state: "working" };
  const view = await activeRunView(hub, teamId);
  if (!view) return { state: "none" };
  const phase = view.state.phase as string;
  if (phase === "done" || phase === "stopped") return { state: "ready", phase };
  let task = await openTask(hub, teamId);
  if (task) return { state: "task", task, phase };
  if (phase === "intent_answer" || phase === "preview_answer") return { state: "person", phase };
  const round = `rounds/${String(view.state.round).padStart(2, "0")}`;
  if (phase === "answer" && !(await getRunFile(hub, teamId, `${round}/resolution.json`)) && JSON.parse((await getRunFile(hub, teamId, `${round}/choices.json`)) ?? "[]").length) return { state: "person", phase };
  // A model step with no task yet: a replan, or a run the server's AI began before it was turned off. Going on makes the task.
  if (!isOwnConfig(await runConfig(hub, teamId, view.row.id, opts.env ?? process.env))) return { state: "stopped", phase };
  await runPlanStartJob(hub, teamId, {}, opts);
  task = await openTask(hub, teamId);
  return task ? { state: "task", task, phase } : planStep(hub, teamId, opts);
}

/** Check an answer from the person's own AI and, when it passes, take the plan to its next stop. */
export async function submitTask(hub: Hub, teamId: string, taskId: string, answer: string, opts: PlanRunJobDeps = {}): Promise<Submitted> {
  const team = await hub.teamById(teamId);
  if (!team) throw new Error("Project not found");
  if (await activeJob(hub, teamId)) return { accepted: false, errors: ["onplan is still working on the last step. Wait a few seconds and send this again."] };
  const sent = await submitAnswer(hub, teamId, taskId, answer, async (store, relay) => {
    const base = await baseDeps(hub, team, { ...opts, own: true, relay }, store.runId);
    const run = PlanRun.open(store.runId, { ...withStore(hub, team, base, store, opts), config: base.config });
    const result = await run.run();
    await finishRun(hub, teamId, run, store, base, result);
    return !!relay.used;
  });
  await hub.event(teamId, "plan_answer", { task: taskId, accepted: sent.accepted, problems: sent.errors.length });
  return sent;
}

/** What a plan has cost so far, up to its last model call; the run's own row is only written when a job ends. */
export function runSpend(view: RunFileView, env: Record<string, string | undefined> = process.env): number {
  return Math.max(costOf(view.state, buildPlanConfig(env)), view.row.spentUsd);
}

export interface RunFileView {
  row: PlanRunRow;
  state: any;
}

export async function activeRunView(hub: Hub, teamId: string): Promise<RunFileView | undefined> {
  const row = await activeRun(hub.db, teamId);
  if (!row) return undefined;
  const s = (await hub.db.query(`select body from plan_run_files where team_id = $1 and run_id = $2 and path = 'state.json'`, [teamId, row.id]))[0];
  if (!s) return undefined;
  return { row, state: JSON.parse(s.body) };
}

export async function getRunFile(hub: Hub, teamId: string, filePath: string): Promise<string | undefined> {
  const row = await activeRun(hub.db, teamId);
  if (!row) return undefined;
  const r = (await hub.db.query(`select body from plan_run_files where team_id = $1 and run_id = $2 and path = $3`, [teamId, row.id, filePath]))[0];
  return r?.body;
}

export async function getRunFiles(hub: Hub, teamId: string, prefix: string): Promise<Record<string, string>> {
  const row = await activeRun(hub.db, teamId);
  if (!row) return {};
  const rows = await hub.db.query(`select path, body from plan_run_files where team_id = $1 and run_id = $2 and path like $3 order by path`, [teamId, row.id, `${prefix.replace(/[%_]/g, (m) => `\\${m}`)}%`]);
  return Object.fromEntries(rows.map((r: any) => [r.path, r.body]));
}

export async function listRunPaths(hub: Hub, teamId: string, prefix: string): Promise<string[]> {
  const row = await activeRun(hub.db, teamId);
  if (!row) return [];
  const rows = await hub.db.query(`select path from plan_run_files where team_id = $1 and run_id = $2 and path like $3 order by path`, [teamId, row.id, `${prefix.replace(/[%_]/g, (m) => `\\${m}`)}%`]);
  return rows.map((r: any) => r.path);
}

/** The finished run's files, as they go into the repo. Throws when the plan isn't ready to lock. */
export async function finalPlanFiles(hub: Hub, teamId: string): Promise<Record<string, string>> {
  const row = await activeRun(hub.db, teamId);
  if (!row) throw new Error("Start a plan run first.");
  const store = await DbStore.open(hub.db, teamId, row.id);
  const state = JSON.parse(store.read("state.json")) as { phase: string };
  if (state.phase !== "done" && state.phase !== "stopped") throw new Error("The plan run isn't finished yet.");
  const names = ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md", "INTENT.md", "EXAMPLES.md", "PREVIEW.md", "INTAKE.md", "LOOK.md", "REPO_MAP.md", "CLAUDE.md", "PROGRESS.md", "onplan-record.json"];
  const files: Record<string, string> = {};
  for (const n of names) if (store.exists(`final/${n}`)) files[n] = store.read(`final/${n}`);
  if (!files["SPEC.md"]) throw new Error("No final plan files to lock.");
  const built = buildMdFromPlanFiles({ specMd: files["SPEC.md"] ?? "", buildStepsMd: files["BUILD_STEPS.md"] ?? "", decisionsMd: files["DECISIONS.md"] ?? "", today: hub.today() });
  if (built.gaps.length) throw new Error(`Blocking gaps:\n${built.gaps.map((g) => `- ${g}`).join("\n")}`);
  files["BUILD.md"] = built.md;
  return files;
}

export const NEXT_MILESTONE = "Read AGENTS.md and build the next milestone.";

/** AGENTS.md always says how to build the next milestone, so any agent can, with nothing but the repo. */
export function withNextMilestone(agentsMd: string): string {
  if (/^## Build the next milestone/m.test(agentsMd)) return agentsMd;
  return `${agentsMd.trimEnd()}

## Build the next milestone
When someone asks you to build the next milestone:
1. Take the first milestone in BUILD.md whose step PROGRESS.md doesn't show as done. M1 is Step 1, M2 is Step 2. Write its id to \`.onplan/current-milestone\`.
2. Read that step in BUILD_STEPS.md, and the decisions and SPEC.md parts it names. Build only that step.
3. Run the milestone's check until it passes. Never skip or weaken a test to get there.
4. Set the step's Status to done in PROGRESS.md (the milestone doesn't count as built without it) and open one pull request whose title starts with the milestone id, for example \`M1: short title\`.
5. If the plan doesn't answer something, stop and ask instead of guessing.
`;
}

/** Lock the finished run: one pull request with the plan files, or the first commit when the repo is empty. lockPlan adds the plan-check workflow. */
export async function lockPlanRun(hub: Hub, teamId: string, github?: GithubApi, opts: { stopHook?: boolean } = {}): Promise<{ prUrl: string; message: string; files: Record<string, string>; committed: boolean; version: number }> {
  const files = await finalPlanFiles(hub, teamId);
  files["AGENTS.md"] = withNextMilestone(files["AGENTS.md"] ?? "# Instructions for agents\n");
  if (opts.stopHook !== false) {
    files[".claude/hooks/onplan-stop.mjs"] = TEMPLATES["onplan-stop.mjs"];
    files[".claude/settings.json"] = TEMPLATES["claude-settings.json.tmpl"];
    files[".cursor/hooks.json"] = JSON.stringify({ version: 1, hooks: { stop: [{ command: "node .claude/hooks/onplan-stop.mjs --cursor" }] } }, null, 2) + "\n";
    const lockTeam = await hub.teamById(teamId);
    let gi = "";
    if (lockTeam?.repo && github?.getFile) {
      try {
        const branch = await repoDefaultBranch(github, lockTeam.repo);
        gi = (await github.getFile(lockTeam.repo, ".gitignore", branch)) ?? "";
      } catch {}
    }
    if (!/^\.onplan\/?\s*$/m.test(gi)) gi = `${gi.trimEnd()}${gi.trim() ? "\n" : ""}.onplan/\n`;
    files[".gitignore"] = gi;
  }
  const { prUrl, committed, version } = await lockPlan(teamId, files, { hub, github, runId: (await activeRun(hub.db, teamId))?.id });
  const team = await hub.teamById(teamId);
  if (team) await hub.pushPlan(team, files["BUILD.md"]);
  await savePlanSession(hub, teamId, { state: committed ? "locked" : "checked", docs: files });
  await hub.event(teamId, "plan_lock", { prUrl });
  if (committed) {
    await hub.event(teamId, "plan_locked", { prUrl });
    return { prUrl, files, committed, version, message: `The plan is saved in ${team?.repo} and locked.` };
  }
  return { prUrl, files, committed, version, message: `Opened a pull request: ${prUrl}. The plan stays unlocked until the pull request is merged.` };
}

/** Start a replan run from the locked plan (drift-raised choices, later decision changes). */
export async function adoptReplanRun(hub: Hub, team: Team, items: Omit<Item, "id">[], opts: { github?: GithubApi; env?: Record<string, string | undefined>; today?: () => string; change?: { from: string; to: string; why: string } } = {}): Promise<{ runId: string; store: DbStore }> {
  const env = opts.env ?? process.env;
  const prevRow = await activeRun(hub.db, team.id);
  let files: PlanFiles | undefined;
  let tree: string[] = [];
  if (prevRow) {
    const prev = await DbStore.open(hub.db, team.id, prevRow.id);
    if (prev.exists("state.json")) {
      try {
        tree = (JSON.parse(prev.read("state.json")) as { source?: { tree?: string[] } }).source?.tree ?? [];
      } catch {}
    }
    const names: (keyof PlanFiles)[] = ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md"];
    if (names.every((n) => prev.exists(`final/${n}`))) {
      files = Object.fromEntries(names.map((n) => [n, prev.read(`final/${n}`)])) as unknown as PlanFiles;
    }
  }
  if (!files) {
    const session = await loadPlanSession(hub, team.id);
    if (session && ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md"].every((n) => typeof session.docs[n] === "string" && session.docs[n])) {
      files = { "SPEC.md": session.docs["SPEC.md"], "BUILD_STEPS.md": session.docs["BUILD_STEPS.md"], "AGENTS.md": session.docs["AGENTS.md"], "DECISIONS.md": session.docs["DECISIONS.md"] };
    }
  }
  if (!files && team.repo && opts.github) {
    const base = await repoDefaultBranch(opts.github, team.repo);
    const got: Record<string, string> = {};
    for (const n of ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md"]) {
      try {
        const t = await opts.github.getFile(team.repo, n, base);
        if (t !== undefined) got[n] = t;
      } catch {}
    }
    if (got["SPEC.md"] && got["BUILD_STEPS.md"]) files = { "SPEC.md": got["SPEC.md"], "BUILD_STEPS.md": got["BUILD_STEPS.md"], "AGENTS.md": got["AGENTS.md"] ?? "", "DECISIONS.md": got["DECISIONS.md"] ?? "" };
  }
  if (!files) throw new Error("No locked plan files found to replan from.");
  const config = serverAiOn(env) ? buildPlanConfig(env) : ownAiConfig(env);
  const store = await createDbStore(hub.db, team.id);
  const run = PlanRun.adopt(store.runId, "repo", files, tree, items, { config, clients: {}, store, today: opts.today, env, ...(opts.change ? { change: opts.change } : {}) });
  await store.flush();
  await saveRunMeta(hub.db, team.id, store.runId, { phase: run.state.phase, round: run.state.round, spentUsd: costOf(run.state, config) });
  return { runId: store.runId, store };
}

export interface DecisionLine {
  id: string;
  text: string;
  line: string;
}

/** Every DEC-n line in DECISIONS.md (marked replaced or not). */
export function parseDecisions(md: string): DecisionLine[] {
  const out: DecisionLine[] = [];
  for (const line of md.split("\n")) {
    const m = /\*\*(DEC-\d+)\*\*/.exec(line);
    if (!m) continue;
    const text = line.replace(/^[-*]\s*/, "").replace(`**${m[1]}**`, "").trim();
    out.push({ id: m[1], text, line });
  }
  return out;
}

/** The locked DECISIONS.md: the repo's default branch via the GitHub App, else the run's final/ files, else the old session docs. */
export async function loadLockedDecisions(hub: Hub, team: Team, github?: GithubApi): Promise<string | undefined> {
  if (team.repo && github) {
    try {
      const base = await repoDefaultBranch(github, team.repo);
      const text = await github.getFile(team.repo, "DECISIONS.md", base);
      if (text && text.trim()) return text;
    } catch {}
  }
  const row = await activeRun(hub.db, team.id);
  if (row) {
    const store = await DbStore.open(hub.db, team.id, row.id);
    if (store.exists("final/DECISIONS.md")) return store.read("final/DECISIONS.md");
  }
  const session = await loadPlanSession(hub, team.id);
  return session?.docs["DECISIONS.md"];
}

/** Start a replan for one changed decision. Only the project owner may do this. */
export async function startDecisionChange(
  hub: Hub,
  team: Team,
  userId: string,
  oldId: string,
  newDecision: string,
  why: string,
  opts: { github?: GithubApi; env?: Record<string, string | undefined>; today?: () => string } = {},
): Promise<{ runId: string; item: string }> {
  const mem = (await hub.db.query(`select role from memberships where user_id = $1 and team_id = $2`, [userId, team.id]))[0];
  if (!mem || mem.role !== "owner") throw new Error("Only the project owner can change a locked decision.");
  if (!/^DEC-\d+$/.test(oldId)) throw new Error(`${oldId} is not a decision id.`);
  if (!newDecision.trim()) throw new Error("Write the new decision.");
  if (!why.trim()) throw new Error("Write the reason for the change.");
  const md = await loadLockedDecisions(hub, team, opts.github);
  if (!md) throw new Error("No locked DECISIONS.md found.");
  const dec = parseDecisions(md).find((d) => d.id === oldId);
  if (!dec) throw new Error(`${oldId} is not in DECISIONS.md.`);
  const item = `The person changed ${oldId} from "${dec.text}" to "${newDecision.trim()}", because ${why.trim()}`;
  const { runId } = await adoptReplanRun(hub, team, [{ source: "change", models: [], text: item }], { github: opts.github, env: opts.env, today: opts.today, change: { from: oldId, to: newDecision.trim(), why: why.trim() } });
  return { runId, item };
}

export interface CatalogAdditionRow {
  teamId: string;
  teamName: string;
  runId: string;
  createdAt: string;
  additions: CatalogAddition[];
}

export async function listCatalogAdditions(hub: Hub): Promise<CatalogAdditionRow[]> {
  const rows = await hub.db.query(
    `select f.team_id, f.run_id, f.body, r.created_at, t.name from plan_run_files f
     join plan_runs r on r.team_id = f.team_id and r.id = f.run_id
     join teams t on t.id = f.team_id
     where f.path = 'catalog-additions.json' order by r.created_at desc`,
  );
  const out: CatalogAdditionRow[] = [];
  for (const r of rows) {
    let additions: CatalogAddition[] = [];
    try {
      const parsed = JSON.parse(r.body);
      if (Array.isArray(parsed)) additions = parsed;
    } catch {}
    out.push({ teamId: r.team_id, teamName: r.name, runId: r.run_id, createdAt: r.created_at, additions });
  }
  return out;
}

/** True when a project has an old plan_sessions row but no planner run yet. */
export function isOldWorkflowSession(hasRun: boolean, session: { state?: string; docs?: Record<string, string> } | undefined): boolean {
  return !hasRun && !!session;
}

/**
 * A project's newest job and its plan run, read so they agree: the job first. A job saves the run before it ends, so an
 * ended job always comes with the run it left. Read the other way round, a job that ends in between makes a finished
 * plan look like one that stopped partway.
 */
export async function planNow(hub: Hub, teamId: string) {
  const job = await latestJob(hub, teamId);
  return { job, view: await activeRunView(hub, teamId) };
}
