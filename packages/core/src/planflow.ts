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
    const raw = await llm(DRAFT_SYSTEM, buildDraftUser(input, feedback));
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
    const raw = await llm(IMPORT_SYSTEM, feedback ? `${buildImportUser(input)}\n\n## validation errors\n\n${feedback}` : buildImportUser(input));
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
