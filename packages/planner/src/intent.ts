/** The intent stage: is this the product the person meant? Examples they confirm, a playback they approve,
 *  traceability from every requirement back to the idea, and a preview of real outputs before the plan is done. */
import type { Finding } from "./lint.js";
import { parseSteps, requirementIds, sections, withoutFences } from "./planfiles.js";
import { renderLayoutAscii, type Screen } from "./layout.js";

export interface Playback {
  for_whom: string;
  problem: string;
  flows: string[];
  out_of_scope: string[];
  assumptions: string[];
}

export interface Example {
  id: string; // E1, E2...
  flow: string;
  kind: "normal" | "error" | "edge";
  given: string;
  then: string;
}

export interface IntentDraft {
  playback: Playback;
  examples: Example[];
}

/** Split the idea into numbered sentences S1, S2... so requirements can cite them. */
export function ideaSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

export const numbered = (sentences: string[]) => sentences.map((s, i) => `S${i + 1}: ${s}`).join("\n");

export function validateIntent(x: unknown, flowsMin = 3): string[] {
  const d = x as IntentDraft;
  const errs: string[] = [];
  const p = d?.playback;
  if (!p || typeof p.for_whom !== "string" || typeof p.problem !== "string") errs.push("playback needs for_whom and problem.");
  if (!Array.isArray(p?.flows) || !p.flows.length) errs.push("playback.flows must list the main flows.");
  if (!Array.isArray(p?.out_of_scope)) errs.push("playback.out_of_scope must be a list.");
  if (!Array.isArray(p?.assumptions) || p.assumptions.length !== 3) errs.push("playback.assumptions must list exactly the 3 biggest assumptions.");
  if (!Array.isArray(d?.examples) || !d.examples.length) errs.push("examples must be a list.");
  else {
    for (const f of p?.flows ?? []) {
      const n = d.examples.filter((e) => e.flow === f).length;
      if (n < flowsMin || n > 6) errs.push(`Flow "${f}" has ${n} examples; give 3 to 6, each with "flow" copied exactly from playback.flows.`);
    }
    d.examples.forEach((e, i) => {
      if (!e.given || !e.then) errs.push(`examples[${i}] needs given and then.`);
    });
  }
  return errs;
}

export function renderIntentAnswers(d: IntentDraft, dir: string): string {
  const p = d.playback;
  const lines = [
    "# Is this what you're building?",
    "",
    "Read the summary and the examples. Nothing is drafted until you answer.",
    "",
    "- Write ok to confirm, or write what's wrong in your own words; your words go into the plan as written.",
    "- For an example, you can also write drop, or the correct result after \"then\".",
    "",
    `Then run: npm run plan -- --apply --dir ${dir}`,
    "",
    "## P1 Here's what you're building",
    "",
    `**For:** ${p.for_whom}`,
    `**Problem it solves:** ${p.problem}`,
    "**Main flows:**",
    ...p.flows.map((f, i) => `${i + 1}. ${f}`),
    "**Not building:**",
    ...(p.out_of_scope.length ? p.out_of_scope.map((o) => `- ${o}`) : ["- Nothing named yet."]),
    "**The 3 biggest assumptions:**",
    ...p.assumptions.map((a, i) => `${i + 1}. ${a}`),
    "",
    "Answer:",
    "",
  ];
  for (const e of d.examples) {
    lines.push(`## ${e.id} (${e.kind}) ${e.flow}`, "", `Given: ${e.given}`, `Then: ${e.then}`, "", "Answer:", "");
  }
  return lines.join("\n");
}

export type IntentAnswer = { id: string; action: "ok" | "drop" | "correct"; text?: string };

export function parseIntentAnswers(md: string, d: IntentDraft): { answers: IntentAnswer[]; errors: string[] } {
  const blocks = new Map<string, string>();
  for (const part of md.split(/^## /m).slice(1)) {
    const id = /^(P1|E\d+)\b/.exec(part)?.[1];
    if (id) blocks.set(id, part);
  }
  const answers: IntentAnswer[] = [];
  const errors: string[] = [];
  for (const id of ["P1", ...d.examples.map((e) => e.id)]) {
    const v = (/^Answer:[ \t]*(.*)$/m.exec(blocks.get(id) ?? "")?.[1] ?? "").trim();
    if (!blocks.has(id)) errors.push(`${id} is missing from the file.`);
    else if (!v) errors.push(`${id}: no answer yet.`);
    else if (/^ok$/i.test(v)) answers.push({ id, action: "ok" });
    else if (/^drop$/i.test(v) && id !== "P1") answers.push({ id, action: "drop" });
    else answers.push({ id, action: "correct", text: v });
  }
  return { answers, errors };
}

/** INTENT.md and EXAMPLES.md: the person's confirmed picture of the product, the ground truth for every later step. */
export function writeIntentFiles(d: IntentDraft, answers: IntentAnswer[], sentences: string[], date: string): { intent: string; examples: string } {
  const p = d.playback;
  const pa = answers.find((a) => a.id === "P1");
  const intent = [
    "# Intent",
    "",
    `Confirmed by the person on ${date}. Every requirement, decision and step traces to a sentence of the idea (S-numbers), a confirmed example (E-numbers) or a decision (DEC-numbers).`,
    "",
    "## Summary",
    `- For: ${p.for_whom}`,
    `- Problem: ${p.problem}`,
    ...p.flows.map((f, i) => `- Flow ${i + 1}: ${f}`),
    ...p.out_of_scope.map((o) => `- Not building: ${o}`),
    ...p.assumptions.map((a) => `- Assumption: ${a}`),
    ...(pa?.action === "correct" ? ["", "## The person's corrections (these win over the summary above)", "", pa.text!] : []),
    ...(sentences.length ? ["", "## The idea, sentence by sentence", "", ...sentences.map((s, i) => `- S${i + 1}: ${s}`)] : []),
    "",
  ].join("\n");
  const kept = d.examples
    .map((e) => ({ e, a: answers.find((x) => x.id === e.id) }))
    .filter(({ a }) => a?.action !== "drop");
  const examples = [
    "# Examples",
    "",
    "Confirmed by the person. Each one is an acceptance test: some step's Tests line names its E-number, and the build is not done until it passes.",
    "",
    ...kept.flatMap(({ e, a }) => [
      `## ${e.id} (${e.kind}) ${e.flow}`,
      `- Given: ${e.given}`,
      a?.action === "correct" ? `- Then: ${a.text} (corrected by the person)` : `- Then: ${e.then}`,
      "",
    ]),
  ].join("\n");
  return { intent, examples };
}

export const exampleIds = (examplesMd: string) => [...new Set([...examplesMd.matchAll(/^## (E\d+)\b/gm)].map((m) => m[1]))];

/** Traceability: every requirement cites a source; every example is tested; no idea sentence is dropped. */
export function lintTrace(spec: string, buildSteps: string, examplesMd: string, sentenceCount: number): Finding[] {
  const out: Finding[] = [];
  const reqLines = withoutFences(spec).split("\n").filter((l) => /\*\*R\d+\*\*/.test(l));
  for (const l of reqLines) {
    const id = /\*\*(R\d+)\*\*/.exec(l)![1];
    if (!/\b(S\d+|E\d+|DEC-\d+)\b/.test(l)) out.push({ rule: "trace", level: "block", where: "SPEC.md: Requirements", text: `${id} cites no source (an idea sentence S-n, a confirmed example E-n or a decision DEC-n), so it may be invented.` });
  }
  const steps = parseSteps(buildSteps);
  const testText = steps.map((s) => `${s.fields.Tests ?? ""} ${s.fields.Check ?? ""}`).join(" ");
  for (const e of exampleIds(examplesMd)) {
    if (!new RegExp(`\\b${e}\\b`).test(testText)) out.push({ rule: "trace", level: "block", where: "EXAMPLES.md", text: `${e} is a confirmed example but no step's Tests or Check line names it as an acceptance test.` });
  }
  if (sentenceCount) {
    const cited = new Set([...withoutFences(spec).matchAll(/\bS(\d+)\b/g)].map((m) => Number(m[1])));
    const outOfScope = sections(withoutFences(spec)).find((s) => /out of scope/i.test(s.heading))?.body ?? "";
    for (let i = 1; i <= sentenceCount; i++) {
      if (!cited.has(i) && !new RegExp(`\\bS${i}\\b`).test(outOfScope)) out.push({ rule: "trace", level: "block", where: "SPEC.md", text: `Idea sentence S${i} isn't cited by any requirement or listed as out of scope, so part of the idea may have been dropped.` });
    }
  }
  if (!requirementIds(spec).length) out.push({ rule: "trace", level: "block", where: "SPEC.md", text: "No requirements found." });
  return out;
}

export interface Preview {
  previews: { example: string; output: string }[];
  screens?: Screen[];
}

export function renderPreviewAnswers(p: Preview, examplesMd: string, dir: string): string {
  const lines = [
    "# Preview: what the planned build will actually produce",
    "",
    "Each block is one confirmed example rendered with the exact output shapes the plan pins (text, JSON, screens as text). Write ok, or what's wrong in your own words. Anything that isn't ok goes back into the loop as a choice.",
    "",
    `Then run: npm run plan -- --apply --dir ${dir}`,
    "",
  ];
  for (const pr of p.previews) {
    const head = new RegExp(`^## ${pr.example}\\b.*$`, "m").exec(examplesMd)?.[0]?.replace(/^## /, "") ?? pr.example;
    lines.push(`## ${pr.example} ${head.replace(pr.example, "").trim()}`, "", "```", pr.output.trimEnd(), "```", "", "Answer:", "");
  }
  for (const sc of p.screens ?? []) {
    lines.push(`## ${sc.id} ${sc.name}`, "", `Examples: ${sc.examples.join(", ")}`, "", "```", renderLayoutAscii(sc.layout), "```", "", "Answer:", "");
  }
  return lines.join("\n");
}

export function parsePreviewAnswers(md: string, ids: string[]): { ok: string[]; wrong: { id: string; text: string }[]; errors: string[] } {
  const blocks = new Map<string, string>();
  for (const part of md.split(/^## /m).slice(1)) {
    const id = /^((?:E|SCR)\d+)\b/.exec(part)?.[1];
    if (id) blocks.set(id, part);
  }
  const ok: string[] = [];
  const wrong: { id: string; text: string }[] = [];
  const errors: string[] = [];
  for (const id of ids) {
    const v = (/^Answer:[ \t]*(.*)$/m.exec(blocks.get(id) ?? "")?.[1] ?? "").trim();
    if (!v) errors.push(`${id}: no answer yet.`);
    else if (/^ok$/i.test(v)) ok.push(id);
    else wrong.push({ id, text: v });
  }
  return { ok, wrong, errors };
}
