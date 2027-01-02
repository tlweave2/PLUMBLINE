import path from "node:path";
import crypto from "node:crypto";
import { PlanConfig, validateConfig } from "./config.js";
import { AnswerRejected, CallImage, ModelCallError, ModelClient, NeedsManualAnswer, anthropicClient, manualClient } from "./models.js";
import { Prompt, loadPrompt, loadTemplateFile } from "./prompts.js";
import { extractJson } from "./json.js";
import { Catalog, CatalogAddition, loadCatalog, normalise, questionsFor } from "./catalog.js";
import { ASKED_AT_INTAKE, answerText, factsFrom, fitBudget, intakeRequirementAnswers, rawAnswer, renderRequirements, requirementsToAsk, shownAnswer, type DraftAnswer, type Requirements } from "./requirements.js";
import { Finding, blocking, lintPlanFiles, type LintOptions } from "./lint.js";
import { Item, Outline, collectItems, validateOutline } from "./collect.js";
import { Choice, SENSITIVE_TOPICS, appendDecisions, choiceAudience, coverLeftovers, isOpen, withRecommended, parseAnswers, renderAnswers, resolve, resolveBuilder, validateChoices } from "./choices.js";
import { MAX_USER_QUESTIONS, isPersonsOwn, itemAudience } from "./audience.js";
import { isPlaceholder } from "./labels.js";
import { PLAN_FILE_NAMES, PlanFiles, backticked, decisionIds, looksLikePath, parseSteps } from "./planfiles.js";
import { coverageKind, renderCoverage, renderTasteTopics, type CoverageKind } from "./coverage.js";
import { lessonsFromRun, pickLessons, renderCoverLessons, renderTasteLessons, type Lesson } from "./lessons.js";
import { judgePlanCheck, planCheckBrief, planCheckFindings, planHash, renderPlanCheck, validatePlanCheck, type PlanCheck, type PlanCheckAnswer } from "./plancheck.js";
import { IntentDraft, type IntentAnswer, Preview, exampleIds, wrongFeatures, ideaSentences, lintTrace, numbered, parseIntentAnswers, parsePreviewAnswers, renderIntentAnswers, renderPreviewAnswers, validateIntent, writeIntentFiles } from "./intent.js";
import { ReviseAnswer, applyReviseAnswer } from "./revise.js";
import { readRepoFileFromDir, type Source } from "./source.js";
import { ROOT_COMMAND_SOURCES, collectSurveyFiles, isCommandSource, pickSurveyFiles, renderRepoMap, validateRepoMap, type RepoMap } from "./survey.js";
import { FsStore, RunStore } from "./store.js";
import { IntakeForm, intakeDecisions, intakeItems, intakeQuestionAnswers, isYouChoose, normaliseIntake, renderIntake, renderIntakeDecisions, type IntakeDecision } from "./intake.js";
import { loadImageFromPath } from "./images.js";
import { validateScreens } from "./layout.js";

export const PROMPT_NAMES = ["survey", "intent", "draft", "import", "outline", "sort", "revise", "preview", "generalize", "look", "plancheck"] as const;
export type PromptName = (typeof PROMPT_NAMES)[number];

export interface RoundRecord {
  round: number;
  items: number;
  bySource: Record<string, number>;
  dismissedHits: number;
  choices?: number;
  byKind?: Record<string, number>;
}

export interface State {
  version: 1;
  source: { kind: Source["kind"] | "locked"; path: string; buildTypes: string[]; tree: string[]; intake?: IntakeForm };
  phase: "survey" | "intent" | "intent_answer" | "draft" | "sort" | "answer" | "outline" | "preview" | "preview_answer" | "finalize" | "done" | "stopped";
  /** For a repo source: set once the survey wrote plan/REPO_MAP.md; verified is false when paths were checked against the agent's own file list. */
  survey?: { verified: boolean; features: number };
  /** Which end state a "finalize" phase is finishing as. */
  finalPhase?: "done" | "stopped";
  round: number;
  /** Steps the next outline round reads; empty means all. */
  onlySteps: number[];
  dismissed: string[];
  rounds: RoundRecord[];
  /** Set when the round limit is reached: the leftovers go to the person once more, then the run ends without another outline round. */
  lastAnswers?: boolean;
  /** How many sets of questions the person has been shown, and how many questions in them. */
  questionSets?: number;
  asked?: number;
  /** The round after which no question for the person was left, and why the loop stopped there. */
  settled?: { round: number; reason: string };
  /** Set once the person has said ok to every preview. */
  previewApproved?: boolean;
  /** The last plan check of a game or app plan (DEC-110); the plan locks only when the check of its final version passed. */
  planCheck?: PlanCheck;
  /** The run's first plan check, whose gaps are what the plan missed at first (DEC-111). */
  firstPlanCheck?: PlanCheck;
  /** Set once this run's lessons were handed to deps.onLessons. */
  lessonsSaved?: boolean;
  /** Why the loop stopped and everything it left for the person to settle. */
  exit?: { reason: string; leftovers: { source: Item["source"]; step?: number; text: string; audience?: Item["audience"] }[] };
  /** Things that changed how the run works partway, for the run log (for example a prompt upgrade). */
  notes?: string[];
  /** Tokens per model; "estimated" counts manual answers whose tokens were estimated from length. */
  usage: Record<string, { calls: number; input: number; output: number; estimated: number }>;
  /** Set for a replan started by a person changing one locked decision. */
  change?: { from: string; to: string; why: string };
  /** Exact versions that made this plan, so it can be re-checked under newer rules. */
  record: { prompts: Record<string, { file: string; sha256: string }>; catalogVersion: number; catalogSha256: string; catalogFile?: string; catalogSource?: "postgres" | "file"; requirementsVersion?: string; models: Record<string, string> };
  createdAt: string;
  updatedAt: string;
}

export interface RunResult {
  phase: State["phase"];
  message: string;
  /** Files the person should open next. */
  files: string[];
}

export interface Deps {
  config: PlanConfig;
  /** Clients by model id; when omitted, built from the config (API key from the env, else manual). */
  clients?: Record<string, ModelClient>;
  env?: NodeJS.ProcessEnv;
  today?: () => string;
  catalogFile?: string;
  /** The requirements catalog, when it is loaded somewhere (Postgres on the website). Read once, for the draft; none means only the file's questions. */
  requirements?: () => Promise<Requirements | undefined>;
  promptsDir?: string;
  /** Where the checklist packs' reference plans live (packages/planner/packs). */
  packsDir?: string;
  /** What onplan learned from this person's own earlier runs (DEC-111); read once per run. */
  lessons?: () => Promise<Lesson[]>;
  /** Keep what this run taught, in the person's own account. */
  onLessons?: (lessons: Lesson[]) => Promise<void>;
  /** Where the run's files live. Defaults to a folder on disk at dir (FsStore). */
  store?: RunStore;
  /** Read a repo file for repoContext (GitHub on the website, the local folder for the CLI). */
  readRepoFile?: (rel: string) => string | undefined | Promise<string | undefined>;
  /** Load an image listed in intake.md (uploads on the website, files on the CLI). */
  loadImage?: (path: string) => CallImage | undefined | Promise<CallImage | undefined>;
  /** For a replan: the locked decision the person changed and its replacement. */
  change?: { from: string; to: string; why: string };
  /** Told about things that went wrong without stopping the plan. */
  onEvent?: (type: "plan_model_failed", meta: Record<string, unknown>) => void | Promise<void>;
}

const ONLY_YOU = "only you know this";
const today = () => new Date().toISOString().slice(0, 10);
const j = (x: unknown) => JSON.stringify(x, null, 2) + "\n";
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export class PlanRun {
  readonly dir: string;
  state!: State;
  private clients: Record<string, ModelClient>;
  private prompts = new Map<string, Prompt>();
  private catalog!: Catalog;
  private manualWaits: NeedsManualAnswer[] = [];
  private store: RunStore;
  private fsStore: boolean;

  constructor(dir: string, private deps: Deps) {
    this.dir = path.resolve(dir);
    validateConfig(deps.config);
    this.store = deps.store ?? new FsStore(dir);
    this.fsStore = this.store instanceof FsStore;
    this.clients = deps.clients ?? buildClients(deps.config, this.fsStore ? path.join(this.dir, "manual") : "manual", deps.env ?? process.env);
  }

  /* ---------- files ---------- */
  p(...parts: string[]) {
    return this.fsStore ? path.join(this.dir, ...parts) : parts.join("/");
  }
  write(rel: string, text: string) {
    this.store.write(rel, text);
  }
  read(rel: string) {
    return this.store.read(rel);
  }
  exists(rel: string) {
    return this.store.exists(rel);
  }
  async flush() {
    await this.store.flush?.();
  }
  roundDir(r = this.state.round) {
    return `rounds/${String(r).padStart(2, "0")}`;
  }
  planFiles(): PlanFiles {
    return Object.fromEntries(PLAN_FILE_NAMES.map((n) => [n, this.exists(`plan/${n}`) ? this.read(`plan/${n}`) : ""])) as unknown as PlanFiles;
  }
  savePlan(files: Partial<PlanFiles>) {
    for (const [n, t] of Object.entries(files)) if (typeof t === "string") this.write(`plan/${n}`, t.endsWith("\n") ? t : t + "\n");
  }
  save() {
    this.state.updatedAt = new Date().toISOString();
    this.write("state.json", j(this.state));
    this.write("run-log.md", runLog(this.state, this.deps.config));
  }

  /* ---------- start ---------- */
  static start(dir: string, source: Source, deps: Deps): PlanRun {
    const run = new PlanRun(dir, deps);
    if (run.exists("state.json")) throw new Error(`${run.dir} already holds a plan run. Continue it with: npm run plan -- --dir ${dir}`);
    const { catalog, sha256 } = loadCatalog(deps.catalogFile);
    const now = new Date().toISOString();
    run.state = {
      version: 1,
      source: { kind: source.kind, path: source.path, buildTypes: source.buildTypes, tree: source.tree, ...(source.intake ? { intake: normaliseIntake(source.intake) } : {}) },
      // A repo is read before anything else (DEC-103); an idea starts at intent.
      phase: source.kind === "repo" ? "survey" : "intent",
      round: 0,
      onlySteps: [],
      dismissed: [],
      rounds: [],
      usage: {},
      record: { prompts: {}, catalogVersion: catalog.version, catalogSha256: sha256, catalogFile: deps.catalogFile ? path.resolve(deps.catalogFile) : undefined, models: Object.fromEntries(deps.config.models.map((m) => [m.id, `${m.api}:${m.model ?? ""}`])) },
      createdAt: now,
      updatedAt: now,
    };
    run.write("config.json", j(deps.config));
    run.write("input/source.txt", source.text);
    run.write("input/sentences.json", j(source.kind === "idea" ? ideaSentences(source.text) : []));
    // A repo plan's idea box is what the person wants next (DEC-103); an empty box is kept so intent asks for it.
    if (source.kind === "repo") run.write("input/want.txt", (source.want ?? "").trim());
    if (Object.keys(source.existingPlan).length) run.write("input/existing-plan.json", j(source.existingPlan));
    if (source.intake) {
      const form = normaliseIntake(source.intake);
      const decisions = intakeDecisions(form, (deps.today ?? today)());
      run.write("input/intake.md", renderIntake(form));
      run.write("input/intake.json", j({ form, decisions }));
      run.write("plan/INTAKE.md", renderIntake(form));
      if (decisions.length) run.write("plan/DECISIONS.md", renderIntakeDecisions(decisions, (deps.today ?? today)()));
    }
    run.save();
    return run;
  }

  /** Start from a repo whose plan files are already locked, to settle new choices (blocked notes, drift). */
  static adopt(dir: string, repoPath: string, files: PlanFiles, tree: string[], items: Omit<Item, "id">[], deps: Deps): PlanRun {
    const run = new PlanRun(dir, deps);
    const { catalog, sha256 } = loadCatalog(deps.catalogFile);
    const now = new Date().toISOString();
    run.state = {
      version: 1,
      source: { kind: "locked", path: path.resolve(repoPath), buildTypes: [], tree },
      phase: "sort",
      round: 0,
      onlySteps: [],
      dismissed: [],
      rounds: [],
      usage: {},
      ...(deps.change ? { change: deps.change } : {}),
      record: { prompts: {}, catalogVersion: catalog.version, catalogSha256: sha256, catalogFile: deps.catalogFile ? path.resolve(deps.catalogFile) : undefined, models: Object.fromEntries(deps.config.models.map((m) => [m.id, `${m.api}:${m.model ?? ""}`])) },
      createdAt: now,
      updatedAt: now,
    };
    run.write("config.json", j(deps.config));
    run.savePlan(files);
    const its = items.map((it, i) => ({ id: `I${i + 1}`, ...it }));
    run.write(`${run.roundDir()}/items.json`, j(its));
    run.state.rounds.push({ round: 0, items: its.length, bySource: countBy(its, (i) => i.source), dismissedHits: 0 });
    run.save();
    return run;
  }

  static open(dir: string, deps: Omit<Deps, "config"> & { config?: PlanConfig }): PlanRun {
    const abs = path.resolve(dir);
    const store = deps.store ?? new FsStore(dir);
    if (!store.exists("state.json")) throw new Error(`No plan run in ${abs}. Start one with: npm run plan -- <idea file or repo folder> --dir ${dir}`);
    const config = deps.config ?? (JSON.parse(store.read("config.json")) as PlanConfig);
    const state = JSON.parse(store.read("state.json")) as State;
    const change = deps.change ?? state.change;
    const run = new PlanRun(abs, { ...deps, config, store, catalogFile: deps.catalogFile ?? state.record.catalogFile, ...(change ? { change } : {}) });
    run.state = state;
    return run;
  }

  /** The plan files plus the person's confirmed intent and examples, for every reader. */
  fullPlanText(files: PlanFiles): string {
    const extra = ["INTENT.md", "EXAMPLES.md", "INTAKE.md", "LOOK.md", "REPO_MAP.md"].filter((n) => this.exists(`plan/${n}`)).map((n) => `===== FILE: ${n} =====\n\n${this.read(`plan/${n}`)}`);
    return `${planText(files)}${extra.length ? `\n\n${extra.join("\n\n")}` : ""}`;
  }

  private intake(): { form: IntakeForm; decisions: IntakeDecision[] } | undefined {
    if (!this.exists("input/intake.json")) return undefined;
    try {
      const d = JSON.parse(this.read("input/intake.json")) as { form?: Partial<IntakeForm>; decisions?: IntakeDecision[] };
      const form = normaliseIntake(d.form ?? {});
      return { form, decisions: d.decisions ?? intakeDecisions(form, (this.deps.today ?? today)()) };
    } catch {
      return undefined;
    }
  }

  /** The checked repo map of a repo plan, once the survey wrote it. */
  repoMap(): RepoMap | undefined {
    return this.exists("plan/REPO_MAP.json") ? (JSON.parse(this.read("plan/REPO_MAP.json")) as RepoMap) : undefined;
  }

  /** What the person wrote in the idea box of a repo plan: what they want next. INTENT.md also has their answer to "What should change first?". */
  want(): string {
    return this.exists("input/want.txt") ? this.read("input/want.txt").trim() : "";
  }

  sentences(): string[] {
    return this.exists("input/sentences.json") ? JSON.parse(this.read("input/sentences.json")) : [];
  }

  /** The lint's view of the source: a repo plan with a survey also gets the What exists, rebuild and baseline rules. */
  lintOptions(): LintOptions {
    const map = this.state.source.kind === "repo" ? this.repoMap() : undefined;
    const appBuild = (this.state.source.buildTypes ?? []).some((t) => ["web", "mobile", "game"].includes(t));
    // A new game or app is checked against the whole checklist; a repo plan only plans the next piece of work.
    const coverage = this.state.source.kind === "repo" ? undefined : coverageKind(this.state.source.buildTypes);
    return { repoTree: this.state.source.tree, ...(map ? { repoMap: { testCommand: map.commands.test?.command } } : {}), ...(appBuild ? { appBuild } : {}), ...(coverage ? { coverage } : {}) };
  }

  /** Every check: the plan rules, plus traceability once the person has confirmed examples. */
  lintAll(files: PlanFiles): Finding[] {
    const out = lintPlanFiles(files, this.lintOptions());
    if (this.exists("plan/EXAMPLES.md")) out.push(...lintTrace(files["SPEC.md"], files["BUILD_STEPS.md"], this.read("plan/EXAMPLES.md"), this.sentences().length));
    return out;
  }

  /** For a plan about an existing repo: the repo files the plan names, so readers see the real interfaces. */
  async repoContext(files: PlanFiles, cap = 40_000): Promise<string> {
    if (this.state.source.kind === "idea") return "";
    const tree = new Set(this.state.source.tree);
    const named = [...new Set(backticked(`${files["BUILD_STEPS.md"]}\n${files["SPEC.md"]}`).filter(looksLikePath))].filter((f) => tree.has(f));
    const readRepoFile = this.deps.readRepoFile ?? readRepoFileFromDir(this.state.source.path);
    const parts: string[] = [];
    let used = 0;
    for (const rel of named) {
      let body: string | undefined;
      try {
        body = await readRepoFile(rel);
      } catch {
        continue;
      }
      if (body === undefined) continue;
      if (used + body.length > cap) continue;
      used += body.length;
      parts.push(`===== REPO FILE: ${rel} =====\n${body}`);
    }
    return parts.length ? `\n\n## Repo files the plan names (they already exist)\n\n${parts.join("\n\n")}` : "";
  }

  /* ---------- model calls ---------- */
  private prompt(name: PromptName): Prompt {
    if (!this.prompts.has(name)) {
      const pinned = this.state.record.prompts[name]?.file;
      const pr = loadPrompt(name, pinned, this.deps.promptsDir);
      if (pinned && pr.sha256 !== this.state.record.prompts[name].sha256) {
        throw new Error(`Prompt ${pinned} changed since this run started. Prompts are versioned: add a new ${name}.vN.md file instead of editing one in use.`);
      }
      this.state.record.prompts[name] = { file: pr.file, sha256: pr.sha256 };
      this.prompts.set(name, pr);
    }
    return this.prompts.get(name)!;
  }

  private async call(name: PromptName, modelId: string, user: string, suffix = "", images?: CallImage[], opts: { slots?: string[]; check?: (raw: string) => string[] } = {}): Promise<string> {
    const pr = this.prompt(name);
    const callId = `r${this.state.round}-${name}-${modelId}${suffix}`;
    const rec = `calls/${callId}.json`;
    if (this.exists(rec)) return JSON.parse(this.read(rec)).response as string;
    const client = this.clients[modelId];
    if (!client) throw new Error(`No client for model "${modelId}"`);
    const budget = this.deps.config.budgetUsd;
    const spent = costOf(this.state, this.deps.config);
    if (budget !== undefined && client.spec.api === "anthropic" && spent >= budget) {
      throw new BudgetReached(`This run has spent about $${spent.toFixed(2)}, which reaches budgetUsd ($${budget}). Raise budgetUsd in config.json and run the same command again to go on.`);
    }
    const u = (this.state.usage[modelId] ??= { calls: 0, input: 0, output: 0, estimated: 0 });
    let result;
    try {
      result = await client.call({ callId, system: pr.text, user, ...(images?.length ? { images } : {}), ...(opts.slots?.length ? { slots: opts.slots } : {}) });
    } catch (e) {
      if (e instanceof ModelCallError && e.usage) {
        u.calls += 1;
        u.input += e.usage.input;
        u.output += e.usage.output;
        this.save();
        await this.flush();
      }
      throw e;
    }
    const response = result.text;
    if (client.relay) {
      const errors = opts.check?.(response) ?? [];
      if (errors.length) throw new AnswerRejected(name, errors);
    }
    u.calls += 1;
    if (result.usage) {
      u.input += result.usage.input;
      u.output += result.usage.output;
    } else {
      u.input += Math.ceil((pr.text.length + user.length) / 4);
      u.output += Math.ceil(response.length / 4);
      u.estimated += 1;
    }
    this.write(rec, j({ callId, prompt: pr.file, promptSha256: pr.sha256, model: client.spec, userSha256: sha(user), user, ...(images?.length ? { images: images.map((im) => ({ path: im.path, mediaType: im.mediaType, sha256: im.sha256 })) } : {}), response, usage: result.usage ?? null, at: new Date().toISOString() }));
    this.save(); // the page shows the spend after every call
    // A relayed answer is saved together with what the plan makes of it, so one that breaks later on leaves no trace.
    if (!client.relay) await this.flush();
    return response;
  }

  /** Call, parse JSON, validate; on a validation failure retry once with the errors appended. */
  private async callJson<T>(name: PromptName, modelId: string, user: string, validate: (x: unknown) => string[], images?: CallImage[], slots?: string[]): Promise<T> {
    const check = (text: string): string[] => {
      let x: unknown;
      try {
        x = extractJson(text);
      } catch (e) {
        return [(e as Error).message];
      }
      try {
        return validate(x);
      } catch {
        return ["The JSON doesn't have the shape the instructions ask for. Compare every key and list with the \"Return JSON only\" part."];
      }
    };
    let raw = await this.call(name, modelId, user, "", images, { slots, check });
    let parsed: unknown;
    let errs: string[];
    try {
      parsed = extractJson(raw);
      errs = validate(parsed);
    } catch (e) {
      errs = [(e as Error).message];
    }
    if (!errs.length) return parsed as T;
    raw = await this.call(name, modelId, `${user}\n\n## Your previous answer had these problems; fix them and answer again\n${errs.map((e) => `- ${e}`).join("\n")}`, "-retry", images);
    parsed = extractJson(raw);
    errs = validate(parsed);
    if (errs.length) throw new Error(`${name} answer from ${modelId} is still invalid after a retry:\n${errs.join("\n")}`);
    return parsed as T;
  }

  /* ---------- the loop ---------- */
  async run(): Promise<RunResult> {
    this.catalog = loadCatalog(this.deps.catalogFile).catalog;
    for (let guard = 0; guard < 50; guard++) {
      let stop: RunResult | undefined;
      try {
        if (this.state.phase === "survey") stop = await this.doSurvey();
        else if (this.state.phase === "intent") stop = await this.doIntent();
        else if (this.state.phase === "intent_answer") stop = this.intentStop();
        else if (this.state.phase === "preview") stop = await this.doPreview();
        else if (this.state.phase === "preview_answer") stop = this.previewStop();
        else if (this.state.phase === "finalize") stop = await this.finish(this.state.finalPhase ?? "done");
        else if (this.state.phase === "draft") stop = await this.doDraft();
        else if (this.state.phase === "sort") stop = await this.doSort();
        else if (this.state.phase === "outline") stop = await this.doOutline();
        else if (this.state.phase === "answer") stop = this.exists(`${this.roundDir()}/resolution.json`) || !this.userChoices().length ? await this.apply() : this.answerStop();
        else return this.finishedResult();
      } catch (e) {
        if (e instanceof NeedsManualAnswer) {
          this.save();
          await this.flush();
          return this.manualStop([e]);
        }
        if (e instanceof BudgetReached) {
          this.save();
          await this.flush();
          return { phase: this.state.phase, message: e.message, files: [this.p("run-log.md")] };
        }
        throw e;
      }
      this.save();
      await this.flush();
      if (stop) return stop;
    }
    throw new Error("The loop didn't settle; see run-log.md");
  }

  /** This round's questions for the person; none means onplan settles the round by itself. */
  private userChoices(): Choice[] {
    return JSON.parse(this.read(`${this.roundDir()}/choices.json`)) as Choice[];
  }

  private relDir() {
    return path.relative(process.cwd(), this.dir) || ".";
  }

  private async loadIntakeImages(form: IntakeForm): Promise<CallImage[]> {
    const loader = this.deps.loadImage ?? loadImageFromPath;
    const out: CallImage[] = [];
    for (const p of form.look.images) {
      const im = await loader(p);
      if (im) out.push(im);
    }
    return out;
  }

  /** Run the look prompt once, with the drafter model, after intake: references and images become plan/LOOK.md. */
  private async ensureLook(form: IntakeForm): Promise<void> {
    if (this.exists("plan/LOOK.md")) return;
    if (isYouChoose(form.look.references) && !form.look.images.length) return;
    const images = await this.loadIntakeImages(form);
    const user = [
      `## Intake\n\n${renderIntake(form)}`,
      `## Look references\n${form.look.references || "None given."}`,
      `## Images\n${images.map((i) => `- ${i.path} (${i.mediaType}, sha256 ${i.sha256})`).join("\n") || "None attached."}`,
    ].join("\n\n");
    const d = await this.callJson<{ look_md: string }>("look", this.deps.config.drafter, user, (x) => (typeof (x as any)?.look_md === "string" && (x as any).look_md.trim() ? [] : ['"look_md" must be a non-empty string.']), images);
    this.write("plan/LOOK.md", d.look_md.endsWith("\n") ? d.look_md : `${d.look_md}\n`);
  }

  /** Read the repo and write plan/REPO_MAP.md before intent (DEC-103). Every path and command in the answer is checked. */
  private async doSurvey(): Promise<RunResult | undefined> {
    const tree = this.state.source.tree;
    const read = this.deps.readRepoFile ?? readRepoFileFromDir(this.state.source.path);
    const manifests: Record<string, string> = {};
    // With no file list (the agent sends its own), try the usual root files by name.
    for (const p of tree.length ? tree.filter(isCommandSource) : ROOT_COMMAND_SOURCES) {
      try {
        const t = await read(p);
        if (t !== undefined) manifests[p] = t.slice(0, 20_000);
      } catch {}
    }
    const pick = pickSurveyFiles(tree, manifests, this.state.source.buildTypes);
    const files = await collectSurveyFiles(pick.files, read);
    this.write("input/survey-files.json", j({ files: files.map((f) => f.path), tests: pick.tests }));
    const source = this.read("input/source.txt");
    const commits = /RECENT COMMITS:\n([\s\S]*)$/.exec(source)?.[1]?.trim();
    const user = [
      `## Build types detected\n${this.state.source.buildTypes.join(", ") || "none detected"}`,
      tree.length ? `## The repo's file list (${tree.length} paths)\n${tree.join("\n")}` : "## The repo's file list\nonplan can't read it. Add \"tree\" to your answer: the full output of `git ls-files`.",
      `## Test files (names only)\n${pick.tests.join("\n") || "None found."}`,
      commits ? `## Recent commits\n${commits}` : "",
      `## Files onplan picked to read\n\n${files.map((f) => `===== REPO FILE: ${f.path}${f.cut ? " (cut at 8 KB)" : ""} =====\n${f.text}`).join("\n\n") || "None could be read."}`,
    ].filter(Boolean).join("\n\n");
    const treeFor = (x: unknown) => (tree.length ? tree : Array.isArray((x as RepoMap)?.tree) ? ((x as RepoMap).tree as string[]) : []);
    const map = await this.callJson<RepoMap>("survey", this.deps.config.drafter, user, (x) => validateRepoMap(x, treeFor(x), manifests));
    const verified = tree.length > 0;
    if (!verified && map.tree?.length) this.state.source.tree = map.tree;
    const { tree: _sent, ...kept } = map;
    this.write("plan/REPO_MAP.json", j(kept));
    this.write("plan/REPO_MAP.md", renderRepoMap(kept as RepoMap, { verified }));
    this.state.survey = { verified, features: map.features.length };
    this.state.phase = "intent";
    return undefined;
  }

  private async doIntent(): Promise<RunResult | undefined> {
    const intake = this.intake();
    if (intake) await this.ensureLook(intake.form);
    const existing = this.exists("input/existing-plan.json") ? (JSON.parse(this.read("input/existing-plan.json")) as Record<string, string>) : {};
    const base = Object.keys(existing).length
      ? `## Existing plan files\n\n${Object.entries(existing).map(([k, v]) => `===== FILE: ${k} =====\n${v}`).join("\n\n")}`
      : `## The idea, sentence by sentence\n${numbered(this.sentences()) || this.read("input/source.txt")}`;
    const extra = [
      this.exists("plan/INTAKE.md") ? `## INTAKE.md (stated by the person)\n\n${this.read("plan/INTAKE.md")}` : "",
      intake?.decisions.length && this.exists("plan/DECISIONS.md") ? `## Decisions stated by the person at intake (keep these)\n\n${this.read("plan/DECISIONS.md")}` : "",
      this.exists("plan/LOOK.md") ? `## LOOK.md\n\n${this.read("plan/LOOK.md")}` : "",
    ].filter(Boolean);
    const map = this.repoMap();
    const want = map ? this.want() : "";
    const repoParts = map
      ? [
          `## REPO_MAP.md (what the repo already has; play it back as what's there now)\n\n${this.read("plan/REPO_MAP.md")}`,
          want ? `## What the person wants next, in their words\n\n${want}` : "## What the person wants next\n\nThey left this empty. Leave playback.next empty: onplan asks them what should change first.",
        ]
      : [];
    const kind = map ? undefined : coverageKind(this.state.source.buildTypes);
    const learned = kind ? renderTasteLessons(await this.lessons()) : "";
    const body = [...repoParts, ...(map && !Object.keys(existing).length ? [] : [base]), ...extra, ...(kind ? [renderTasteTopics(kind)] : []), ...(learned ? [learned] : [])].join("\n\n");
    const d = await this.callJson<IntentDraft>("intent", this.deps.config.drafter, body, (x) => validateIntent(x, 3, map ? { repo: true, want } : kind ? { taste: true } : {}));
    d.taste = (d.taste ?? []).map((t, i) => ({ ...t, id: `T${i + 1}` }));
    if (!d.taste.length) delete d.taste;
    d.examples = d.examples.map((e, i) => ({ ...e, id: `E${i + 1}` }));
    if (map) {
      // What's there now comes from the checked map, never from the model's copy of it.
      d.existing = map.features.map((f) => ({ id: f.id, text: f.text, status: f.status }));
      d.askNext = !want;
      d.verified = this.state.survey?.verified !== false;
    }
    this.write("intent/intent-draft.json", j(d));
    this.write("intent/answers.md", renderIntentAnswers(d, this.relDir()));
    this.state.phase = "intent_answer";
    return this.intentStop();
  }

  private intentStop(): RunResult {
    const d = JSON.parse(this.read("intent/intent-draft.json")) as IntentDraft;
    return {
      phase: "intent_answer",
      message: `Before any planning: confirm what you're building. ${this.p("intent", "answers.md")} has a plain summary and ${d.examples.length} examples; write ok or your correction under each, then run: npm run plan -- --apply --dir ${this.relDir()}`,
      files: [this.p("intent", "answers.md")],
    };
  }

  private async applyIntent(): Promise<RunResult> {
    const d = JSON.parse(this.read("intent/intent-draft.json")) as IntentDraft;
    const { answers, errors } = parseIntentAnswers(this.read("intent/answers.md"), d);
    if (errors.length) throw new Error(`The intent file isn't finished:\n${errors.map((e) => `- ${e}`).join("\n")}`);
    const files = writeIntentFiles(d, answers, this.sentences(), (this.deps.today ?? today)());
    this.write("plan/INTENT.md", files.intent);
    const wrong = wrongFeatures(answers);
    const map = this.repoMap();
    if (map && wrong.length) {
      // A line the person says is not right is not built as far as the plan knows.
      for (const f of map.features) if (wrong.some((w) => w.id === f.id)) f.status = "unknown";
      this.write("plan/REPO_MAP.json", j(map));
      this.write("plan/REPO_MAP.md", renderRepoMap(map, { verified: this.state.survey?.verified !== false, notRight: Object.fromEntries(wrong.map((w) => [w.id, w.text])) }));
    }
    this.write("plan/EXAMPLES.md", files.examples);
    this.write("intent/answers.json", j(answers));
    this.state.phase = "draft";
    this.save();
    return this.run();
  }

  /** Render each confirmed example with the plan's pinned output shapes, then wait for the person's ok. */
  private async doPreview(): Promise<RunResult> {
    const files = this.planFiles();
    try {
      const wantsScreens = this.state.source.buildTypes.some((t) => ["web", "mobile", "game"].includes(t));
      const pv = await this.callJson<Preview>("preview", this.deps.config.drafter, this.fullPlanText(files), (x) => {
        const errs: string[] = [];
        if (!Array.isArray((x as Preview)?.previews)) errs.push('"previews" must be a list.');
        else (x as Preview).previews.forEach((p, i) => { if (typeof p?.example !== "string" || typeof p?.output !== "string") errs.push(`previews[${i}] needs "example" and "output", both text.`); });
        const screens = (x as Preview)?.screens;
        errs.push(...validateScreens(screens));
        if (wantsScreens && (!Array.isArray(screens) || !screens.length)) errs.push('"screens" must list each main screen for web, mobile and game builds.');
        return errs;
      });
      this.write("preview/preview.json", j(pv));
      this.write("preview/answers.md", renderPreviewAnswers(pv, this.read("plan/EXAMPLES.md"), this.relDir()));
    } catch (e) {
      if (e instanceof NeedsManualAnswer) {
        this.save();
        return this.manualStop([e]);
      }
      throw e;
    }
    this.state.phase = "preview_answer";
    this.save();
    return this.previewStop();
  }

  private previewStop(): RunResult {
    return {
      phase: "preview_answer",
      message: `The outlines agree. Last look before the plan is done: ${this.p("preview", "answers.md")} shows each confirmed example as the build will produce it. Write ok or what's wrong under each, then run: npm run plan -- --apply --dir ${this.relDir()}`,
      files: [this.p("preview", "answers.md")],
    };
  }

  private async applyPreview(): Promise<RunResult> {
    const pv = this.exists("preview/preview.json") ? (JSON.parse(this.read("preview/preview.json")) as Preview) : undefined;
    const ids = [...exampleIds(this.read("plan/EXAMPLES.md")), ...(pv?.screens ?? []).map((s) => s.id)];
    const { wrong, errors } = parsePreviewAnswers(this.read("preview/answers.md"), ids);
    if (errors.length) throw new Error(`The preview file isn't finished:\n${errors.map((e) => `- ${e}`).join("\n")}`);
    if (!wrong.length) {
      this.state.previewApproved = true;
      this.write("plan/PREVIEW.md", this.read("preview/answers.md"));
      this.save();
      return this.finish("done");
    }
    // Anything the person says is wrong goes back into the loop as an item for the next round.
    this.state.round += 1;
    this.state.lastAnswers = false;
    delete this.state.settled;
    const its = wrong.map((w, i) => ({ id: `I${i + 1}`, source: "preview" as const, models: ["person"], text: w.id.startsWith("SCR") ? `${w.id} screen layout is wrong: ${w.text}` : `${w.id} preview is wrong: ${w.text}` }));
    this.write(`${this.roundDir()}/items.json`, j(its));
    this.state.rounds.push({ round: this.state.round, items: its.length, bySource: countBy(its, (i) => i.source), dismissedHits: 0 });
    this.state.phase = "sort";
    this.save();
    return this.run();
  }

  private async doDraft(): Promise<RunResult | undefined> {
    const existing = this.exists("input/existing-plan.json") ? (JSON.parse(this.read("input/existing-plan.json")) as Record<string, string>) : {};
    const importing = Object.keys(existing).length > 0;
    const questions = questionsFor(this.catalog, this.state.source.buildTypes);
    const requirements = await this.deps.requirements?.();
    const intake = this.intake();
    const intakeOpen = intake ? intakeItems(intake.form, this.state.source.buildTypes) : [];
    // A field left empty at intake is asked on Choices, so nothing is assumed for the same question here.
    const later = new Set(intakeOpen.map((i) => ASKED_AT_INTAKE[i.topic]));
    const facts = { ...factsFrom(this.state.source.buildTypes), ...(intake ? intakeRequirementAnswers(intake.form) : {}) };
    const asked = requirements ? requirementsToAsk(requirements, facts).filter((a) => !later.has(a.q.id)) : [];
    this.state.record.catalogSource = requirements ? "postgres" : "file";
    if (requirements) this.state.record.requirementsVersion = requirements.version;
    const mustAnswer = [...questions.map((q) => q.id), ...asked.filter((a) => a.required).map((a) => a.q.id)];
    const templates = ["SPEC.md.tmpl", "BUILD_STEPS.md.tmpl", "AGENTS.md.tmpl", "DECISIONS.md.tmpl"]
      .map((t) => `### ${t}\n\n${loadTemplateFile(t)}`)
      .join("\n\n");
    const map = this.repoMap();
    const intentParts = [
      this.exists("plan/INTENT.md") ? `## INTENT.md (confirmed by the person)\n\n${this.read("plan/INTENT.md")}` : "",
      this.exists("plan/EXAMPLES.md") ? `## EXAMPLES.md (confirmed by the person)\n\n${this.read("plan/EXAMPLES.md")}` : "",
      this.exists("plan/INTAKE.md") ? `## INTAKE.md (stated by the person)\n\n${this.read("plan/INTAKE.md")}` : "",
      intake?.decisions.length && this.exists("plan/DECISIONS.md") ? `## DECISIONS.md (intake decisions the draft must keep)\n\n${this.read("plan/DECISIONS.md")}` : "",
      this.exists("plan/LOOK.md") ? `## LOOK.md (the look and feel; UI catalog answers must cite it)\n\n${this.read("plan/LOOK.md")}` : "",
      this.sentences().length ? `## The idea's sentences, numbered for citing\n${numbered(this.sentences())}` : "",
    ].filter(Boolean);
    const user = [
      ...intentParts,
      `## Build types detected\n${this.state.source.buildTypes.join(", ") || "none detected"}`,
      `## Catalog questions (answer every one)\n${questions.map((q) => `- ${q.id}: ${q.question}`).join("\n")}`,
      ...(asked.length ? [renderRequirements(asked)] : []),
      ...(this.lintOptions().coverage ? [renderCoverage(this.lintOptions().coverage!)] : []),
      ...(this.lintOptions().coverage && renderCoverLessons(await this.lessons()) ? [renderCoverLessons(await this.lessons())] : []),
      `## Templates\n\n${templates}`,
      ...(map ? [`## REPO_MAP.md (what the repo already has; plan only new work)\n\n${this.read("plan/REPO_MAP.md")}`, repoPlanRules(map)] : []),
      importing
        ? `## Repo files\n${this.state.source.tree.slice(0, 600).join("\n")}\n\n## Existing plan files\n\n${Object.entries(existing).map(([k, v]) => `===== FILE: ${k} =====\n${v}`).join("\n\n")}`
        : map
          ? `## Repo files\n${this.state.source.tree.slice(0, 600).join("\n")}`
          : `## ${this.state.source.kind === "repo" ? "The repo" : "The idea"}\n\n${this.read("input/source.txt")}`,
    ].join("\n\n");
    type Draft = { spec_md: string; build_steps_md: string; agents_md: string; decisions_md: string; catalog: { id: string; status: string; answer?: string; where?: string }[]; interpretations?: { where: string; note: string }[] };
    const name: PromptName = importing ? "import" : "draft";
    const validate = (x: unknown) => {
      const d = x as Draft;
      const errs: string[] = [];
      for (const k of ["spec_md", "build_steps_md", "agents_md", "decisions_md"] as const) if (typeof d?.[k] !== "string" || !d[k].trim()) errs.push(`${k} is missing.`);
      if (!Array.isArray(d?.catalog)) errs.push('"catalog" must list every catalog question with its status.');
      else {
        const got = new Set(d.catalog.map((c) => c.id));
        const missing = mustAnswer.filter((id) => !got.has(id));
        if (missing.length) errs.push(`These catalog questions have no entry: ${missing.join(", ")}.`);
      }
      if (!errs.length) {
        const slots = lintPlanFiles(toFiles(d), this.lintOptions()).filter((f) => f.rule === "slot");
        errs.push(...slots.map((f) => `${f.where}: ${f.text}`));
      }
      if (intake?.decisions.length && typeof d?.decisions_md === "string") {
        const norm = d.decisions_md.replace(/\s+/g, " ");
        for (const dec of intake.decisions) {
          if (!d.decisions_md.includes(`**${dec.id}**`) || !norm.includes(dec.text.replace(/\s+/g, " "))) errs.push(`DECISIONS.md must keep the intake decision ${dec.id}: ${dec.text}`);
        }
      }
      return errs;
    };
    const d = await this.callJson<Draft>(name, this.deps.config.drafter, user, validate, undefined, mustAnswer);
    if (intake) {
      const answers = { ...intakeQuestionAnswers(intake.form), ...intakeRequirementAnswers(intake.form) };
      const uiTypes = this.state.source.buildTypes.some((t) => ["web", "mobile", "game"].includes(t));
      const UI_IDS = new Set(["pages", "design_source", "accessibility", "browsers", "styling", "device_features", "controls"]);
      for (const c of d.catalog) {
        if (answers[c.id] !== undefined) {
          c.status = "answered";
          c.answer = answers[c.id];
          c.where = "intake";
        }
        if (uiTypes && UI_IDS.has(c.id) && c.status === "answered" && !/LOOK\.md|intent T\d+/i.test(c.where ?? "")) {
          c.status = "open";
          c.where = "did not cite LOOK.md";
        }
      }
    }
    for (const c of d.catalog) {
      const a = asked.find((x) => x.q.id === c.id);
      if (!a || c.status !== "answered" || c.where === "intake") continue;
      if (isPlaceholder(c.answer)) {
        // The shape of an answer, not an answer: take the catalog's pick, or ask when only the person knows.
        const pick = a.pick && rawAnswer(a.q, a.pick);
        if (pick) c.answer = pick;
        else {
          c.status = "open";
          delete c.answer;
          c.where = ONLY_YOU;
        }
      }
      if (c.answer) c.answer = shownAnswer(a.q, c.answer, a.pick);
    }
    this.savePlan(toFiles(d));
    const about = (id: string) => {
      const a = asked.find((x) => x.q.id === id);
      return a ? { question: a.q.question, ...(a.pick ? { reason: a.pick.reason } : {}) } : {};
    };
    this.write(`${this.roundDir()}/draft-catalog.json`, j(d.catalog.map((c) => ({ ...c, ...about(c.id) }))));
    const items: Omit<Item, "id">[] = d.catalog
      .filter((c) => c.status !== "answered" && c.status !== "answered_by_repo")
      .map((c) => {
        const a = asked.find((x) => x.q.id === c.id);
        const decision = a?.pick && (answerText(a.q, a.pick) ?? (c.answer?.trim() ? `${a.q.name}: ${c.answer.trim()}` : undefined));
        const text = `${a?.q.question ?? questions.find((q) => q.id === c.id)?.question ?? c.id}${c.where ? ` (${c.where})` : ""}`;
        return { source: "catalog" as const, models: [this.deps.config.drafter], text, ...(c.where === ONLY_YOU ? { personal: true } : {}), ...(decision ? { recommended: { decision, reason: a!.pick!.reason, ...(rawAnswer(a!.q, a!.pick!) ? { value: rawAnswer(a!.q, a!.pick!) } : {}) } } : {}) };
      });
    for (const it of d.interpretations ?? []) items.push({ source: "catalog", models: [this.deps.config.drafter], text: `Import interpreted ${it.where}: ${it.note}` });
    if (intake) {
      for (const it of intakeOpen) items.push({ source: "intake", models: [], topic: it.topic, text: `Intake: ${it.text}` });
    }
    const lint = this.lintAll(this.planFiles());
    for (const f of lint) items.push({ source: "lint", models: [], step: f.step, text: `${f.where}: ${f.text}` });
    const its = dedupe(items).filter((i) => !this.state.dismissed.includes(normalise(i.text))).map((it, i) => ({ id: `I${i + 1}`, ...it }));
    this.write(`${this.roundDir()}/items.json`, j(its));
    this.write(`${this.roundDir()}/lint.json`, j(lint));
    this.state.rounds.push({ round: 0, items: its.length, bySource: countBy(its, (i) => i.source), dismissedHits: 0 });
    if (its.length) this.state.phase = "sort";
    else {
      this.state.phase = "outline";
      this.state.round = 1;
    }
    return undefined;
  }

  /** Intake items are always person choices; stated intake answers settle matching choices as answered_by_plan. */
  private enforceChoiceRules(choices: Choice[], items: Item[]): Choice[] {
    const intake = this.intake();
    const byId = new Map(items.map((i) => [i.id, i]));
    const byTopic = new Map<string, IntakeDecision>();
    for (const d of intake?.decisions ?? []) if (!byTopic.has(d.topic)) byTopic.set(d.topic, d);
    return choices.map((c) => {
      const covered = (c.item_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Item[];
      const openItem = covered.find((i) => i.source === "intake" || i.source === "change");
      if (openItem) {
        const topic = (openItem.topic ?? c.topic ?? "other") as Choice["topic"];
        if (c.kind !== "person") {
          const options = c.options && c.options.length >= 2 ? c.options : [
            { label: "Use the recommendation", decision: c.proposed_decision || `Decide: ${c.question}`, changes: "Settles it now." },
            { label: "Decide later", decision: "Leave this open until the step that needs it.", changes: "Defers the choice." },
          ];
          return { ...c, kind: "person" as const, options, recommended: typeof c.recommended === "number" ? c.recommended : 0, reason: c.reason || (openItem.source === "intake" ? "Intake left this open." : "The person asked for this change."), topic };
        }
        return { ...c, topic };
      }
      const topic = c.topic ?? "other";
      const dec = topic !== "other" ? byTopic.get(topic) : undefined;
      if (dec && c.kind !== "answered_by_plan") {
        return { ...c, kind: "answered_by_plan" as const, proposed_decision: `See ${dec.id}: ${dec.text}`, reason: `Stated by the person at intake (${dec.id}).`, topic };
      }
      return withRecommended(c, covered);
    });
  }

  private async doSort(): Promise<RunResult | undefined> {
    const items = JSON.parse(this.read(`${this.roundDir()}/items.json`)) as Item[];
    const user = `${this.fullPlanText(this.planFiles())}${await this.repoContext(this.planFiles())}\n\n## Items\n${items.map((i) => `- ${i.id} [${i.source}${i.models.length ? `; ${i.models.join(", ")}` : ""}${i.step ? `; step ${i.step}` : ""}]: ${i.text}${i.recommended ? ` Recommended: ${i.recommended.decision}. ${i.recommended.reason}` : ""}`).join("\n")}`;
    const left = Math.max(0, MAX_USER_QUESTIONS - (this.state.asked ?? 0));
    const limit = `\n\n## Question limit\nThe person has answered ${this.state.asked ?? 0} question(s) so far. Give at most ${left} more with audience "user".`;
    const raw = await this.callJson<unknown>("sort", this.deps.config.sorter, user + limit, (x) => validateChoices(x, items).errors.filter((e) => !e.startsWith("Every item")));
    const all = this.enforceChoiceRules(coverLeftovers(validateChoices(raw, items).choices, items), items);
    const { choices, builder } = this.splitChoices(all, items, left);
    this.write(`${this.roundDir()}/choices.json`, j(choices));
    this.write(`${this.roundDir()}/builder.json`, j(builder));
    const rel = path.relative(process.cwd(), this.dir) || ".";
    this.write(`${this.roundDir()}/answers.md`, renderAnswers(this.state.round, rel, choices, items));
    const rec = this.state.rounds.find((r) => r.round === this.state.round)!;
    rec.choices = choices.length;
    rec.byKind = countBy(choices, (c) => c.kind);
    this.state.phase = "answer";
    if (!choices.length) return undefined; // run() applies onplan's own picks and goes on
    this.state.questionSets = (this.state.questionSets ?? this.state.round) + 1;
    this.state.asked = (this.state.asked ?? 0) + choices.filter(isOpen).length;
    return this.answerStop();
  }

  /** The person's questions, and the ones onplan settles: building details, and small questions past the limit. */
  private splitChoices(all: Choice[], items: Item[], left: number): { choices: Choice[]; builder: Choice[] } {
    const covered = (c: Choice) => items.filter((i) => c.item_ids.includes(i.id));
    // A replan starts from things that question the locked plan (a pull request, a changed decision): those go to the person.
    const replan = this.state.source.kind === "locked" && this.state.round === 0;
    const labelled = all.map((c) => ({ ...c, audience: replan ? ("user" as const) : choiceAudience(c, covered(c)) }));
    let choices = labelled.filter((c) => c.audience === "user");
    // Cost, looks, users, hosting, data, privacy and anything without a safe default is always asked, even past the limit.
    const always = [...SENSITIVE_TOPICS, "data", "security"];
    const small = choices.filter((c) => (c.kind === "default" || c.kind === "find_out") && !always.includes(c.topic ?? "other") && !covered(c).some(isPersonsOwn));
    const over = Math.max(0, choices.filter(isOpen).length - left);
    const dropped = new Set(small.slice(Math.max(0, small.length - over)));
    choices = over ? choices.filter((c) => !dropped.has(c)) : choices;
    if (!choices.some(isOpen)) choices = [];
    return { choices, builder: labelled.filter((c) => !choices.includes(c)) };
  }

  private answerStop(): RunResult {
    const file = this.p(this.roundDir(), "answers.md");
    const choices = JSON.parse(this.read(`${this.roundDir()}/choices.json`)) as Choice[];
    const person = choices.filter((c) => c.kind === "person").length;
    return {
      phase: "answer",
      message: `Set ${this.state.questionSets ?? this.state.round + 1}: ${choices.length} choices (${person} need your decision; the rest have a proposed answer filled in).${this.state.lastAnswers ? " This is the last round (maxRounds reached): after you apply these, the plan is finished without another outline check." : ""} Fill in ${file}, then run: npm run plan -- --apply --dir ${path.relative(process.cwd(), this.dir) || "."}`,
      files: [file],
    };
  }

  /** Read the person's answers, write the decisions, have the plan revised, then outline again. */
  async apply(): Promise<RunResult> {
    this.catalog = loadCatalog(this.deps.catalogFile).catalog;
    if (this.state.phase === "intent_answer") return this.applyIntent();
    if (this.state.phase === "preview_answer") return this.applyPreview();
    if (this.state.phase !== "answer") throw new Error(`Nothing to apply: this run is at "${this.state.phase}".`);
    const choices = JSON.parse(this.read(`${this.roundDir()}/choices.json`)) as Choice[];
    const items = JSON.parse(this.read(`${this.roundDir()}/items.json`)) as Item[];
    // Applying twice (after a pasted revise answer) must not write the decisions twice.
    let res: ReturnType<typeof resolve>;
    let files = this.planFiles();
    const resFile = `${this.roundDir()}/resolution.json`;
    if (this.exists(resFile)) {
      res = JSON.parse(this.read(resFile));
      files = { ...files, ...(this.exists(`${this.roundDir()}/plan-before.json`) ? JSON.parse(this.read(`${this.roundDir()}/plan-before.json`)) : {}) };
    } else {
      const { answers, errors } = parseAnswers(this.read(`${this.roundDir()}/answers.md`), choices);
      if (errors.length) throw new Error(`The answers file isn't finished:\n${errors.map((e) => `- ${e}`).join("\n")}`);
      res = resolve(choices, answers, files["DECISIONS.md"]);
      for (const id of res.dismissedItemIds) {
        const it = items.find((i) => i.id === id);
        if (it) this.state.dismissed.push(normalise(it.text));
      }
      let decisionsMdBase = files["DECISIONS.md"];
      if (this.deps.change) {
        const change = this.deps.change;
        const used = decisionIds(decisionsMdBase).map((d) => Number(d.slice(4)));
        const newId = `DEC-${String((used.length ? Math.max(...used) : 0) + 1).padStart(2, "0")}`;
        const steps = parseSteps(files["BUILD_STEPS.md"]).filter((s) => new RegExp(`\\b${change.from}\\b`).test(s.fields.Decisions ?? "")).map((s) => s.n);
        res.decisions = [{ id: newId, text: `${change.to} (replaces ${change.from})`, why: `${change.why} (the person changed ${change.from} after lock)`, steps, choiceId: "change" }];
        decisionsMdBase = decisionsMdBase
          .split("\n")
          .map((line) => (line.includes(`**${change.from}**`) && !line.includes("replaced by") ? `${line.trimEnd()} (replaced by ${newId})` : line))
          .join("\n");
      }
      // What onplan settles itself goes in the same way, numbered after the person's own.
      const builder = this.exists(`${this.roundDir()}/builder.json`) ? (JSON.parse(this.read(`${this.roundDir()}/builder.json`)) as Choice[]) : [];
      const own = resolveBuilder(builder, items, `${decisionsMdBase}\n${res.decisions.map((d) => `**${d.id}**`).join("\n")}`);
      for (const id of own.dismissedItemIds) {
        const it = items.find((i) => i.id === id);
        if (it) this.state.dismissed.push(normalise(it.text));
      }
      const cost = res.decisions.find((d) => {
        const c = choices.find((x) => x.id === d.choiceId);
        return c && (items.some((i) => c.item_ids.includes(i.id) && i.source === "intake" && i.topic === "cost") || (c.topic === "cost" && /budget|spend|month/i.test(c.question)));
      });
      if (cost) {
        res.clarifications.push({ text: `${cost.id} sets the budget. Replace every cost figure in the plan that doesn't fit it, and any service that costs more.`, steps: [], choiceId: cost.choiceId });
        const drafted = "rounds/00/draft-catalog.json";
        if (this.exists(drafted)) this.write(drafted, j(fitBudget(JSON.parse(this.read(drafted)) as DraftAnswer[], cost.text)));
      }
      res = { decisions: [...res.decisions, ...own.decisions], clarifications: [...res.clarifications, ...own.clarifications], dismissedItemIds: [...res.dismissedItemIds, ...own.dismissedItemIds] };
      this.write(`${this.roundDir()}/plan-before.json`, j(files));
      this.savePlan({ "DECISIONS.md": appendDecisions(decisionsMdBase, this.state.round, (this.deps.today ?? today)(), res) });
      this.write(resFile, j(res));
      this.save();
    }
    const decisionsMd = this.read("plan/DECISIONS.md");
    const before = parseSteps(files["BUILD_STEPS.md"]);
    if (res.decisions.length || res.clarifications.length) {
      const user = `${this.fullPlanText({ ...files, "DECISIONS.md": decisionsMd })}${await this.repoContext(files)}\n\n## New decisions\n${res.decisions.map((d) => `- ${d.id} (steps ${d.steps.join(", ") || "any"}): ${d.text}`).join("\n") || "None."}\n\n## Clarifications\n${res.clarifications.map((c) => `- (steps ${c.steps.join(", ") || "any"}): ${c.text}`).join("\n") || "None."}`;
      try {
        const rev = await this.callJson<ReviseAnswer>("revise", this.deps.config.reviser, user, (x) => applyReviseAnswer(files, x).errors);
        const applied = applyReviseAnswer(files, rev);
        if (applied.errors.length) throw new Error(`revise answer is invalid:\n${applied.errors.join("\n")}`);
        // Revise never writes DECISIONS.md; keep the decisions code just appended.
        this.savePlan({ "SPEC.md": applied.files["SPEC.md"], "BUILD_STEPS.md": applied.files["BUILD_STEPS.md"], "AGENTS.md": applied.files["AGENTS.md"] });
        this.write(`${this.roundDir()}/revise-changes.json`, j(rev.changes ?? []));
        this.write(`${this.roundDir()}/revise-patches.json`, j({ kind: applied.kind, applied: applied.applied, patches: rev.patches ?? [] }));
      } catch (e) {
        if (e instanceof NeedsManualAnswer) {
          this.save();
          await this.flush();
          return this.manualStop([e]);
        }
        throw e;
      }
    }
    // A plan adopted from a repo re-outlines only the steps that changed.
    if (this.state.source.kind === "locked") {
      const after = parseSteps(this.read("plan/BUILD_STEPS.md"));
      const changed = after.filter((s) => JSON.stringify(s) !== JSON.stringify(before.find((b) => b.n === s.n))).map((s) => s.n);
      const touched = [...new Set([...changed, ...res.decisions.flatMap((d) => d.steps)])].sort((a, b) => a - b);
      this.state.onlySteps = touched;
    }
    // A game or app plan whose current version still fails the plan check goes round again while rounds are left (DEC-110).
    const check = this.coverage() ? await this.checkPlan(this.planFiles(), `${this.roundDir()}/plancheck-after.json`) : undefined;
    const checkOpen = !!check && !check.passed && this.state.round < this.deps.config.maxRounds + 2;
    if (!choices.length && this.state.round > 0 && !checkOpen) {
      this.state.settled = { round: this.state.round, reason: "No questions were left for you. onplan settled the last building details itself and wrote them into the plan." };
      this.save();
      await this.flush();
      return this.finish("done");
    }
    if (this.state.lastAnswers && !checkOpen) {
      this.save();
      await this.flush();
      return this.finish("stopped");
    }
    if (checkOpen) this.state.lastAnswers = false;
    this.state.round += 1;
    this.state.phase = "outline";
    this.save();
    return this.run();
  }

  /** This person's lessons for this run's checklist, read once and kept with the run so a resumed run reads the same. */
  private async lessons(): Promise<Lesson[]> {
    const kind = this.coverage();
    if (!kind) return [];
    if (this.exists("input/lessons.json")) return JSON.parse(this.read("input/lessons.json")) as Lesson[];
    let all: Lesson[] = [];
    try { all = (await this.deps.lessons?.()) ?? []; } catch (e) { (this.state.notes ??= []).push(`Earlier lessons couldn't be read (${(e as Error).message.split("\n")[0]}); the run went on without them.`); }
    const picked = pickLessons(all, kind);
    this.write("input/lessons.json", j(picked));
    return picked;
  }

  /** The checklist a new game or app plan is held to; none for a CLI, a library or a repo plan. */
  coverage(): CoverageKind | undefined {
    return this.lintOptions().coverage;
  }

  /** Run the plan checker on the plan as it stands now, once per version of the plan (DEC-110). */
  private async checkPlan(files: PlanFiles, rel: string): Promise<PlanCheck | undefined> {
    const kind = this.coverage();
    if (!kind) return undefined;
    const hash = planHash(files);
    if (this.state.planCheck?.hash === hash) return this.state.planCheck;
    if (this.exists(rel)) {
      const saved = JSON.parse(this.read(rel)) as PlanCheck;
      if (saved.hash === hash) return (this.state.planCheck = saved);
    }
    const learned = renderCoverLessons(await this.lessons());
    const user = `${this.fullPlanText(files)}\n\n${planCheckBrief(kind, this.deps.packsDir)}${learned ? `\n\n${learned}` : ""}`;
    const a = await this.callJson<PlanCheckAnswer>("plancheck", this.deps.config.planChecker ?? this.deps.config.drafter, user, (x) => validatePlanCheck(x, kind));
    const c = judgePlanCheck(a, kind, files, this.state.round);
    this.write(rel, j(c));
    this.state.planCheck = c;
    this.state.firstPlanCheck ??= c;
    return c;
  }

  private async doOutline(): Promise<RunResult | undefined> {
    const files = this.planFiles();
    const only = this.state.onlySteps;
    const scope = only.length ? `\n\n## Outline only these steps\nSteps ${only.join(", ")}. Read the rest of the plan for context but leave other steps out of "steps".` : "";
    const user = `${this.fullPlanText(files)}${await this.repoContext(files)}${scope}`;
    const outlines: Record<string, Outline> = {};
    const waits: NeedsManualAnswer[] = [];
    for (const id of this.deps.config.outliners) {
      const rel = `${this.roundDir()}/outline-${id}.json`;
      if (this.exists(rel)) {
        outlines[id] = JSON.parse(this.read(rel));
        continue;
      }
      try {
        const o = await this.callJson<Outline>("outline", id, user, validateOutline);
        if (only.length) o.steps = o.steps.filter((s) => only.includes(s.step));
        outlines[id] = o;
        this.write(rel, j(o));
      } catch (e) {
        if (e instanceof NeedsManualAnswer) waits.push(e);
        else if (e instanceof BudgetReached || e instanceof AnswerRejected || (e as { stopsPlan?: boolean }).stopsPlan) throw e;
        else await this.outlinerFailed(id, e); // a second opinion; the plan goes on without it
      }
    }
    if (waits.length) return this.manualStop(waits);
    const nobody = !Object.keys(outlines).length;

    const tree = this.state.source.tree;
    const lint = this.lintAll(files).filter((f) => !only.length || f.step === undefined || only.includes(f.step));
    // The plan checker's gaps join the round like any blocking check: onplan fills them or asks the person.
    const check = await this.checkPlan(files, `${this.roundDir()}/plancheck.json`);
    if (check) lint.push(...planCheckFindings(check));
    const planSteps = parseSteps(files["BUILD_STEPS.md"]);
    const { items, dismissedHits } = collectItems({ outlines, planSteps, repoTree: tree, lint, dismissed: this.state.dismissed });
    this.write(`${this.roundDir()}/items.json`, j(items));
    this.write(`${this.roundDir()}/lint.json`, j(lint));
    this.state.rounds.push({ round: this.state.round, items: items.length, bySource: countBy(items, (i) => i.source), dismissedHits });
    // Exit rule: stop when an outline round finds no guesses a user or a test would notice,
    // or when the round limit is hit. Either way the items still open are listed for the user.
    // Guesses only a builder would notice are settled by onplan and don't start another round.
    const guesses = items.filter((i) => i.source === "guess");
    if (nobody) {
      this.state.settled = { round: this.state.round, reason: "The last check of the plan couldn't run, so nothing has looked for gaps in this version." };
      return this.finish("done", { items });
    }
    // A plan that says where it runs but has no step that launches it goes back for one more round, guesses or not.
    // So does a web, mobile or game plan whose steps don't say what the checker must see in the running app (DEC-110).
    // And a new game or app plan that leaves out part of its checklist (DEC-110).
    const noLaunch = lint.some((f) => f.rule === "launch" || f.rule === "app" || f.rule === "cover" || f.rule === "plancheck");
    if (!guesses.length && !noLaunch) return this.finish("done", { reason: "The outline round found no guesses a user or a test would notice.", items });
    // A game or app plan gets 2 more rounds to fill what the plan checker found (DEC-110).
    if (this.state.round >= this.deps.config.maxRounds + (check ? 2 : 0)) this.state.lastAnswers = true;
    this.state.phase = "sort";
    return undefined;
  }

  private async outlinerFailed(id: string, e: unknown): Promise<void> {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    console.error(`[plan] outliner ${id} failed in round ${this.state.round}, going on without it: ${message}`);
    (this.state.notes ??= []).push(`Round ${this.state.round}: outliner ${id} failed (${message.split("\n")[0]}); the round went on without it.`);
    await this.deps.onEvent?.("plan_model_failed", { model: id, round: this.state.round, message });
  }

  private async finish(phase: "done" | "stopped", opts?: { reason?: string; items?: Item[] }): Promise<RunResult> {
    const files = this.planFiles();
    if (phase === "done" && this.state.phase !== "finalize" && this.exists("plan/EXAMPLES.md") && !this.state.previewApproved) {
      // Use its own phase so a manual preview answer resumes here instead of re-running the outline round.
      this.state.phase = "preview";
      this.save();
      return this.doPreview();
    }
    if (this.coverage()) {
      // Check the final version itself: answers applied after the last outline round may have changed it.
      this.state.finalPhase = phase;
      this.state.phase = "finalize";
      const c = await this.checkPlan(files, "final/plancheck.json");
      if (c) this.write("final/PLAN_CHECK.md", renderPlanCheck(c));
    }
    const roundItems = (): Item[] => {
      const f = `${this.roundDir(this.state.round)}/items.json`;
      return this.exists(f) ? (JSON.parse(this.read(f)) as Item[]) : [];
    };
    const failedCheck = this.state.planCheck && this.state.planCheck.hash === planHash(files) && !this.state.planCheck.passed ? this.state.planCheck : undefined;
    if (failedCheck) {
      phase = "stopped";
      opts = { ...opts, reason: `The plan check still found ${planCheckFindings(failedCheck).length} gap(s) in the final version, so it can't lock until they're filled.` };
    }
    const settled = this.state.settled?.round === this.state.round ? this.state.settled : undefined;
    const stopReason = opts?.reason ?? settled?.reason ?? (phase === "done" ? "The outline round found no guesses a user or a test would notice." : `Reached maxRounds (${this.deps.config.maxRounds}).`);
    const decided = !!settled && this.exists(`${this.roundDir(this.state.round)}/resolution.json`);
    const open: NonNullable<State["exit"]>["leftovers"] = (opts?.items ?? (decided ? [] : roundItems())).map((i) => ({ source: i.source, step: i.step, text: i.text, audience: itemAudience(i) }));
    // What the final plan check still found is left for the person too, and the plan won't lock until it passes.
    const check = this.state.planCheck?.hash === planHash(files) ? this.state.planCheck : undefined;
    if (check && !check.passed) for (const f of planCheckFindings(check)) if (!open.some((o) => o.text.endsWith(f.text))) open.push({ source: "lint", text: `${f.where}: ${f.text}`, audience: "user" });
    this.state.exit = { reason: stopReason, leftovers: open };
    this.write("final/LEFTOVERS.md", renderLeftovers(stopReason, open));
    for (const n of PLAN_FILE_NAMES) this.write(`final/${n}`, files[n]);
    for (const n of ["INTENT.md", "EXAMPLES.md", "PREVIEW.md", "INTAKE.md", "LOOK.md", "REPO_MAP.md"]) if (this.exists(`plan/${n}`)) this.write(`final/${n}`, this.read(`plan/${n}`));
    const steps = parseSteps(files["BUILD_STEPS.md"]);
    this.write("final/CLAUDE.md", "@AGENTS.md\n");
    this.write(
      "final/PROGRESS.md",
      `# Progress\n\n| Step | Title | Status | Commit | Check run |\n|---|---|---|---|---|\n${steps.map((s) => `| ${s.n} | ${s.title} | not started | | |`).join("\n")}\n\n## Blocked\n\nNone.\n${alreadyBuilt(this.repoMap())}`,
    );
    this.write("final/onplan-record.json", j({ ...this.state.record, buildTypes: this.state.source.buildTypes, finishedAt: new Date().toISOString(), rounds: this.state.rounds, result: phase, ...(check ? { planCheck: { kind: check.kind, passed: check.passed, round: check.round, hash: check.hash, gaps: planCheckFindings(check).map((f) => `${f.where}: ${f.text}`) } } : {}) }));
    // Learn from this run, automatically, for this person's next plan (DEC-111).
    const kind = this.coverage();
    if (kind && !this.state.lessonsSaved) {
      const d = this.exists("intent/intent-draft.json") ? (JSON.parse(this.read("intent/intent-draft.json")) as IntentDraft) : undefined;
      const answers = this.exists("intent/answers.json") ? (JSON.parse(this.read("intent/answers.json")) as IntentAnswer[]) : [];
      const learned = lessonsFromRun({ pack: kind, draft: d, answers, firstCheck: this.state.firstPlanCheck, today: (this.deps.today ?? today)() });
      this.write("final/LESSONS.json", j(learned));
      try {
        if (learned.length) await this.deps.onLessons?.(learned);
      } catch (e) {
        (this.state.notes ??= []).push(`This run's lessons couldn't be saved (${(e as Error).message.split("\n")[0]}).`);
      }
      this.state.lessonsSaved = true;
    }
    // Hold the end state until generalize finishes, so a manual generalize answer resumes it.
    this.state.finalPhase = phase;
    this.state.phase = "finalize";
    this.save();
    // Learning loop: generalise what the outliners still had to guess into catalog questions for a reviewed PR.
    const leftovers = this.state.rounds
      .filter((r) => r.round > 0)
      .flatMap((r) => (this.exists(`${this.roundDir(r.round)}/items.json`) ? (JSON.parse(this.read(`${this.roundDir(r.round)}/items.json`)) as Item[]) : []))
      .filter((i) => i.source === "guess" || i.source === "missing");
    if (leftovers.length && this.deps.config.generalize !== false) {
      try {
        const all = [...this.catalog.common.map((q) => `- common/${q.id}: ${q.question}`), ...Object.entries(this.catalog.types).flatMap(([t, qs]) => qs.map((q) => `- ${t}/${q.id}: ${q.question}`))];
        const user = `## Build types\n${this.state.source.buildTypes.join(", ") || "none"}\n\n## Catalog\n${all.join("\n")}\n\n## Raised items\n${leftovers.map((i) => `- ${i.text}`).join("\n")}`;
        const g = await this.callJson<{ additions: Omit<CatalogAddition, "source">[] }>("generalize", this.deps.config.generalizer, user, (x) =>
          Array.isArray((x as { additions?: unknown })?.additions) ? [] : ['"additions" must be an array.'],
        );
        const src = `${path.basename(this.state.source.path)} plan run, ${(this.deps.today ?? today)()}`;
        this.write("catalog-additions.json", j(g.additions.map((a) => ({ ...a, source: src }))));
      } catch (e) {
        if (e instanceof NeedsManualAnswer) {
          this.save();
          await this.flush();
          return this.manualStop([e]);
        }
        throw e;
      }
    }
    this.state.phase = phase;
    this.save();
    return this.finishedResult();
  }

  private finishedResult(): RunResult {
    const last = this.state.rounds[this.state.rounds.length - 1];
    const files = [this.p("final"), this.p("run-log.md")];
    if (this.exists("final/LEFTOVERS.md")) files.push(this.p("final", "LEFTOVERS.md"));
    if (this.exists("catalog-additions.json")) files.push(this.p("catalog-additions.json"));
    const rel = path.relative(process.cwd(), this.dir) || ".";
    const left = this.state.exit?.leftovers.length ?? 0;
    const leftNote = left ? ` ${left} item(s) are left for you to settle: see final/LEFTOVERS.md.` : " Nothing was left open.";
    if (this.state.phase === "done") {
      return { phase: "done", message: `${this.state.settled ? this.state.settled.reason : `The outlines agree: the last outline round found no guesses a user or a test would notice after ${this.state.round} outline round(s).`}${leftNote} The plan is in ${this.p("final")}.${this.exists("catalog-additions.json") ? ` Proposed catalog questions are in catalog-additions.json; review them and run: npm run plan -- --merge-catalog --dir ${rel}` : ""}`, files };
    }
    return { phase: "stopped", message: `Reached maxRounds (${this.deps.config.maxRounds}). You decided the last ${last?.items ?? 0} item(s) yourself and the plan was revised, but no outline round has checked that revision.${leftNote} The plan is in ${this.p("final")}; see run-log.md. To check it again, raise maxRounds in config.json and run: npm run plan -- --dir ${rel}`, files };
  }

  private manualStop(waits: NeedsManualAnswer[]): RunResult {
    return {
      phase: this.state.phase,
      message: `Waiting for ${waits.length} pasted answer(s). For each prompt file: paste it into the model it names, save the whole answer as the .answer.md file beside it, then run the same command again.`,
      files: waits.map((w) => w.promptFile),
    };
  }

  /** Use the newest prompt versions from the next model call on; the run log records when. */
  upgradePrompts(): string[] {
    const changed: string[] = [];
    for (const name of PROMPT_NAMES) {
      const pinned = this.state.record.prompts[name];
      if (!pinned) continue;
      const latest = loadPrompt(name, undefined, this.deps.promptsDir);
      if (latest.file !== pinned.file) {
        changed.push(`${pinned.file} -> ${latest.file}`);
        delete this.state.record.prompts[name];
      }
    }
    if (changed.length) (this.state.notes ??= []).push(`Round ${this.state.round}: prompts upgraded (${changed.join(", ")}).`);
    this.save();
    return changed;
  }

  /** Resume after the person raised maxRounds or added answers. */
  async resume(): Promise<RunResult> {
    if (this.state.phase === "stopped" && this.state.round < this.deps.config.maxRounds) {
      this.state.lastAnswers = false;
      this.state.round += 1;
      this.state.phase = "outline";
      this.save();
    }
    return this.run();
  }
}

export class BudgetReached extends Error {}

export function costOf(s: State, cfg: PlanConfig): number {
  let usd = 0;
  for (const [id, u] of Object.entries(s.usage ?? {})) {
    const price = cfg.models.find((m) => m.id === id)?.pricePerMTok;
    if (price) usd += (u.input * price.input + u.output * price.output) / 1e6;
  }
  return usd;
}

export function buildClients(cfg: PlanConfig, manualDir: string, env: NodeJS.ProcessEnv): Record<string, ModelClient> {
  const out: Record<string, ModelClient> = {};
  for (const m of cfg.models) {
    if (m.api === "manual") out[m.id] = manualClient(m, manualDir);
    else if (m.api === "anthropic") {
      const key = m.keyEnv ? env[m.keyEnv] : undefined;
      if (key) out[m.id] = anthropicClient(m, key);
      else if (cfg.whenKeyMissing === "manual") out[m.id] = manualClient(m, manualDir);
      else throw new Error(`Model "${m.id}" needs ${m.keyEnv} set, or set "whenKeyMissing": "manual" in the config`);
    } else throw new Error(`Model "${m.id}" has api "${m.api}"; fake clients are passed in by tests`);
  }
  return out;
}

/** The baseline Step 1 a repo plan must start with (DEC-104), with the repo's own test command when it has one. */
export function repoPlanRules(map: RepoMap): string {
  const test = map.commands.test?.command;
  return [
    "## This plan is for an existing repo",
    "",
    "- SPEC.md has a `## What exists` section that lists every F id from REPO_MAP.md with its text.",
    "- Plan only new work. A step that builds on an F item names its F id on its Goal or Do line. Never schedule a step that rebuilds an F item marked works.",
    "- On a Files line, mark a path `(new)` only when it is not in the repo files below.",
    test
      ? `- Step 1 is titled "Baseline: the existing tests pass". Its Files line is \`PROGRESS.md\` only, and its Check is \`${test}\`. It changes no code.`
      : '- Step 1 is titled "Add a test command". It adds one smoke test and the command that runs it, and that command is its Check.',
    "- Take the AGENTS.md Commands from REPO_MAP.md's Commands. Where it says unknown, write unknown.",
    '- A catalog question that REPO_MAP.md answers gets status "answered_by_repo", with the answer and the evidence path in "where".',
  ].join("\n");
}

/** PROGRESS.md's Already built list for a repo plan. It is not the Steps table, so nothing in it ticks a milestone. */
export function alreadyBuilt(map: RepoMap | undefined): string {
  if (!map?.features.length) return "";
  return `\n## Already built\n\nRead from the repo before planning (REPO_MAP.md).\n\n${map.features.map((f) => `- ${f.id}: ${f.text}${f.status === "works" ? "" : ` (${f.status})`}`).join("\n")}\n`;
}

function toFiles(d: { spec_md: string; build_steps_md: string; agents_md: string; decisions_md: string }): PlanFiles {
  return { "SPEC.md": d.spec_md, "BUILD_STEPS.md": d.build_steps_md, "AGENTS.md": d.agents_md, "DECISIONS.md": d.decisions_md };
}

export function planText(files: PlanFiles): string {
  return `## The plan files\n\n${PLAN_FILE_NAMES.map((n) => `===== FILE: ${n} =====\n\n${files[n]}`).join("\n\n")}`;
}

function renderLeftovers(reason: string, leftovers: { source: string; step?: number; text: string }[]): string {
  const head = `# Left for the user\n\nStopped: ${reason}\n`;
  if (!leftovers.length) return `${head}\nNothing is left open.\n`;
  return `${head}\nThe loop stopped with ${leftovers.length} item(s) still open for you:\n\n${leftovers.map((i) => `- [${i.source}${i.step ? `, step ${i.step}` : ""}] ${i.text}`).join("\n")}\n`;
}

function countBy<T>(xs: T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of xs) out[key(x)] = (out[key(x)] ?? 0) + 1;
  return out;
}

function dedupe(items: Omit<Item, "id">[]): Omit<Item, "id">[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = `${i.source}|${i.step ?? ""}|${normalise(i.text)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function runLog(s: State, cfg?: PlanConfig): string {
  const usageRows = Object.entries(s.usage ?? {}).map(([id, u]) => {
    const price = cfg?.models.find((m) => m.id === id)?.pricePerMTok;
    const usd = price ? `$${((u.input * price.input + u.output * price.output) / 1e6).toFixed(2)}` : "price not set";
    return `| ${id} | ${u.calls} | ${u.input} | ${u.output} | ${usd}${u.estimated ? ` (${u.estimated} pasted, tokens estimated)` : ""} |`;
  });
  const total = cfg ? `Known total: $${costOf(s, cfg).toFixed(2)}${cfg.budgetUsd !== undefined ? ` of a $${cfg.budgetUsd} budget` : ""}.` : "";
  const rows = s.rounds.map((r) => `| ${r.round} | ${r.items} | ${Object.entries(r.bySource).map(([k, v]) => `${k} ${v}`).join(", ") || "none"} | ${r.dismissedHits} | ${r.choices ?? ""} | ${r.byKind ? Object.entries(r.byKind).map(([k, v]) => `${k} ${v}`).join(", ") : ""} |`);
  return `# Plan run log

Source: ${s.source.kind} ${s.source.path}
Build types: ${s.source.buildTypes.join(", ") || "none detected"}
Phase: ${s.phase}, round ${s.round}${s.onlySteps.length ? `, outlining steps ${s.onlySteps.join(", ")}` : ""}
Catalog: version ${s.record.catalogVersion} (${s.record.catalogSha256.slice(0, 12)})${s.record.requirementsVersion ? `, requirements ${s.record.requirementsVersion} from ${s.record.catalogSource}` : ""}
Prompts: ${Object.entries(s.record.prompts).map(([k, v]) => `${v.file} (${v.sha256.slice(0, 12)})`).join(", ") || "none used yet"}
Models: ${Object.entries(s.record.models).map(([k, v]) => `${k} = ${v}`).join(", ")}
${(s.notes ?? []).map((n) => `Note: ${n}`).join("\n")}

Round 0 is the draft (catalog questions it couldn't answer, plus code checks). Rounds 1 and up are outline rounds. The loop stops when an outline round finds no guesses a user or a test would notice, or when maxRounds is reached; either way what's left is listed below.

| Round | Items | By source | Dismissed again | Choices | By kind |
|---|---|---|---|---|---|
${rows.join("\n")}

## Exit

${s.exit ? `${s.exit.reason}\n\n${s.exit.leftovers.length ? `Left for the user:\n${s.exit.leftovers.map((i) => `- [${i.source}${i.step ? `, step ${i.step}` : ""}] ${i.text}`).join("\n")}` : "Nothing left open."}` : "The run has not stopped yet."}

## Tokens and cost

| Model | Calls | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
${usageRows.join("\n") || "| none yet | | | | |"}

${total}
`;
}
