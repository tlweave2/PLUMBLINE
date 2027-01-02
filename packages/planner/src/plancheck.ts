/**
 * The plan checker (DEC-110): a separate model call, with no part in writing the plan, grades a game or app plan
 * against its whole checklist (the core list plus its type's pack, coverage.ts) and the pack's reference plan. Every
 * topic it finds thin or missing goes back into the loop as an item: onplan fills what it can, and the person gets
 * the taste calls in the same set of questions. The plan doesn't lock until a check of its final version passes.
 */
import crypto from "node:crypto";
import type { Finding } from "./lint.js";
import { COVERAGE, lintCoverage, packReference, type CoverageKind } from "./coverage.js";
import type { PlanFiles } from "./planfiles.js";

export type Verdict = "complete" | "thin" | "missing";

export interface PlanCheckTopic {
  heading: string;
  verdict: Verdict;
  /** What's missing, specific enough to fill without asking again. */
  gap?: string;
  /** Who fills it: onplan from what it knows, or the person because it's taste. */
  fill?: "onplan" | "person";
  question?: string;
  suggested?: string;
}

export interface PlanCheckAnswer {
  topics: PlanCheckTopic[];
  /** Whether every milestone says what must work, in the tests and in the running app. */
  milestones: { verdict: Verdict; gap?: string };
}

export interface PlanCheck extends PlanCheckAnswer {
  kind: CoverageKind;
  round: number;
  /** Which plan was checked: SPEC.md and BUILD_STEPS.md. */
  hash: string;
  /** Worked out here: every topic and the milestones complete, and nothing missing a section. */
  passed: boolean;
}

export const planHash = (files: PlanFiles): string => crypto.createHash("sha256").update(`${files["SPEC.md"] ?? ""}\n\0\n${files["BUILD_STEPS.md"] ?? ""}`).digest("hex").slice(0, 16);

const VERDICTS = new Set(["complete", "thin", "missing"]);

export function validatePlanCheck(x: unknown, kind: CoverageKind): string[] {
  const d = x as PlanCheckAnswer;
  const errs: string[] = [];
  const want = COVERAGE[kind].map((t) => t.heading);
  if (!Array.isArray(d?.topics)) return ['"topics" must list every topic of the checklist.'];
  for (const h of want) {
    const n = d.topics.filter((t) => t?.heading === h).length;
    if (n !== 1) errs.push(`topics must have exactly one entry with heading "${h}" (found ${n}).`);
  }
  d.topics.forEach((t, i) => {
    if (!want.includes(t?.heading)) errs.push(`topics[${i}].heading "${t?.heading}" isn't on the checklist; use the headings exactly.`);
    if (!VERDICTS.has(t?.verdict)) errs.push(`topics[${i}].verdict must be complete, thin or missing.`);
    if (t?.verdict !== "complete") {
      if (typeof t?.gap !== "string" || !t.gap.trim()) errs.push(`topics[${i}] is ${t?.verdict}, so it needs a gap saying what's missing.`);
      if (t?.fill !== "onplan" && t?.fill !== "person") errs.push(`topics[${i}].fill must be onplan or person.`);
      if (t?.fill === "person" && (typeof t.question !== "string" || !t.question.trim() || typeof t.suggested !== "string" || !t.suggested.trim())) errs.push(`topics[${i}] is for the person, so it needs a question and a suggested answer.`);
    }
  });
  if (!d?.milestones || !VERDICTS.has(d.milestones.verdict)) errs.push("milestones.verdict must be complete, thin or missing.");
  else if (d.milestones.verdict !== "complete" && !d.milestones.gap?.trim()) errs.push("milestones needs a gap saying which steps lack what.");
  return errs;
}

/** The checker's answer, judged: it passes only when every topic and the milestones are complete and no section is missing. */
export function judgePlanCheck(a: PlanCheckAnswer, kind: CoverageKind, files: PlanFiles, round: number): PlanCheck {
  const structural = lintCoverage(files["SPEC.md"] ?? "", kind);
  const passed = !structural.length && a.milestones.verdict === "complete" && a.topics.every((t) => t.verdict === "complete");
  return { ...a, kind, round, hash: planHash(files), passed };
}

/** The gaps as findings, so they go into the round's items like any other blocking check. */
export function planCheckFindings(c: PlanCheck): Finding[] {
  const out: Finding[] = [];
  for (const t of c.topics) {
    if (t.verdict === "complete") continue;
    const ask = t.fill === "person" ? ` This is the person's call: ${t.question} (suggested: ${t.suggested})` : " onplan fills this in from what the plan already says.";
    out.push({ rule: "plancheck", level: "block", where: `Plan check: ${t.heading}`, text: `${t.verdict === "missing" ? "Missing" : "Too thin to build from"}: ${t.gap}${ask}` });
  }
  if (c.milestones.verdict !== "complete") out.push({ rule: "plancheck", level: "block", where: "Plan check: milestones", text: `The milestones aren't complete: ${c.milestones.gap}` });
  return out;
}

/** What the checker reads besides the plan: the checklist with what each topic must settle, and the pack's reference plan. */
export function planCheckBrief(kind: CoverageKind, referenceDir?: string): string {
  const ref = packReference(kind, referenceDir);
  return [
    `## The ${kind} checklist`,
    "",
    ...COVERAGE[kind].map((t) => `- **${t.heading}:** ${t.covers}${t.taste ? ` (a taste call: ${t.taste.toLowerCase()})` : ""}`),
    "",
    "## Milestones",
    "",
    'Every step of a web, mobile or game build has a "Done in the app" line with numbered criteria a checker can do in a browser, a Check command, and a Needs a person line that names any pick or approval the person makes (style samples, mockups, playing a build).',
    ...(ref ? ["", "## A plan judged complete, for the depth expected", "", ref] : []),
  ].join("\n");
}

export function renderPlanCheck(c: PlanCheck): string {
  const word: Record<Verdict, string> = { complete: "complete", thin: "too thin", missing: "missing" };
  return [
    "# Plan check",
    "",
    c.passed
      ? `A separate checker read this plan against the ${c.kind} checklist and found every topic complete (round ${c.round}).`
      : `A separate checker read this plan against the ${c.kind} checklist and found gaps (round ${c.round}). The plan doesn't lock until they're filled.`,
    "",
    "| Topic | Verdict | What's missing |",
    "|---|---|---|",
    ...c.topics.map((t) => `| ${t.heading} | ${word[t.verdict]} | ${(t.gap ?? "").replace(/\|/g, "/").replace(/\n/g, " ")} |`),
    `| Milestones | ${word[c.milestones.verdict]} | ${(c.milestones.gap ?? "").replace(/\|/g, "/").replace(/\n/g, " ")} |`,
    "",
  ].join("\n");
}
