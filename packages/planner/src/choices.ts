import type { Item } from "./collect.js";
import { normalise } from "./catalog.js";
import { isBuilderText, isPersonsOwn, itemAudience, type Audience } from "./audience.js";
import { decisionIds } from "./planfiles.js";

export type ChoiceKind = "person" | "default" | "find_out" | "answered_by_plan" | "not_a_choice";
export const CHOICE_KINDS: ChoiceKind[] = ["person", "default", "find_out", "answered_by_plan", "not_a_choice"];
export type ChoiceTopic = "stack" | "hosting" | "users" | "look" | "data" | "security" | "cost" | "other";
export const CHOICE_TOPICS: ChoiceTopic[] = ["stack", "hosting", "users", "look", "data", "security", "cost", "other"];
/** Topics whose defaults are never silently accepted: the person must accept or edit them. */
export const SENSITIVE_TOPICS: ChoiceTopic[] = ["stack", "hosting", "users", "look", "cost"];

export interface Choice {
  id: string;
  item_ids: string[];
  question: string;
  steps: number[];
  kind: ChoiceKind;
  /** What the choice is about; older runs without one parse as "other". */
  topic?: ChoiceTopic;
  /** Who settles it: the person, or onplan. Runs from before this was asked have none, which means the person. */
  audience?: Audience;
  /** The choice written so nothing is left to pick (default, find_out, answered_by_plan). */
  proposed_decision?: string;
  find_out_where?: string;
  options?: { label: string; decision: string; changes: string }[];
  recommended?: number;
  reason: string;
}

export function validateChoices(x: unknown, items: Item[]): { choices: Choice[]; errors: string[] } {
  const errors: string[] = [];
  const raw = (x as { choices?: unknown })?.choices;
  if (!Array.isArray(raw)) return { choices: [], errors: ['The answer needs a "choices" array.'] };
  const choices: Choice[] = [];
  raw.forEach((c: any, i: number) => {
    const where = `choices[${i}]`;
    if (!CHOICE_KINDS.includes(c?.kind)) errors.push(`${where}.kind must be one of ${CHOICE_KINDS.join(", ")}.`);
    if (typeof c?.question !== "string" || !c.question.trim()) errors.push(`${where}.question is missing.`);
    if (!Array.isArray(c?.item_ids) || !c.item_ids.length) errors.push(`${where}.item_ids must list the items it covers.`);
    if (c?.kind === "person") {
      if (!Array.isArray(c.options) || c.options.length < 2 || c.options.length > 3) errors.push(`${where} is a person choice and needs 2 or 3 options.`);
      if (typeof c.recommended !== "number" || c.recommended < 0 || c.recommended >= (c.options?.length ?? 0)) errors.push(`${where}.recommended must be an option index.`);
    } else if (c?.kind && c.kind !== "not_a_choice" && !(typeof c.proposed_decision === "string" && c.proposed_decision.trim())) {
      errors.push(`${where} needs proposed_decision for kind ${c.kind}.`);
    }
    const topic: ChoiceTopic = (CHOICE_TOPICS as string[]).includes(c?.topic) ? c.topic : "other";
    choices.push({ ...c, topic, id: `C${i + 1}`, steps: Array.isArray(c?.steps) ? c.steps : [], reason: c?.reason ?? "" });
  });
  const covered = new Set(choices.flatMap((c) => c.item_ids ?? []));
  const missing = items.filter((it) => !covered.has(it.id)).map((it) => it.id);
  if (missing.length) errors.push(`Every item must be in some choice's item_ids. Not covered: ${missing.join(", ")}.`);
  return { choices, errors };
}

/** Items the sorter still left out after its retry each become a person choice the person writes in words. */
export function coverLeftovers(choices: Choice[], items: Item[]): Choice[] {
  const covered = new Set(choices.flatMap((c) => c.item_ids ?? []));
  const out = [...choices];
  for (const it of items.filter((i) => !covered.has(i.id))) {
    out.push({ id: `C${out.length + 1}`, item_ids: [it.id], question: it.text, steps: it.step ? [it.step] : [], kind: "person", options: [], reason: "The sorter didn't place this item; write the decision in your own words." });
  }
  return out;
}

/**
 * A choice made only of catalog questions takes the catalog's pre-picked answer: as the proposal, or, when the sorter
 * says a person should decide, as the option that is already selected.
 */
export function withRecommended(c: Choice, covered: Item[]): Choice {
  if (!covered.length || !covered.every((i) => i.recommended) || !["person", "default", "find_out"].includes(c.kind)) return c;
  const decision = covered.map((i) => i.recommended!.decision).join("; ");
  const reason = covered.map((i) => i.recommended!.reason).join(" ");
  if (c.kind !== "person") return { ...c, kind: "default", proposed_decision: decision, reason };
  const options = c.options ?? [];
  const answer = normalise(decision.replace(/^[^:]*:/, ""));
  const value = covered.length === 1 && covered[0].recommended!.value ? normalise(covered[0].recommended!.value) : answer;
  const same = options.findIndex((o) => [answer, value].includes(normalise(o.label)) || normalise(o.decision) === answer || normalise(o.decision) === normalise(decision));
  if (same >= 0) return { ...c, recommended: same, reason };
  return { ...c, options: [{ label: "Recommended", decision, changes: "" }, ...options], recommended: 0, reason };
}

/** Whose question this is. What the person said is theirs; a building detail is onplan's even when the sorter says otherwise. */
export function choiceAudience(c: Choice, covered: Item[]): Audience {
  if (covered.some(isPersonsOwn)) return "user";
  if (isBuilderText(c.question)) return "builder";
  if (c.audience === "user" || c.audience === "builder") return c.audience;
  return covered.length && covered.every((i) => itemAudience(i) === "builder") ? "builder" : "user";
}

/** Still needs an answer, as opposed to one the plan already settles. */
export const isOpen = (c: Choice) => c.kind === "person" || c.kind === "default" || c.kind === "find_out";

export type Answer =
  | { choiceId: string; action: "option"; option: number }
  | { choiceId: string; action: "accept" }
  | { choiceId: string; action: "dismiss" }
  | { choiceId: string; action: "custom"; text: string };

const HEADER = (round: number, dir: string) => `# Choices for round ${round}

Fill in every "Answer:" line, then run:

    npm run plan -- --apply --dir ${dir}

- Person choices: write the option number, or your own decision in a sentence.
- A pre-filled "accept" takes the proposed decision. Write your own sentence instead to change it.
- "dismiss" means it isn't a real choice; the same guess won't come back.
- Nothing is decided until you run --apply. The tool never picks for you.
`;

export function renderAnswers(round: number, dir: string, choices: Choice[], items: Item[]): string {
  const byId = new Map(items.map((i) => [i.id, i]));
  const order: ChoiceKind[] = ["person", "find_out", "default", "answered_by_plan", "not_a_choice"];
  const sorted = [...choices].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const parts = [HEADER(round, dir)];
  for (const c of sorted) {
    const its = (c.item_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Item[];
    const raised = its.map((i) => `${i.source}${i.models.length ? ` (${i.models.join(", ")})` : ""}: ${i.text}`);
    const lines = [`## ${c.id} [${c.kind}] ${c.question}`, ""];
    if (c.steps.length) lines.push(`Steps: ${c.steps.join(", ")}`);
    lines.push("Raised by:", ...raised.map((r) => `- ${r}`), "");
    if (c.kind === "person" && c.options?.length) {
      c.options.forEach((o, i) => lines.push(`${i + 1}. **${o.label}:** ${o.decision} Changes: ${o.changes}`));
      if (typeof c.recommended === "number") lines.push("", `Recommended: ${c.recommended + 1}. ${c.reason}`);
      lines.push("", "Answer:");
    } else if (c.kind === "person") {
      lines.push(c.reason, "", "Answer:");
    } else if (c.kind === "not_a_choice") {
      lines.push(`Why it isn't a choice: ${c.reason}`, "", "Answer: dismiss");
    } else {
      lines.push(`Proposed: ${c.proposed_decision}`);
      if (c.kind === "find_out" && c.find_out_where) lines.push(`Where to find out: ${c.find_out_where}`);
      if (c.reason) lines.push(`Why: ${c.reason}`);
      const sensitive = SENSITIVE_TOPICS.includes(c.topic ?? "other");
      lines.push("", sensitive ? "Answer:" : "Answer: accept");
    }
    parts.push(lines.join("\n"));
  }
  return parts.join("\n\n") + "\n";
}

export function parseAnswers(md: string, choices: Choice[]): { answers: Answer[]; errors: string[] } {
  const errors: string[] = [];
  const answers: Answer[] = [];
  const blocks = new Map<string, string>();
  for (const part of md.split(/^## /m).slice(1)) {
    const id = /^(C\d+)\b/.exec(part)?.[1];
    if (id) blocks.set(id, part);
  }
  for (const c of choices) {
    const block = blocks.get(c.id);
    if (!block) {
      errors.push(`${c.id} is missing from the answers file.`);
      continue;
    }
    const value = (/^Answer:[ \t]*(.*)$/m.exec(block)?.[1] ?? "").trim();
    if (!value) {
      errors.push(`${c.id}: no answer yet (${c.question})`);
      continue;
    }
    const lower = value.toLowerCase();
    if (lower === "accept") {
      if (c.kind === "person") errors.push(`${c.id} is a person choice: write an option number or your own decision.`);
      else answers.push({ choiceId: c.id, action: "accept" });
    } else if (lower === "dismiss") {
      answers.push({ choiceId: c.id, action: "dismiss" });
    } else if (/^\d+$/.test(value)) {
      const n = Number(value) - 1;
      if (c.kind !== "person" || !c.options?.[n]) errors.push(`${c.id}: option ${value} doesn't exist.`);
      else answers.push({ choiceId: c.id, action: "option", option: n });
    } else {
      answers.push({ choiceId: c.id, action: "custom", text: value });
    }
  }
  return { answers, errors };
}

export interface Resolution {
  /** New DEC entries, written by code. */
  decisions: { id: string; text: string; why: string; steps: number[]; choiceId: string }[];
  /** Places where the plan already says it but outliners still guessed: the reviser rewords these. */
  clarifications: { text: string; steps: number[]; choiceId: string }[];
  /** Normalised item texts the person dismissed. */
  dismissedItemIds: string[];
}

export function resolve(choices: Choice[], answers: Answer[], existingDecisions: string): Resolution {
  const used = decisionIds(existingDecisions).map((d) => Number(d.slice(4)));
  let next = (used.length ? Math.max(...used) : 0) + 1;
  const out: Resolution = { decisions: [], clarifications: [], dismissedItemIds: [] };
  for (const a of answers) {
    const c = choices.find((x) => x.id === a.choiceId)!;
    const id = () => `DEC-${String(next++).padStart(2, "0")}`;
    if (a.action === "dismiss") out.dismissedItemIds.push(...c.item_ids);
    else if (a.action === "custom") {
      if (c.kind === "answered_by_plan") out.clarifications.push({ text: a.text, steps: c.steps, choiceId: c.id });
      else out.decisions.push({ id: id(), text: a.text, why: "The person's own decision.", steps: c.steps, choiceId: c.id });
    } else if (a.action === "option") {
      const o = c.options![a.option];
      out.decisions.push({ id: id(), text: o.decision, why: `The person picked "${o.label}"${a.option === c.recommended ? " (the recommended option)" : ""}. ${o.changes}`.trim(), steps: c.steps, choiceId: c.id });
    } else if (c.kind === "answered_by_plan") {
      out.clarifications.push({ text: c.proposed_decision!, steps: c.steps, choiceId: c.id });
    } else if (c.kind === "find_out") {
      out.decisions.push({ id: id(), text: `Before building step ${c.steps.join(", ") || "1"}, find out: ${c.proposed_decision}${c.find_out_where ? ` Look in: ${c.find_out_where}.` : ""} Record what was used in PROGRESS.md and in this decision's step.`, why: c.reason || "A fact to look up, not a choice.", steps: c.steps, choiceId: c.id });
    } else {
      out.decisions.push({ id: id(), text: c.proposed_decision!, why: `${c.reason || "A safe default."} Accepted by the person.`, steps: c.steps, choiceId: c.id });
    }
  }
  return out;
}

/** What onplan decides by itself: its best pick on every building detail, written as decisions. */
export function resolveBuilder(choices: Choice[], items: Item[], existingDecisions: string): Resolution {
  const used = decisionIds(existingDecisions).map((d) => Number(d.slice(4)));
  let next = (used.length ? Math.max(...used) : 0) + 1;
  const out: Resolution = { decisions: [], clarifications: [], dismissedItemIds: [] };
  for (const c of choices) {
    const pick = c.kind === "person" ? c.options?.[c.recommended ?? 0]?.decision : c.proposed_decision;
    if (c.kind === "not_a_choice") out.dismissedItemIds.push(...c.item_ids);
    else if (c.kind === "answered_by_plan" && pick) out.clarifications.push({ text: pick, steps: c.steps, choiceId: c.id });
    else {
      const assumed = c.item_ids.map((id) => /\(assumed: (.+)\)$/.exec(items.find((i) => i.id === id)?.text ?? "")?.[1]).find(Boolean);
      const text = pick ?? (assumed ? `${c.question.replace(/ \(assumed: .+\)$/, "").replace(/[.?:]$/, "")}: ${assumed}` : undefined);
      // Nothing was picked for it (the sorter left it out): the reviser settles it from the plan.
      if (!text) out.clarifications.push({ text: `Settle this in the simplest way that fits the plan: ${c.question}`, steps: c.steps, choiceId: c.id });
      else out.decisions.push({ id: `DEC-${String(next++).padStart(2, "0")}`, text: `${c.kind === "find_out" ? `Before building step ${c.steps.join(", ") || "1"}, find out: ` : ""}${text}${c.kind === "find_out" && c.find_out_where ? ` Look in: ${c.find_out_where}.` : ""}`, why: `${c.reason || "The simplest choice that fits the plan."} Decided by onplan.`, steps: c.steps, choiceId: c.id });
    }
  }
  return out;
}

export function appendDecisions(decisionsMd: string, round: number, date: string, r: Resolution): string {
  if (!r.decisions.length) return decisionsMd;
  const lines = r.decisions.map((d) => `- **${d.id}** ${d.text.trim()} Why: ${d.why.trim()}${d.steps.length ? ` Steps: ${d.steps.join(", ")}.` : ""}`);
  return `${decisionsMd.trimEnd()}\n\n## Decided in round ${round} (${date})\n\n${lines.join("\n")}\n`;
}
