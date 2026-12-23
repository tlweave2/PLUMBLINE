import type { IntakeForm } from "./intake.js";
import { normaliseIntake } from "./intake.js";
import type { CatalogQuestion } from "./catalog.js";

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

/** A pre-picked answer as a decision that reads on its own, for example "Payments: no". */
export function answerText(q: RequirementQuestion, r: Recommendation): string | undefined {
  return r.value === undefined ? undefined : `${q.name}: ${word(r.value, q.labels)}`;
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
    `## Requirement questions (answer every one)\nThese come with a recommended answer. For these questions only, this replaces the rule to leave unsettled questions open: when the idea, INTENT.md, EXAMPLES.md, INTAKE.md or a stated decision settles one, answer from that; otherwise take the recommended answer, or write what "Write" asks for, and give "where": "recommended". Put them in "catalog" like the other questions. The plan must follow these answers. Mark one "open" only when the recommended answer contradicts what the person said and nothing else settles it.\n${must.map(line).join("\n")}`,
    maybe.length ? `## More requirement questions, only for plans they fit\nAnswer the ones whose condition is true for this plan, the same way. Leave the others out of "catalog".\n${maybe.map(line).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}
