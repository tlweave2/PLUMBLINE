import { agentLint, type AgentFinding } from "./agentlint.js";
import type { IntakeQuestion } from "./intake.js";
import type { Llm } from "./llm.js";

export interface DraftInput {
  idea: string;
  answers: IntakeQuestion[];
  buildTypes: string[];
  templates: Record<string, string>;
  repoSnapshot?: string;
}
export interface DraftResult {
  specMd: string;
  buildStepsMd: string;
  agentsMd: string;
  decisionsMd: string;
}

export interface ImportInput {
  planFiles: Record<string, string>;
  templates: Record<string, string>;
}
export interface ImportResult extends DraftResult {
  interpretations: { where: string; note: string }[];
}

export function extractJson(text: string): any {
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const raw = fence ? fence[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON object in the answer");
  return JSON.parse(raw.slice(start, end + 1));
}

function headings(obj: Record<string, string>): string {
  return Object.entries(obj).map(([k, v]) => `## ${k}\n\n${v}`).join("\n\n");
}

export const DRAFT_SYSTEM = `[onplan:draft] You write a build plan for coding agents. Fill the SPEC.md and BUILD_STEPS.md templates given below using only the person's answers and the repo facts. Keep every template section. Also fill the AGENTS.md template, with the commands from the answers. Number requirements R1, R2... and give each a check that names its test file. Write steps small enough for one agent session, each with Goal, Covers, Decisions (leave as "none" for now), Files, Interfaces (every function, type, command or file format this step creates that a later step or a test uses, with its signature or shape), Do, Check (an exact command in backticks that runs offline), Tests, Safe to repeat and Needs a person. Include the step that wires the parts together and the test setup (build layout, fixtures, how tests run without the network). Where the answers don't settle something, do not decide it: write the words "not decided yet" at that spot, so the choice is visible. Return JSON only.`;

export function buildDraftUser(input: DraftInput, feedback?: string): string {
  const base = headings({
    answers: input.answers.map((a) => `${a.id}: ${(a as any).value ?? a.question}`).join("\n"),
    buildTypes: input.buildTypes.join(", "),
    ...(input.repoSnapshot ? { repoSnapshot: input.repoSnapshot } : {}),
    templates: Object.entries(input.templates).map(([k, v]) => `### ${k}\n${v}`).join("\n\n"),
  });
  return feedback ? `${base}\n\n## validation errors\n\n${feedback}` : base;
}

function validateDraft(r: any): string[] {
  const errors: string[] = [];
  for (const k of ["spec_md", "build_steps_md", "agents_md"]) if (typeof r?.[k] !== "string" || !r[k].trim()) errors.push(`Missing ${k}`);
  if (errors.length) return errors;
  const files = { "SPEC.md": r.spec_md, "BUILD_STEPS.md": r.build_steps_md, "AGENTS.md": r.agents_md };
  const findings = agentLint({ files, tree: Object.keys(files) }).filter((f) => /^[SBA]\d+$/.test(f.code) && f.level === "block");
  for (const f of findings) errors.push(`${f.code}: ${f.message}`);
  return errors;
}

export async function draftPlan(input: DraftInput, llm: Llm): Promise<DraftResult> {
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(DRAFT_SYSTEM, buildDraftUser(input, feedback), { maxTokens: 32000 });
    let parsed: any;
    try {
      parsed = extractJson(raw);
    } catch (e: any) {
      feedback = `Answer was not valid JSON: ${e?.message ?? e}`;
      continue;
    }
    const errors = validateDraft(parsed);
    if (!errors.length) {
      return { specMd: parsed.spec_md, buildStepsMd: parsed.build_steps_md, agentsMd: parsed.agents_md, decisionsMd: typeof parsed.decisions_md === "string" ? parsed.decisions_md : "" };
    }
    feedback = errors.join("\n");
  }
  throw new Error("The AI's answer didn't fit; try again");
}

export const IMPORT_SYSTEM = `[onplan:import] Rewrite this project's existing plan into the SPEC.md, BUILD_STEPS.md and AGENTS.md templates below without changing what it means. Keep every requirement, step, number, limit and decision. Map the existing sections to the template headings. If the plan defines a check that applies to every step (for example a test loop), write it into each step's Check line. Where the old plan leaves something open, write "not decided yet" at that spot. List every place you had to interpret. Return JSON only.`;

export function buildImportUser(input: ImportInput): string {
  return headings({
    planFiles: Object.entries(input.planFiles).map(([k, v]) => `### ${k}\n${v}`).join("\n\n"),
    templates: Object.entries(input.templates).map(([k, v]) => `### ${k}\n${v}`).join("\n\n"),
  });
}

function sourceStepCount(planFiles: Record<string, string>): number {
  let n = 0;
  for (const text of Object.values(planFiles)) {
    n += [...text.matchAll(/^##\s+Step\s+\d+/gm)].length;
    n += [...text.matchAll(/^[-*]\s*\[[ xX]\]\s*\*\*M\d+/gm)].length;
  }
  return n;
}

function limitNumbers(planFiles: Record<string, string>): string[] {
  const nums = new Set<string>();
  const text = Object.values(planFiles).join("\n");
  for (const m of text.matchAll(/(\d[\d,]*)\s*(?:ms|milliseconds?|seconds?|minutes?|hours?|days?|bytes?|KB|MB|GB|characters?|chars?|%|pages?|items?|requests?|retries?|rounds?|steps?)\b/gi)) nums.add(m[1].replace(/,/g, ""));
  for (const m of text.matchAll(/\b(?:limit|max(?:imum)?|min(?:imum)?|at most|within|up to|budget)\b\D{0,12}(\d[\d,]*)/gi)) nums.add(m[1].replace(/,/g, ""));
  return [...nums];
}

export async function importPlan(input: ImportInput, llm: Llm): Promise<ImportResult> {
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(IMPORT_SYSTEM, feedback ? `${buildImportUser(input)}\n\n## validation errors\n\n${feedback}` : buildImportUser(input), { maxTokens: 32000 });
    let parsed: any;
    try {
      parsed = extractJson(raw);
    } catch (e: any) {
      feedback = `Answer was not valid JSON: ${e?.message ?? e}`;
      continue;
    }
    const errors: string[] = [];
    for (const k of ["spec_md", "build_steps_md", "agents_md"]) if (typeof parsed?.[k] !== "string" || !parsed[k].trim()) errors.push(`Missing ${k}`);
    const src = sourceStepCount(input.planFiles);
    const got = typeof parsed?.build_steps_md === "string" ? [...parsed.build_steps_md.matchAll(/^##\s+Step\s+\d+/gm)].length : 0;
    if (src > 0 && got !== src) errors.push(`Step count ${got} does not match the source's ${src}`);
    const resultText = `${parsed?.spec_md ?? ""}\n${parsed?.build_steps_md ?? ""}\n${parsed?.agents_md ?? ""}`;
    const missingNums = limitNumbers(input.planFiles).filter((n) => !new RegExp(`(^|\\D)${n}(\\D|$)`).test(resultText));
    if (missingNums.length) errors.push(`Limits missing from the result: ${missingNums.join(", ")}`);
    if (!Array.isArray(parsed?.interpretations)) errors.push("Missing interpretations list");
    if (!errors.length) {
      return {
        specMd: parsed.spec_md,
        buildStepsMd: parsed.build_steps_md,
        agentsMd: parsed.agents_md,
        decisionsMd: typeof parsed.decisions_md === "string" ? parsed.decisions_md : "",
        interpretations: parsed.interpretations.map((x: any) => ({ where: String(x.where ?? ""), note: String(x.note ?? "") })),
      };
    }
    feedback = errors.join("\n");
  }
  throw new Error("The AI's answer didn't fit; try again");
}

/** PROGRESS.md rows from BUILD_STEPS.md step headings (DEC-58). */
export function progressFromSteps(buildStepsMd: string, today: string): string {
  const rows: string[] = [];
  for (const m of buildStepsMd.matchAll(/^##\s+Step\s+(\d+):\s*(.*)$/gm)) rows.push(`| ${m[1]} ${m[2].trim()} | not started | | | |`);
  return `# Progress\n\nLast updated: ${today}\n\n## Steps\n\n| Step | Status | Commit | Check run | Updated |\n|---|---|---|---|---|\n${rows.join("\n")}\n\n## Blocked\n\nNone.\n`;
}

export type { AgentFinding };

/* ------------------------------ choices and decide (step 16) ------------------------------ */

export interface ChoiceCandidate {
  id: string;
  source: string;
  question: string;
  kind: string;
  options?: string[];
  proposedDecision?: string;
  steps: number[];
  // Extra fields used by the Decide screen and renderer.
  group?: string;
  evidence?: string;
  reason?: string;
  optionDecisions?: string[];
  recommended?: number;
  findOutWhere?: string;
}
export interface ChoiceAnswer {
  choiceId: string;
  action: string;
  text?: string;
}
export interface ChoicesInput {
  planFiles: Record<string, string>;
  tree: string[];
  existingChoices: ChoiceCandidate[];
}

const CHOICE_PHRASES = [
  "choose", "decide", "pick", "e.g.", "for example", "such as", "as needed", "if needed", "appropriate", "TBD", "TODO",
  "if it fits", "or similar", "something like", "optional", "not decided yet",
];

function stripOpenQuestions(text: string): string {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  let inOpen = false;
  for (const l of lines) {
    if (/^##\s+Open questions\b/i.test(l)) { inOpen = true; continue; }
    if (inOpen && /^##\s/.test(l)) inOpen = false;
    if (!inOpen) out.push(l);
  }
  return out.join("\n");
}

function scanText(text: string): { line: number; phrase: string; text: string }[] {
  const hits: { line: number; phrase: string; text: string }[] = [];
  const lines = stripOpenQuestions(text).split(/\r?\n/);
  let fence = false;
  lines.forEach((l, i) => {
    if (/^\s*```/.test(l)) { fence = !fence; return; }
    if (fence || /^\s*>/.test(l)) return;
    for (const p of CHOICE_PHRASES) {
      const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(^|[^A-Za-z0-9])${esc}([^A-Za-z0-9]|$)`, "i");
      if (re.test(l)) { hits.push({ line: i + 1, phrase: p, text: l.trim().slice(0, 160) }); break; }
    }
    if (/\([^)]+\bor\b[^)]+\)/i.test(l)) hits.push({ line: i + 1, phrase: "(or)", text: l.trim().slice(0, 160) });
  });
  return hits;
}

interface StepBlock { n: number; title: string; fields: Record<string, string> }
function stepBlocks(md: string): StepBlock[] {
  const out: StepBlock[] = [];
  const lines = md.split(/\r?\n/);
  let cur: StepBlock | undefined;
  for (const l of lines) {
    const m = /^##\s+Step\s+(\d+):\s*(.*)$/.exec(l);
    if (m) { cur = { n: Number(m[1]), title: m[2].trim(), fields: {} }; out.push(cur); continue; }
    if (/^##\s/.test(l)) { cur = undefined; continue; }
    if (cur) {
      const f = /^\s*[-*]\s*\*\*([A-Za-z ]+):\*\*\s*(.*)$/.exec(l);
      if (f) cur.fields[f[1].trim()] = f[2];
    }
  }
  return out;
}

export function scanChoices(planFiles: Record<string, string>): ChoiceCandidate[] {
  const out: ChoiceCandidate[] = [];
  let n = 0;
  const add = (source: string, question: string, steps: number[] = []) => out.push({ id: `scan-${++n}`, source, question, kind: "person", steps });
  const spec = planFiles["SPEC.md"] ?? "";
  for (const h of scanText(spec)) add("scan", `SPEC.md line ${h.line}: "${h.phrase}" in: ${h.text}`);
  const stepsMd = planFiles["BUILD_STEPS.md"] ?? "";
  for (const s of stepBlocks(stepsMd)) {
    for (const field of ["Goal", "Files", "Interfaces", "Do"]) {
      const val = s.fields[field];
      if (!val) continue;
      for (const h of scanText(val)) add("scan", `BUILD_STEPS.md step ${s.n} ${field}: "${h.phrase}" in: ${h.text}`, [s.n]);
    }
    const decisions = (s.fields["Decisions"] ?? "").trim().toLowerCase();
    if (decisions === "none" && !/baseline|final check/i.test(s.title)) {
      out.push({ id: `scan-${++n}`, source: "scan", question: `BUILD_STEPS.md step ${s.n} (${s.title}) has Decisions: none`, kind: "default", proposedDecision: "No pinned decisions are needed for this step.", reason: "the step has no decisions", steps: [s.n] });
    }
  }
  // Structure checks: requirement check with no test file in any Files line; file used but never created.
  const created = new Set<string>();
  for (const s of stepBlocks(stepsMd)) for (const m of (s.fields["Files"] ?? "").matchAll(/`([^`]+)`/g)) created.add(m[1]);
  const specReq = spec.split(/\r?\n/).filter((l) => /^[-*]\s+\*\*R\d+\*\*/.test(l));
  for (const l of specReq) {
    const id = /\bR\d+\b/.exec(l)?.[0] ?? "";
    const checkPath = /check:\s*`([^`]+)`/i.exec(l)?.[1];
    if (!checkPath || !/\.(test|spec)\.[cm]?[jt]sx?$|tests?\//.test(checkPath) || ![...created].some((c) => c === checkPath || checkPath.endsWith(c))) {
      add("structure", `Requirement ${id}'s check names no test file in any step's Files line`, []);
    }
  }
  for (const s of stepBlocks(stepsMd)) {
    const interfaces = s.fields["Interfaces"] ?? "";
    if (/not decided yet/i.test(interfaces)) add("structure", `Step ${s.n} Interfaces says "not decided yet"`, [s.n]);
  }
  return out;
}

export const CHOICES_SYSTEM = `[onplan:choices] You find every choice a coding agent would have to make on its own while following this plan. For each step ask: what would two developers do differently here? Look at names, file paths, data shapes, endpoints, error handling, behavior when a key or setting is missing, thresholds, page layout, external API fields and command flags. Include every scan hit. Also check module interfaces, file formats, error messages and reason strings, URL or path normalisation, test setup, and anything two files say differently. Check every default and intake answer against the main flows and requirements, and list each conflict as a person choice (for example exit codes that can't tell "problems found" from "the tool itself failed" when a flow runs in CI, or an output format that doesn't fit where a flow sends the output). Always cover these, which other models' stranger reads found missing in tested plans: exact package versions and whether the lock file is committed; the module system and compiler settings (for TypeScript: ESM or CommonJS, module and moduleResolution); test command globs that behave differently across shells; the exact line format of every text output, including empty sections; the exact wording of every reason or error string; what happens when a file the program fetches or reads for control (robots.txt, a config file, a schema) is missing, unreadable or times out; elements or records missing a field the program reads (an image with no src); unexpected content types; which flags and rules apply in each mode; and which exit code each failure gets. For each choice, say whether the repo excerpts or an existing decision already answer it (give the answer and the evidence); whether it is a fact to find out, from docs or by measuring (say where, and where the plan records the result); whether a common, safe default settles it (write it as the proposed decision); whether a scan hit is not a choice at all (say why); or whether the person must decide, because it changes what users get, cost, safety or an earlier decision. For a person-decision give 2 or 3 options, each with the decision written as a full sentence and what it changes, and your recommended option with a one-line reason. Never mark anything decided. Return JSON only.`;

function validateChoices(list: any[], tree: string[]): string[] {
  const errors: string[] = [];
  if (!Array.isArray(list)) return ["choices must be an array"];
  for (const c of list) {
    if (!c || typeof c.id !== "string" || typeof c.question !== "string" || typeof c.kind !== "string") { errors.push("Every choice needs id, question and kind"); continue; }
    if (c.kind === "person") {
      const opts = c.options;
      if (!Array.isArray(opts) || opts.length < 2 || opts.length > 3) errors.push(`${c.id}: person choice needs 2 or 3 options`);
    }
    if (c.kind === "answered_by_repo") {
      const ev = String(c.evidence ?? "");
      if (!ev || !tree.some((p) => ev.includes(p))) errors.push(`${c.id}: answered_by_repo evidence must name a file in the repo tree`);
    }
  }
  return errors;
}

export async function findChoices(input: ChoicesInput, llm: Llm): Promise<ChoiceCandidate[]> {
  const local = scanChoices(input.planFiles);
  const candidates = [...input.existingChoices, ...local];
  const user = headings({
    planFiles: Object.entries(input.planFiles).map(([k, v]) => `### ${k}\n${v}`).join("\n\n"),
    candidates: candidates.map((c) => `- [${c.id}] ${c.source}: ${c.question}`).join("\n"),
    repoTree: input.tree.slice(0, 500).join("\n"),
  });
  let feedback: string | undefined;
  let parsed: any;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(CHOICES_SYSTEM, feedback ? `${user}\n\n## validation errors\n\n${feedback}` : user, { maxTokens: 16000 });
    try { parsed = extractJson(raw); } catch (e: any) { feedback = `Not valid JSON: ${e?.message ?? e}`; continue; }
    const list = parsed?.choices;
    const errors = validateChoices(list, input.tree);
    if (!errors.length) { parsed = list; break; }
    feedback = errors.join("\n");
    parsed = undefined;
  }
  if (!parsed) throw new Error("The AI's answer didn't fit; try again");
  const out: ChoiceCandidate[] = (parsed as any[]).map((c) => ({
    id: c.id,
    source: c.source ?? "ai",
    question: c.question,
    kind: c.kind,
    ...(Array.isArray(c.options) ? { options: c.options.map((o: any) => String(o.label ?? o)) } : {}),
    ...(Array.isArray(c.options) && c.options.some((o: any) => o && typeof o === "object") ? { optionDecisions: c.options.map((o: any) => String(o.decision ?? o.label ?? o)) } : {}),
    ...(typeof c.recommended === "number" ? { recommended: c.recommended } : {}),
    ...(c.proposed_decision ? { proposedDecision: String(c.proposed_decision) } : {}),
    ...(c.reason ? { reason: String(c.reason) } : {}),
    ...(c.evidence ? { evidence: String(c.evidence) } : {}),
    ...(c.group ? { group: String(c.group) } : {}),
    ...(c.find_out_where ? { findOutWhere: String(c.find_out_where) } : {}),
    steps: Array.isArray(c.steps) ? c.steps.map(Number) : [],
  }));
  // Guarantee every local scan/structure hit lands in a choice.
  const seen = new Set(out.map((c) => `${c.question}`));
  for (const c of local) {
    if (!out.some((o) => o.id === c.id || o.question.includes(c.question) || c.question.includes(o.question))) {
      if (!seen.has(c.question)) out.push(c);
    }
  }
  return out;
}

/** Validate answers before saving the Decide screen (DEC-63). */
export function validateChoiceAnswers(choices: ChoiceCandidate[], answers: ChoiceAnswer[]): string[] {
  const errors: string[] = [];
  for (const c of choices) {
    if (c.kind !== "person") continue;
    const a = answers.find((x) => x.choiceId === c.id);
    if (!a || a.action === "dismiss" || !String(a.text ?? "").trim()) errors.push(`${c.id}: pick an option or write your own answer`);
  }
  return errors;
}

/** "Accept all of these" only accepts non-person choices (DEC-63). */
export function acceptAllNonPerson(choices: ChoiceCandidate[], answers: ChoiceAnswer[]): ChoiceAnswer[] {
  const out = [...answers];
  for (const c of choices) {
    if (c.kind === "person" || out.some((a) => a.choiceId === c.id)) continue;
    out.push({ choiceId: c.id, action: c.kind === "not_a_choice" ? "dismiss" : "accept" });
  }
  return out;
}

/** DECISIONS.md rendered in this repo's format (DEC-64). */
export function renderDecisions(choices: ChoiceCandidate[], answers: ChoiceAnswer[], date = ""): string {
  const decs: string[] = [];
  const open: string[] = [];
  let decN = 0, qN = 0;
  for (const c of choices) {
    const a = answers.find((x) => x.choiceId === c.id);
    if (c.kind === "not_a_choice" || a?.action === "dismiss") continue;
    if (c.kind === "person") {
      const text = String(a?.text ?? "").trim();
      if (!a || !text) {
        qN++;
        const rec = c.options?.[c.recommended ?? 0] ?? c.options?.[0] ?? "";
        open.push(`- **Q${qN}** [open] ${c.question} Recommended: ${rec}.`);
        continue;
      }
      decN++;
      let sentence = text;
      if (/^\d+$/.test(text)) {
        const idx = Number(text) - 1;
        sentence = c.optionDecisions?.[idx] ?? c.options?.[idx] ?? text;
      } else if (c.options?.includes(text)) {
        const idx = c.options.indexOf(text);
        sentence = c.optionDecisions?.[idx] ?? text;
      }
      const dot = (x: string) => x.replace(/[.]+$/, "");
      decs.push(`- **DEC-${String(decN).padStart(2, "0")}** ${dot(sentence)}. Why: ${dot(c.reason ?? "chosen by the person")}.`);
      continue;
    }
    if (c.kind === "find_out") {
      decN++;
      decs.push(`- **DEC-${String(decN).padStart(2, "0")}** Find out ${c.question} from ${c.findOutWhere ?? "the docs"} and record it in DECISIONS.md. Why: a fact to look up.`);
      continue;
    }
    decN++;
    const sentence = c.proposedDecision ?? c.question;
    const dot = (x: string) => x.replace(/[.]+$/, "");
    decs.push(`- **DEC-${String(decN).padStart(2, "0")}** ${dot(sentence)}. Why: ${dot(c.reason ?? "safe default")}.`);
  }
  const parts = ["# Build decisions", "", `Last reviewed: ${date || new Date().toISOString().slice(0, 10)}`, ""];
  if (open.length) parts.push("## Open questions (answer before the run)", "", ...open, "");
  parts.push("## Decisions", "", ...decs, "");
  return parts.join("\n");
}

/** Rewrite each step's Decisions line from the choices that list that step (DEC-64). */
export function rewriteDecisionsLines(buildStepsMd: string, choices: ChoiceCandidate[]): string {
  const lines = buildStepsMd.split(/\r?\n/);
  let current = -1;
  const out: string[] = [];
  for (const l of lines) {
    const h = /^##\s+Step\s+(\d+):/.exec(l);
    if (h) current = Number(h[1]);
    else if (/^##\s/.test(l)) current = -1;
    if (current >= 0 && /^\s*[-*]\s*\*\*Decisions:\*\*/.test(l)) {
      const ids = choices.map((c, i) => ({ c, dec: `DEC-${String(i + 1).padStart(2, "0")}` })).filter(({ c }) => c.steps.includes(current)).map(({ dec }) => dec);
      out.push(`- **Decisions:** ${ids.length ? ids.join(", ") : "none"}`);
    } else out.push(l);
  }
  return out.join("\n");
}

export const REVISE_SYSTEM = `[onplan:revise] Update SPEC.md, BUILD_STEPS.md and AGENTS.md so they agree with DECISIONS.md. Replace each "not decided yet" with the decision's words or a reference to its id. Where a requirement or step contradicts a decision, change it to match and say so. Don't add requirements or steps and don't change anything a decision doesn't touch. Return JSON only.`;

export async function revisePlan(
  input: { specMd: string; buildStepsMd: string; agentsMd: string; decisionsMd: string },
  llm: Llm,
): Promise<{ specMd: string; buildStepsMd: string; agentsMd: string; changes: { where: string; decision: string; what: string }[] }> {
  const user = headings({ "SPEC.md": input.specMd, "BUILD_STEPS.md": input.buildStepsMd, "AGENTS.md": input.agentsMd, "DECISIONS.md": input.decisionsMd });
  const reqIds = (t: string) => [...t.matchAll(/^[-*]\s+\*\*(R\d+)\*\*/gm)].map((m) => m[1]).join(",");
  const stepCount = (t: string) => [...t.matchAll(/^##\s+Step\s+\d+/gm)].length;
  const decIds = new Set([...input.decisionsMd.matchAll(/\*\*(DEC-\d+)\*\*/g)].map((m) => m[1]));
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(REVISE_SYSTEM, feedback ? `${user}\n\n## validation errors\n\n${feedback}` : user, { maxTokens: 32000 });
    let parsed: any;
    try { parsed = extractJson(raw); } catch (e: any) { feedback = `Not valid JSON: ${e?.message ?? e}`; continue; }
    const errors: string[] = [];
    for (const k of ["spec_md", "build_steps_md", "agents_md"]) if (typeof parsed?.[k] !== "string") errors.push(`Missing ${k}`);
    if (!errors.length) {
      if (reqIds(parsed.spec_md) !== reqIds(input.specMd)) errors.push("Requirement ids changed");
      if (stepCount(parsed.build_steps_md) !== stepCount(input.buildStepsMd)) errors.push("Step count changed");
      if (!Array.isArray(parsed.changes)) errors.push("Missing changes list");
      else for (const ch of parsed.changes) if (!decIds.has(ch?.decision)) errors.push(`Change cites unknown decision ${ch?.decision}`);
      if (/\bnot decided yet\b/i.test(parsed.spec_md) && /DEC-\d+/.test(input.decisionsMd)) errors.push("A decided choice still says not decided yet");
    }
    if (!errors.length) {
      return { specMd: parsed.spec_md, buildStepsMd: parsed.build_steps_md, agentsMd: parsed.agents_md, changes: parsed.changes.map((x: any) => ({ where: String(x.where ?? ""), decision: String(x.decision), what: String(x.what ?? "") })) };
    }
    feedback = errors.join("\n");
  }
  throw new Error("The AI's answer didn't fit; try again");
}

/* ------------------------------ stranger read (step 17) ------------------------------ */

export interface Gap {
  where: string;
  question: string;
}
export interface StrangerInput {
  planFiles: Record<string, string>;
  repoFiles: Record<string, string>;
}
export interface StrangerResult {
  couldBuild: boolean;
  gaps: Gap[];
}

export const STRANGER_SYSTEM = `[onplan:stranger] You have never seen this project and have nothing but these files. Could you build every step without asking anyone? List each thing you would have to ask or guess: missing facts, undefined terms, interfaces used but not specified, file formats, error messages, test setup, anything two files say differently, and steps whose Check can't be run offline as written. Don't suggest answers. Return JSON only.`;

export function buildStrangerUser(input: StrangerInput): string {
  let total = 0;
  const parts: string[] = [];
  for (const [name, text] of [...Object.entries(input.planFiles), ...Object.entries(input.repoFiles)]) {
    const piece = `## ${name}\n\n${text}`;
    if (total + piece.length > 60_000) {
      const room = 60_000 - total;
      if (room > 200) parts.push(piece.slice(0, room));
      break;
    }
    parts.push(piece);
    total += piece.length;
  }
  return parts.join("\n\n");
}

export async function strangerRead(input: StrangerInput, llm: Llm): Promise<StrangerResult> {
  const user = buildStrangerUser(input);
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(STRANGER_SYSTEM, feedback ? `${user}\n\n## validation errors\n\n${feedback}` : user, { maxTokens: 8000 });
    let parsed: any;
    try { parsed = extractJson(raw); } catch (e: any) { feedback = `Not valid JSON: ${e?.message ?? e}`; continue; }
    if (typeof parsed?.could_build !== "boolean" || !Array.isArray(parsed?.gaps)) {
      feedback = "Return { could_build: boolean, gaps: [{ where, missing }] }";
      continue;
    }
    return {
      couldBuild: parsed.could_build,
      gaps: parsed.gaps.map((g: any) => ({ where: String(g.where ?? ""), question: String(g.missing ?? g.question ?? "") })),
    };
  }
  throw new Error("The AI's answer didn't fit; try again");
}

/* ------------------------------ two-model outline (step 20) ------------------------------ */

export interface OutlineInput {
  planFiles: Record<string, string>;
}
export interface OutlineStep {
  step: number;
  files: string[];
  approach: string;
  assumptions: string[];
}
export interface OutlineResult {
  model: string;
  couldBuild: boolean;
  steps: OutlineStep[];
  missing: Gap[];
}
export interface OutlineDifference {
  step: number;
  what: string;
  a: string;
  b: string;
}

export const OUTLINE_SYSTEM = `[onplan:outline] Without writing code, say how you would build each step of this plan: the files you would create or change, your approach in two sentences, and every assumption you are making that the plan doesn't state. Return JSON only.`;

export async function outlineBuild(input: OutlineInput, llm: Llm, model = "model"): Promise<OutlineResult> {
  const user = headings({ planFiles: Object.entries(input.planFiles).map(([k, v]) => `### ${k}\n${v}`).join("\n\n") });
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(OUTLINE_SYSTEM, feedback ? `${user}\n\n## validation errors\n\n${feedback}` : user, { maxTokens: 16000 });
    let parsed: any;
    try { parsed = extractJson(raw); } catch (e: any) { feedback = `Not valid JSON: ${e?.message ?? e}`; continue; }
    const errors: string[] = [];
    if (!Array.isArray(parsed?.steps)) errors.push("steps must be an array");
    else for (const s of parsed.steps) {
      if (typeof s?.step !== "number" || !Array.isArray(s?.files) || typeof s?.approach !== "string" || !Array.isArray(s?.assumptions)) errors.push("each step needs step, files, approach, assumptions");
    }
    if (!errors.length) {
      return {
        model,
        couldBuild: typeof parsed.could_build === "boolean" ? parsed.could_build : true,
        steps: parsed.steps.map((s: any) => ({ step: s.step, files: s.files.map(String), approach: String(s.approach), assumptions: s.assumptions.map(String) })),
        missing: Array.isArray(parsed.missing) ? parsed.missing.map((g: any) => ({ where: String(g.where ?? ""), question: String(g.missing ?? g.question ?? "") })) : [],
      };
    }
    feedback = errors.join("\n");
  }
  throw new Error("The AI's answer didn't fit; try again");
}

/** Per-step file-set differences between two outlines (DEC-68). */
export function diffOutlines(a: OutlineResult, b: OutlineResult): OutlineDifference[] {
  const out: OutlineDifference[] = [];
  const steps = [...new Set([...a.steps.map((s) => s.step), ...b.steps.map((s) => s.step)])].sort((x, y) => x - y);
  for (const n of steps) {
    const fa = new Set(a.steps.find((s) => s.step === n)?.files ?? []);
    const fb = new Set(b.steps.find((s) => s.step === n)?.files ?? []);
    const onlyA = [...fa].filter((f) => !fb.has(f)).sort();
    const onlyB = [...fb].filter((f) => !fa.has(f)).sort();
    if (onlyA.length || onlyB.length) out.push({ step: n, what: "files", a: onlyA.join(", "), b: onlyB.join(", ") });
  }
  return out;
}

export const OUTLINE_DIFF_SYSTEM = `[onplan:outline-diff] Here are two outlines of the same plan by different builders. List every place where they would build something different (approach or assumption), as a question the plan should answer. Ignore wording differences. Return JSON only.`;

export async function outlineDiff(a: OutlineResult, b: OutlineResult, llm: Llm): Promise<{ step: number; a: string; b: string; question: string }[]> {
  const user = headings({ outlineA: JSON.stringify(a), outlineB: JSON.stringify(b) });
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm(OUTLINE_DIFF_SYSTEM, feedback ? `${user}\n\n## validation errors\n\n${feedback}` : user, { maxTokens: 8000 });
    let parsed: any;
    try { parsed = extractJson(raw); } catch (e: any) { feedback = `Not valid JSON: ${e?.message ?? e}`; continue; }
    if (!Array.isArray(parsed?.differences)) { feedback = "differences must be an array"; continue; }
    return parsed.differences.map((d: any) => ({ step: Number(d.step ?? 0), a: String(d.a ?? ""), b: String(d.b ?? ""), question: String(d.question ?? "") }));
  }
  throw new Error("The AI's answer didn't fit; try again");
}

/* ------------------------------ acceptance criteria (step 21) ------------------------------ */

export interface AcceptanceCriterion {
  given: string;
  when: string;
  then: string;
}
export interface AcceptanceApiShape {
  method: string;
  path: string;
  request: string;
  response: string;
  errors: string[];
}
export interface AcceptanceInput {
  planFiles: Record<string, string>;
  step: number;
}
export interface AcceptanceResult {
  markdown: string;
  openChoices: string[];
  criteria?: AcceptanceCriterion[];
}
export interface RepoShape {
  hasTsconfig: boolean;
  testRunner: "node" | "vitest" | "jest" | "other";
}

export const ACCEPTANCE_SYSTEM = `[onplan:acceptance] For this step, write acceptance criteria as Given / When / Then lines that a test can check, the data schema it adds or changes, and the API shapes it adds or changes (method, path, request JSON, response JSON, error cases). Use only names already in the plan and decisions. If a criterion needs a choice the plan hasn't made, list it under open_choices instead of choosing. Return JSON only.`;

function stepTitleFrom(buildStepsMd: string, step: number): string {
  const m = new RegExp(`^##\\s+Step\\s+${step}:\\s*(.*)$`, "m").exec(buildStepsMd);
  return m?.[1]?.trim() || `Step ${step}`;
}

export async function writeAcceptance(input: AcceptanceInput, llm: Llm): Promise<AcceptanceResult> {
  const user = headings({
    planFiles: Object.entries(input.planFiles).map(([k, v]) => `### ${k}\n${v}`).join("\n\n"),
    step: String(input.step),
  });
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llmSafe(llm, ACCEPTANCE_SYSTEM, feedback ? `${user}\n\n## validation errors\n\n${feedback}` : user);
    let parsed: any;
    try { parsed = extractJson(raw); } catch (e: any) { feedback = `Not valid JSON: ${e?.message ?? e}`; continue; }
    const errors: string[] = [];
    if (!Array.isArray(parsed?.criteria)) errors.push("criteria must be an array");
    else for (const c of parsed.criteria) if (typeof c?.given !== "string" || typeof c?.when !== "string" || typeof c?.then !== "string") errors.push("each criterion needs given, when, then");
    if (typeof parsed?.schema !== "string") errors.push("schema must be a string");
    if (!Array.isArray(parsed?.api)) errors.push("api must be an array");
    if (!Array.isArray(parsed?.open_choices)) errors.push("open_choices must be an array");
    if (!errors.length) {
      const criteria: AcceptanceCriterion[] = parsed.criteria.map((c: any) => ({ given: c.given, when: c.when, then: c.then }));
      const api: AcceptanceApiShape[] = parsed.api.map((a: any) => ({ method: String(a.method ?? ""), path: String(a.path ?? ""), request: String(a.request ?? ""), response: String(a.response ?? ""), errors: Array.isArray(a.errors) ? a.errors.map(String) : [] }));
      const title = stepTitleFrom(input.planFiles["BUILD_STEPS.md"] ?? "", input.step);
      const lines: string[] = [`## Step ${input.step}: ${title}`, "", "### Acceptance criteria", ""];
      for (const c of criteria) lines.push(`- **Given** ${c.given} **When** ${c.when} **Then** ${c.then}`);
      lines.push("", "### Schema", "", "```sql", parsed.schema, "```");
      if (api.length) {
        lines.push("", "### API shapes", "", "| Method | Path | Request | Response | Errors |", "|---|---|---|---|---|");
        for (const a of api) lines.push(`| ${a.method} | ${a.path} | ${a.request} | ${a.response} | ${a.errors.join("; ")} |`);
      }
      return { markdown: lines.join("\n"), openChoices: parsed.open_choices.map(String), criteria };
    }
    feedback = errors.join("\n");
  }
  throw new Error("The AI's answer didn't fit; try again");
}

// Keep the call shape simple and consistent with the other calls.
function llmSafe(llm: Llm, system: string, user: string): Promise<string> {
  return llm(system, user, { maxTokens: 8000 });
}

/** One failing test stub per criterion for JS/TS repos using node:test, Vitest or Jest (DEC-69). */
export function writeTestStubs(acceptance: AcceptanceResult, repoShape: RepoShape): Record<string, string> {
  if (repoShape.testRunner === "other") return {};
  const n = /^##\s+Step\s+(\d+):/m.exec(acceptance.markdown)?.[1] ?? "1";
  const criteria = acceptance.criteria ?? [...acceptance.markdown.matchAll(/^- \*\*Given\*\* (.*?) \*\*When\*\* (.*?) \*\*Then\*\* (.*)$/gm)].map((m) => ({ given: m[1], when: m[2], then: m[3] }));
  if (!criteria.length) return {};
  const ext = repoShape.hasTsconfig ? "ts" : "js";
  const header = repoShape.testRunner === "node" ? 'import { test } from "node:test";\n' : repoShape.testRunner === "vitest" ? 'import { test } from "vitest";\n' : "";
  const body = criteria.map((c) => {
    const name = `Given ${c.given} When ${c.when} Then ${c.then}`.replace(/"/g, '\\"');
    return `test("${name}", () => {\n  throw new Error("not built yet");\n});`;
  }).join("\n\n");
  return { [`tests/acceptance/step-${n}.test.${ext}`]: `${header}\n${body}\n` };
}

/** Detect the repo's test runner from its tree and package.json (DEC-69). */
export function detectRepoShape(tree: string[], manifests: Record<string, string>): RepoShape {
  const hasTsconfig = tree.includes("tsconfig.json") || manifests["tsconfig.json"] !== undefined;
  let runner: RepoShape["testRunner"] = "other";
  try {
    const pkg = JSON.parse(manifests["package.json"] ?? "{}");
    const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    const testScript = String(pkg.scripts?.test ?? "");
    if (deps.vitest) runner = "vitest";
    else if (deps.jest) runner = "jest";
    else if (/node\s+--test/.test(testScript)) runner = "node";
  } catch {}
  return { hasTsconfig, testRunner: runner };
}
