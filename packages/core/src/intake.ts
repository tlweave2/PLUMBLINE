import { INTAKE_JSON } from "./templates.js";
import { detectBuildTypes } from "./buildtypes.js";

export interface IntakeQuestion {
  id: string;
  question: string;
  default?: string;
  group: string;
}

interface RawQuestion {
  id: string;
  group: string;
  question: string;
  default?: string | null;
  only_for?: string[];
  spec_section?: string;
}
interface IntakeFile {
  groups: string[];
  common: RawQuestion[];
  types: Record<string, RawQuestion[]>;
  fullstack_extra?: RawQuestion[];
  type_overrides?: Record<string, Record<string, Partial<RawQuestion>>>;
}

const INTAKE: IntakeFile = JSON.parse(INTAKE_JSON);

const TYPE_WORDS: Record<string, string[]> = {
  web: ["web front end", "react", "next.js", "nextjs", "vue", "svelte", "static sites", "vite", "astro"],
  api: ["backend api", "server", "express", "fastify", "nest", "hono", "django", "flask", "fastapi", "net/http", "spring", "rails"],
  mobile: ["mobile", "android", "ios", "react native", "capacitor", "flutter"],
  cli: ["cli tool", "command-line", "command line", "clap", "cobra", "click", "commander"],
  library: ["library", "package"],
  game: ["game", "unity", "godot", "unreal", "phaser", "three", "pixi"],
  data_ml: ["data / ml", "machine learning", "training", "notebooks", "pipelines", "torch", "tensorflow", "sklearn", "pandas"],
  ai: ["ai agent", "llm app", "anthropic", "openai", "langchain", "mcp"],
  hardware: ["hardware", "device control", "drone", "robot", "iot", "dji", "mavlink", "ros"],
  monorepo: ["monorepo", "workspaces"],
  deploy: ["infra", "deploy", "docker", "compose", "coolify", "terraform", "ci"],
};

/** Suggest build types from a description when there is no repo yet (DEC-57). */
export function suggestTypes(description: string): string[] {
  const d = description.toLowerCase();
  if (!d.trim()) return [];
  return Object.keys(INTAKE.types).filter((t) => (TYPE_WORDS[t] ?? []).some((w) => d.includes(w)));
}

function clean(q: RawQuestion): IntakeQuestion {
  return { id: q.id, question: q.question, ...(q.default !== null && q.default !== undefined ? { default: q.default } : {}), group: q.group };
}

/** The build types intake uses: detected from the repo, else suggested from the description (DEC-57). */
export function intakeTypes(tree: string[], manifests: Record<string, string>, description: string): string[] {
  const hasRepo = tree.length > 0 || Object.keys(manifests).length > 0;
  return hasRepo ? detectBuildTypes(tree, manifests) : suggestTypes(description);
}

/** Intake questions for the detected build types, in dependency order (DEC-57). */
export function intakeQuestions(tree: string[], manifests: Record<string, string>, description: string): IntakeQuestion[] {
  const detected = intakeTypes(tree, manifests, description);
  const types = Object.keys(INTAKE.types).filter((t) => detected.includes(t));
  const out: RawQuestion[] = [];
  const overrides = INTAKE.type_overrides ?? {};
  for (const q of INTAKE.common) {
    if (q.only_for && !q.only_for.some((t) => types.includes(t))) continue;
    let merged: RawQuestion = { ...q };
    for (const t of types) {
      const o = overrides[t]?.[q.id];
      if (o) { merged = { ...merged, ...o } as RawQuestion; break; }
    }
    out.push(merged);
  }
  for (const t of types) out.push(...(INTAKE.types[t] ?? []));
  if (detected.includes("fullstack")) out.push(...(INTAKE.fullstack_extra ?? []));
  const order = new Map(INTAKE.groups.map((g, i) => [g, i]));
  return out
    .map((q, i) => ({ q, i }))
    .sort((a, b) => (order.get(a.q.group) ?? 99) - (order.get(b.q.group) ?? 99) || a.i - b.i)
    .map(({ q }) => clean(q));
}
