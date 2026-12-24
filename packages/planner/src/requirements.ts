import type { IntakeForm } from "./intake.js";
import { normaliseIntake } from "./intake.js";
import type { CatalogQuestion } from "./catalog.js";
import { readable } from "./labels.js";

/**
 * Questions from the requirements catalog (catalog/, loaded into Postgres), each with a pre-picked answer.
 * The planner asks them on top of the gap catalog file's own questions.
 */
export interface Recommendation {
  /** A condition in the catalog's grammar (catalog/FORMAT.md). None: always. */
  when?: string;
  /** The answer itself. */
  value?: unknown;
  /** What the drafter should write, from the idea. */
  draft?: string;
  reason: string;
}

export interface RequirementQuestion extends CatalogQuestion {
  name: string;
  guidance?: string;
  /** The kind of thing it is about: product, area_hosting, feature... */
  nodeType: string;
  appliesWhen: string;
  labels?: Record<string, string>;
  recommended: Recommendation[];
}

export interface Requirements {
  version: string;
  questions: RequirementQuestion[];
}

/** What the planner knows before the draft, by catalog path. A path that isn't here is unknown. */
export type Facts = Record<string, unknown>;

const PLATFORMS: Record<string, string[]> = { web: ["web"], mobile: ["ios", "android"], cli: ["cli"], api: ["api_only"] };

export function factsFrom(buildTypes: string[]): Facts {
  const facts: Facts = {};
  const platforms = buildTypes.flatMap((t) => PLATFORMS[t] ?? []);
  if (platforms.length) facts["product.platforms"] = platforms;
  if (buildTypes.length) facts["product.is_game"] = buildTypes.includes("game");
  return facts;
}

type Tri = boolean | undefined;
const and = (a: Tri, b: Tri): Tri => (a === false || b === false ? false : a === undefined || b === undefined ? undefined : true);
const not = (a: Tri): Tri => (a === undefined ? undefined : !a);

/** True, false, or undefined when the condition can't be read or needs something the planner doesn't know. */
export function evaluate(condition: string, facts: Facts): Tri {
  try {
    return read(condition, facts);
  } catch {
    return undefined;
  }
}

/** Whether a condition follows the catalog's grammar. */
export function canRead(condition: string): boolean {
  try {
    read(condition, {});
    return true;
  } catch {
    return false;
  }
}

function read(condition: string, facts: Facts): Tri {
  const tokens = condition.match(/'[^']*'|[A-Za-z_][\w.]*|-?\d+(?:\.\d+)?|!=|<=|>=|[=<>()[\],]|\S/g) ?? [];
  let i = 0;
  const next = () => tokens[i++];
  const take = (t: string) => (tokens[i] === t ? (i++, true) : false);
  const need = (t: string) => { if (!take(t)) throw new Error(`expected ${t}`); };
  const literal = (): unknown => {
    const t = next();
    if (t === "true" || t === "false") return t === "true";
    if (t?.startsWith("'") && t.endsWith("'") && t.length > 1) return t.slice(1, -1);
    if (t && /^-?\d/.test(t)) return Number(t);
    throw new Error(`not a value: ${t}`);
  };
  const compare = (path: string, op: string, v: unknown): Tri => {
    const have = facts[path];
    if (have === undefined) return undefined;
    const all = Array.isArray(have) ? have : [have];
    if (op === "=" || op === "has" || op === "contains") return all.includes(v);
    if (op === "in") return (v as unknown[]).some((x) => all.includes(x));
    if (op === "!=") return !all.includes(v);
    const [a, b] = [Number(have), Number(v)];
    return op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : a >= b;
  };
  const term = (): Tri => {
    if (take("not")) return not(term());
    if (take("exists")) return term();
    if (take("(")) { const v = or(); need(")"); return v; }
    if (take("always")) return true;
    const path = next();
    if (path === "filled") { need("("); const p = next(); need(")"); return p && facts[p] !== undefined ? true : undefined; }
    if (!path || !/^[a-z_][\w.]*$/i.test(path)) throw new Error(`not a path: ${path}`);
    if (take("filled")) return facts[path] !== undefined ? true : undefined;
    if (take("in")) {
      need("[");
      const list = [literal()];
      while (take(",")) list.push(literal());
      need("]");
      return compare(path, "in", list);
    }
    if (/^(=|!=|<=?|>=?|has|contains)$/.test(tokens[i] ?? "")) return compare(path, next()!, literal());
    return facts[path] === undefined ? undefined : !!facts[path];
  };
  const both = (): Tri => { let v = term(); while (take("and")) v = and(v, term()); return v; };
  function or(): Tri { let v = both(); while (take("or")) v = not(and(not(v), not(both()))); return v; }
  const v = or();
  if (i !== tokens.length) throw new Error(`left over: ${tokens[i]}`);
  return v;
}

/** The first entry whose condition holds. A condition that can't be settled means the last entry, the catalog's fallback. */
export function pickRecommended(q: RequirementQuestion, facts: Facts): Recommendation | undefined {
  if (facts[q.id] !== undefined) return { value: facts[q.id], reason: "This is what the idea describes." };
  for (const r of q.recommended) {
    const holds = r.when ? evaluate(r.when, facts) : true;
    if (holds) return r;
    if (holds === undefined) break;
  }
  return q.recommended.at(-1);
}

/** Whether a question applies: true, false, or undefined when only the plan's content can say. */
export function applies(q: RequirementQuestion, facts: Facts): Tri {
  const singleton = q.nodeType === "product" || q.nodeType.startsWith("area_");
  const v = evaluate(q.appliesWhen, facts);
  return v === true && !singleton ? undefined : v;
}

const word = (v: unknown, labels?: Record<string, string>): string =>
  Array.isArray(v) ? v.map((x) => word(x, labels)).join(", ")
  : typeof v === "boolean" ? (v ? "yes" : "no")
  : typeof v === "string" ? labels?.[v] ?? (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(v) ? v.replace(/_/g, " ") : v)
  : typeof v === "object" && v ? JSON.stringify(v) : String(v);

/** A pre-picked answer as a decision that reads on its own, for example "Paid product: Free, with no payments". */
export function answerText(q: RequirementQuestion, r: Recommendation): string | undefined {
  return r.value === undefined ? undefined : `${q.name}: ${readable(codes(r.value), q)}`;
}

const codes = (v: unknown): string => (Array.isArray(v) ? v.map(codes).join(", ") : typeof v === "object" && v ? JSON.stringify(v) : String(v));

/** The pre-picked answer the way the drafter is shown it. */
export const rawAnswer = (q: RequirementQuestion, r: Recommendation) => (r.value === undefined ? undefined : word(r.value, q.labels));

/** A drafted answer in words a person reads. */
export function shownAnswer(q: RequirementQuestion, answer: string, pick?: Recommendation): string {
  const same = pick && rawAnswer(q, pick)?.toLowerCase() === answer.trim().replace(/\.$/, "").toLowerCase();
  // Free text, such as the product's name, stays exactly as written.
  if (pick?.value === undefined && !q.labels && !/^\s*\{/.test(answer)) return answer;
  return readable(same ? codes(pick!.value) : answer, q);
}

/** Catalog questions that ask the same thing as an intake field, by the topic of the intake question. */
export const ASKED_AT_INTAKE: Record<string, string> = { cost: "product.budget_constraints", hosting: "area_hosting.provider", look: "product.brand_visual_style" };
/** Questions whose answer is a monthly or total amount the person can spend. */
export const isBudgetQuestion = (id: string) => id === "product.budget_constraints" || /cost_budget|monthly_budget/.test(id);

const amounts = (s: string) => [...s.matchAll(/(?:[$€£]|\b(?:USD|EUR|GBP)\s?)\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?(?:USD|EUR|GBP|dollars|euros|pounds)\b/gi)].map((m) => Number((m[1] ?? m[2]).replace(/,/g, "")));
/** The most a decision about cost allows, when it names an amount or says free. */
export function budgetIn(decision: string): number | undefined {
  const all = amounts(decision);
  if (all.length) return Math.max(...all);
  return /\b(free|no budget|nothing|zero)\b/i.test(decision) ? 0 : undefined;
}

export interface DraftAnswer {
  id: string;
  status: string;
  answer?: string;
  where?: string;
  question?: string;
  reason?: string;
}

/** Once the person has picked a budget, no assumption may name a bigger one. */
export function fitBudget(list: DraftAnswer[], decision: string): DraftAnswer[] {
  const limit = budgetIn(decision);
  return list.map((c) => {
    if (isBudgetQuestion(c.id)) return { ...c, status: "answered", answer: decision, where: "picked by the person", reason: undefined };
    const over = limit !== undefined && /^recommended/i.test(c.where ?? "") && amounts(c.answer ?? "").some((n) => n > limit);
    return over ? { ...c, status: "open", where: "costs more than the picked budget" } : c;
  });
}

/** Catalog answers the person already gave at intake. */
export function intakeRequirementAnswers(form: IntakeForm): Record<string, string> {
  const f = normaliseIntake(form);
  const said = (s: string) => (/^\s*(you choose\.?)?\s*$/i.test(s) ? "" : s.replace(/\s+/g, " ").trim());
  const out: Record<string, string> = {};
  const budget = [said(f.budget.hostingPerMonth) && `hosting ${said(f.budget.hostingPerMonth)} a month`, said(f.budget.aiPerMonth) && `AI ${said(f.budget.aiPerMonth)} a month`].filter(Boolean).join(", ");
  if (budget) out["product.budget_constraints"] = budget;
  if (said(f.hosting)) out["area_hosting.provider"] = said(f.hosting);
  if (said(f.look.references)) out["product.brand_visual_style"] = said(f.look.references);
  return out;
}

export interface AskedRequirement {
  q: RequirementQuestion;
  pick?: Recommendation;
  /** False: only the drafter can tell whether it applies, so it may leave it out. */
  required: boolean;
}

export function requirementsToAsk(r: Requirements, facts: Facts): AskedRequirement[] {
  return r.questions
    .map((q) => ({ q, a: applies(q, facts) }))
    .filter(({ a }) => a !== false)
    .map(({ q, a }) => ({ q, pick: pickRecommended(q, facts), required: a === true }));
}

function line({ q, pick, required }: AskedRequirement): string {
  const rec = pick?.value !== undefined ? ` Recommended: ${word(pick.value, q.labels)}.` : pick?.draft ? ` Write: ${pick.draft}.` : "";
  const when = required ? "" : ` Only if: ${q.appliesWhen === "always" ? `the plan has a ${q.nodeType.replace(/_/g, " ")}` : q.appliesWhen}.`;
  return `- ${q.id}: ${q.question}${required && q.guidance ? ` (${q.guidance})` : ""}${rec}${when}`;
}

/** The drafter's section for these questions. */
export function renderRequirements(asked: AskedRequirement[]): string {
  const must = asked.filter((a) => a.required);
  const maybe = asked.filter((a) => !a.required);
  return [
    `## Requirement questions (answer every one)\nThese come with a recommended answer. For these questions only, this replaces the rule to leave unsettled questions open: when the idea, INTENT.md, EXAMPLES.md, INTAKE.md or a stated decision settles one, answer from that; otherwise take the recommended answer, or write what "Write" asks for, and give "where": "recommended". Put them in "catalog" like the other questions. The plan must follow these answers. Mark one "open" only when the recommended answer contradicts what the person said and nothing else settles it, or when it needs a fact only the person knows, such as their legal name. Never write a placeholder such as "answer" or "string", and never guess a person's or company's name. Money amounts must fit the person's budget.\n${must.map(line).join("\n")}`,
    maybe.length ? `## More requirement questions, only for plans they fit\nAnswer the ones whose condition is true for this plan, the same way. Leave the others out of "catalog".\n${maybe.map(line).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}
