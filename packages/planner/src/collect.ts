import { normalise } from "./catalog.js";
import type { Finding } from "./lint.js";
import type { Step } from "./planfiles.js";
import type { Audience } from "./audience.js";

/** One outliner's reading of the plan (the shape the outline prompt asks for). */
export interface Outline {
  model?: string;
  could_build?: boolean;
  steps: {
    step: number;
    files?: string[];
    libraries?: { name: string; version?: string }[];
    data?: { table_or_file: string; fields?: string[] }[];
    routes_or_commands?: string[];
    interfaces?: { name: string; signature?: string }[];
    tests?: { file: string; asserts?: string }[];
    guesses?: { what: string; assumed?: string; for?: string }[];
  }[];
  missing?: { where?: string; question: string; for?: string }[];
  /** Whether this reading of the plan produces each confirmed example's result. */
  examples?: { id: string; satisfied: boolean; output?: string; why?: string }[];
}

/** Anything a builder would have to guess. Code decides what is an item; no model call does. */
export interface Item {
  id: string;
  source: "guess" | "missing" | "diff" | "files" | "lint" | "catalog" | "example" | "preview" | "intake" | "change";
  /** Outliner ids that raised it (for guesses, missing questions and file additions). */
  models: string[];
  step?: number;
  /** Topic hint for intake/change items (stack, hosting, users, look, data, cost, other). */
  topic?: string;
  text: string;
  /** Who the outliner says would settle it. */
  audience?: Audience;
  /** Only the person can know the answer, such as their legal name. */
  personal?: boolean;
  /** The catalog's pre-picked answer to this question. */
  recommended?: { decision: string; reason: string; value?: string };
}

export function validateOutline(o: unknown): string[] {
  const errs: string[] = [];
  const x = o as Outline;
  if (!x || typeof x !== "object") return ["The answer is not a JSON object."];
  if (!Array.isArray(x.steps)) errs.push('"steps" must be an array.');
  else
    x.steps.forEach((s: any, i) => {
      // A final check written as "F" or "Final" keeps its guesses under a step number no real step uses.
      if (typeof s?.step === "string") s.step = /^\d+$/.test(s.step) ? Number(s.step) : 1000 + i;
      if (typeof s?.step !== "number") errs.push(`steps[${i}].step must be a number.`);
    });
  if (x.missing !== undefined && !Array.isArray(x.missing)) errs.push('"missing" must be an array.');
  return errs;
}

const sig = (s = "") => s.replace(/\b(export|async|function|declare|public)\b/g, "").replace(/[\s;]+/g, "");
const ifName = (s: string) => {
  const words = s.trim().split(/\s+/);
  return (words[words.length - 1] ?? s).replace(/[()]/g, "").replace(/^.*[\\/]/, "").toLowerCase();
};
const audience = (x: string | undefined) => (x === "user" || x === "builder" ? { audience: x as Audience } : {});
const norm = (s: string) => s.trim().replace(/\s+/g, " ");

export interface CollectInput {
  outlines: Record<string, Outline>;
  planSteps: Step[];
  repoTree: string[];
  lint: Finding[];
  /** Normalised texts the person dismissed earlier as not a choice. */
  dismissed: string[];
}

export function collectItems(input: CollectInput): { items: Item[]; dismissedHits: number } {
  const raw: Omit<Item, "id">[] = [];
  const add = (i: Omit<Item, "id">) => raw.push(i);
  const ids = Object.keys(input.outlines).sort();

  for (const id of ids) {
    const o = input.outlines[id];
    for (const s of o.steps ?? []) {
      for (const g of s.guesses ?? []) add({ source: "guess", models: [id], step: s.step, text: `${norm(g.what)}${g.assumed ? ` (assumed: ${norm(g.assumed)})` : ""}`, ...audience(g.for) });
    }
    for (const m of o.missing ?? []) add({ source: "missing", models: [id], step: stepFrom(m.where), text: `${m.where ? `${norm(m.where)}: ` : ""}${norm(m.question)}`, ...audience(m.for) });
  }

  // Confirmed examples a reading of the plan wouldn't satisfy, or that the readers disagree on.
  const exIds = [...new Set(ids.flatMap((id) => (input.outlines[id].examples ?? []).map((e) => e.id)))];
  for (const ex of exIds) {
    const per = ids.map((id) => ({ id, e: (input.outlines[id].examples ?? []).find((x) => x.id === ex) }));
    for (const { id, e } of per) {
      if (e && e.satisfied === false) add({ source: "example", models: [id], text: `${ex} wouldn't come out as confirmed: ${norm(e.why ?? "no reason given")}${e.output ? ` (would produce: ${norm(e.output).slice(0, 300)})` : ""}` });
    }
    const answered = per.filter((p) => p.e);
    if (answered.length >= 2 && new Set(answered.map((p) => p.e!.satisfied)).size > 1) {
      add({ source: "diff", models: ids, text: `${ex}: ${answered.map((p) => `${p.id} says ${p.e!.satisfied ? "satisfied" : "not satisfied"}`).join(", ")}.` });
    }
  }

  // Files an outliner would touch that the plan's Files lines don't list.
  const known = new Set(input.repoTree);
  const planFilesUpTo = (n: number) => new Set(input.planSteps.filter((st) => st.n <= n).flatMap((st) => st.files.map((f) => f.replace(/\/$/, ""))));
  for (const id of ids) {
    for (const s of input.outlines[id].steps ?? []) {
      const listed = planFilesUpTo(s.step);
      const thisStep = new Set(input.planSteps.find((st) => st.n === s.step)?.files.map((f) => f.replace(/\/$/, "")) ?? []);
      for (const f of s.files ?? []) {
        const p = f.replace(/\/$/, "");
        const covered = thisStep.has(p) || [...thisStep].some((d) => p.startsWith(`${d}/`));
        if (!covered) add({ source: "files", models: [id], step: s.step, text: `Step ${s.step}: \`${p}\` would be ${listed.has(p) || known.has(p) ? "changed" : "created"} but isn't on this step's Files line.` });
      }
    }
  }

  // Differences between outliners, field by field.
  if (ids.length >= 2) {
    const stepNums = [...new Set(ids.flatMap((id) => input.outlines[id].steps.map((s) => s.step)))].sort((a, b) => a - b);
    for (const n of stepNums) {
      const per = ids.map((id) => ({ id, s: input.outlines[id].steps.find((x) => x.step === n) }));
      const absent = per.filter((p) => !p.s).map((p) => p.id);
      if (absent.length) add({ source: "diff", models: ids, step: n, text: `Step ${n}: ${absent.join(", ")} didn't outline this step; the others did.` });
      const present = per.filter((p) => p.s) as { id: string; s: Outline["steps"][number] }[];
      if (present.length < 2) continue;
      diffSets(add, n, "files", present.map((p) => [p.id, (p.s.files ?? []).map((f) => f.replace(/\/$/, ""))]));
      diffSets(add, n, "commands or routes", present.map((p) => [p.id, (p.s.routes_or_commands ?? []).map(norm)]));
      diffMaps(add, n, "library", present.map((p) => [p.id, Object.fromEntries((p.s.libraries ?? []).filter((l) => l.version !== "none").map((l) => [l.name.toLowerCase(), l.version ?? ""]))]));
      diffMaps(add, n, "interface", present.map((p) => [p.id, Object.fromEntries((p.s.interfaces ?? []).map((i) => [ifName(i.name), sig(i.signature)]))]));
      diffMaps(add, n, "data shape", present.map((p) => [p.id, Object.fromEntries((p.s.data ?? []).map((d) => [d.table_or_file.toLowerCase(), (d.fields ?? []).map((f) => f.replace(/\s+/g, "")).sort().join(",")]))]));
    }
  }

  for (const f of input.lint) add({ source: "lint", models: [], step: f.step, text: `${f.where}: ${f.text}` });

  // Merge exact repeats; drop what the person dismissed before.
  const dismissed = new Set(input.dismissed);
  const merged = new Map<string, Omit<Item, "id">>();
  let dismissedHits = 0;
  for (const r of raw) {
    const key = `${r.source}|${r.step ?? ""}|${normalise(r.text)}`;
    if (dismissed.has(normalise(r.text))) {
      dismissedHits++;
      continue;
    }
    const prev = merged.get(key);
    if (prev) {
      prev.models = [...new Set([...prev.models, ...r.models])];
      if (r.audience === "user") prev.audience = "user";
    }
    else merged.set(key, { ...r, models: [...r.models] });
  }
  const items = [...merged.values()].map((r, i) => ({ id: `I${i + 1}`, ...r }));
  return { items, dismissedHits };
}

function stepFrom(where?: string): number | undefined {
  const m = /step\s+(\d+)/i.exec(where ?? "");
  return m ? Number(m[1]) : undefined;
}

function diffSets(add: (i: Omit<Item, "id">) => void, n: number, what: string, sets: [string, string[]][]) {
  const all = new Set(sets.flatMap(([, s]) => s));
  for (const v of all) {
    const has = sets.filter(([, s]) => s.includes(v)).map(([id]) => id);
    if (has.length !== sets.length) {
      const lacks = sets.filter(([, s]) => !s.includes(v)).map(([id]) => id);
      add({ source: "diff", models: sets.map(([id]) => id), step: n, text: `Step ${n} ${what}: ${has.join(", ")} would have \`${v}\`; ${lacks.join(", ")} wouldn't.` });
    }
  }
}

function diffMaps(add: (i: Omit<Item, "id">) => void, n: number, what: string, maps: [string, Record<string, string>][]) {
  const keys = new Set(maps.flatMap(([, m]) => Object.keys(m)));
  for (const k of keys) {
    const vals = maps.map(([id, m]) => [id, k in m ? m[k] : undefined] as const);
    const missing = vals.filter(([, v]) => v === undefined).map(([id]) => id);
    if (missing.length) {
      add({ source: "diff", models: maps.map(([id]) => id), step: n, text: `Step ${n} ${what} \`${k}\`: ${vals.filter(([, v]) => v !== undefined).map(([id]) => id).join(", ")} would have it; ${missing.join(", ")} wouldn't.` });
      continue;
    }
    const distinct = new Set(vals.map(([, v]) => v));
    if (distinct.size > 1) add({ source: "diff", models: maps.map(([id]) => id), step: n, text: `Step ${n} ${what} \`${k}\` differs: ${vals.map(([id, v]) => `${id} "${v}"`).join(" vs ")}.` });
  }
}
