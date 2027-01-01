import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { formatSnapshot } from "@onplan/core";
import { snapshotDir } from "@onplan/core/store";
import type { IntakeForm } from "./intake.js";

export interface Source {
  kind: "idea" | "repo";
  /** Absolute path of the idea file or repo folder. */
  path: string;
  /** The idea text, or the repo snapshot text. */
  text: string;
  /** For a repo: its file list (for the Files-list check and maintain mode). */
  tree: string[];
  /** For a repo with an existing plan: those files, which the import call maps into the templates. */
  existingPlan: Record<string, string>;
  buildTypes: string[];
  /** Optional intake form filled in before the idea (website form or --intake file). */
  intake?: IntakeForm;
  /** For a repo: what the person wants next, in their words (the idea box). Empty when they left it empty. */
  want?: string;
}

const PLAN_NAMES = ["SPEC.md", "BUILD_STEPS.md", "BUILD.md", "PLAN.md", "AGENTS.md", "CLAUDE.md", "PROGRESS.md", "DECISIONS.md"];
const PLAN_CAP = 90_000;
/** Most important first, so a cap cuts the least useful file. */
const PLAN_ORDER = ["BUILD_STEPS.md", "SPEC.md", "DECISIONS.md", "AGENTS.md", "CLAUDE.md", "BUILD.md", "PLAN.md", "PROGRESS.md"];

/** Build-type keys as in intake.json. Words for an idea; files and packages for a repo (build-types.md "Detect" lines). */
const TYPE_WORDS: Record<string, RegExp> = {
  cli: /\b(command[- ]line|cli\b|terminal tool)/i,
  web: /\b(web ?app|web ?page|front[- ]end|dashboard|next\.js|react|vue|svelte|sign[- ]?in page)/i,
  api: /\b(api\b|endpoint|backend|server|database|postgres|sign[- ]?in|log ?in|auth)/i,
  mobile: /\b(android|ios|iphone|mobile app|phone app)/i,
  hardware: /\b(drone|robot|device|sensor|bluetooth|serial|dji|mavlink)/i,
  ai: /\b(llm|claude|gpt|openai|anthropic|model call|ai (agent|feature)|prompt)/i,
  library: /\b(library|sdk|package for developers)/i,
  data_ml: /\b(train(ing)?|dataset|notebook|machine learning|ml model)/i,
  game: /\b(game|unity|godot)/i,
  deploy: /\b(deploy|docker|coolify|kubernetes|hosting)/i,
};

const TYPE_FILES: [string, (tree: string[], pkg: string) => boolean][] = [
  ["cli", (t, pkg) => /"bin"\s*:/.test(pkg) || t.some((p) => /^cmd\//.test(p))],
  ["web", (t, pkg) => /"(react|next|vue|svelte|vite|astro)"\s*:/.test(pkg) || t.includes("index.html")],
  ["api", (t, pkg) => /"(express|fastify|@nestjs\/core|hono|pg|@electric-sql\/pglite)"\s*:/.test(pkg) || t.some((p) => /openapi\.ya?ml$/.test(p))],
  ["mobile", (t) => t.some((p) => /(build\.gradle(\.kts)?|\.xcodeproj|Podfile|capacitor\.config|pubspec\.yaml)$/.test(p))],
  ["hardware", (t) => t.some((p) => /dji|mavlink|ros/i.test(p))],
  ["ai", (_t, pkg) => /"(@anthropic-ai\/[\w-]+|openai|langchain|ai)"\s*:/.test(pkg)],
  ["monorepo", (t, pkg) => /"workspaces"\s*:/.test(pkg) || t.includes("pnpm-workspace.yaml")],
  ["deploy", (t) => t.some((p) => /(^|\/)(Dockerfile|docker-compose\.ya?ml|fly\.toml|vercel\.json|nixpacks\.toml)$/.test(p) || /^\.github\/workflows\//.test(p))],
];

const SKIP = /(^|\/)(node_modules|\.git|dist|build|\.next|\.venv|__pycache__|coverage|\.onplan)(\/|$)/;

/** Every file in the repo, lock files included (git's list when it's a git repo). */
export function listTree(dir: string): string[] {
  try {
    return execFileSync("git", ["ls-files"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 20_000_000 })
      .split("\n")
      .filter(Boolean);
  } catch {
    const out: string[] = [];
    const walk = (d: string, rel: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (SKIP.test(r)) continue;
        if (e.isDirectory()) walk(path.join(d, e.name), r);
        else out.push(r);
        if (out.length > 5000) return;
      }
    };
    walk(dir, "");
    return out;
  }
}

export function detectFromText(text: string): string[] {
  return Object.entries(TYPE_WORDS).filter(([, re]) => re.test(text)).map(([k]) => k);
}

/** Read a repo file from a local folder, for the command-line engine. */
export function readRepoFileFromDir(dir: string): (rel: string) => string | undefined {
  return (rel) => {
    try {
      return fs.readFileSync(path.join(dir, rel), "utf8");
    } catch {
      return undefined;
    }
  };
}

/** A source from idea text with no file on disk (the website). */
export function sourceFromIdea(text: string, intake?: IntakeForm): Source {
  return { kind: "idea", path: "idea", text, tree: [], existingPlan: {}, buildTypes: detectFromText(text), ...(intake ? { intake } : {}) };
}

/** A source from a repo snapshot with no folder on disk (the website): same build-type detection as readSource. */
export function sourceFromSnapshot(tree: string[], files: Record<string, string>, existingPlan: Record<string, string> = {}): Source {
  const pkg = files["package.json"] ?? "";
  const types = new Set(TYPE_FILES.filter(([, f]) => f(tree, pkg)).map(([k]) => k));
  const spec = Object.entries(existingPlan).find(([k]) => path.basename(k) === "SPEC.md")?.[1] ?? "";
  for (const t of detectFromText(spec.slice(0, 2500))) types.add(t);
  return { kind: "repo", path: "repo", text: formatSnapshot({ tree, files, commits: [] }), tree, existingPlan, buildTypes: [...types] };
}

export async function readSource(input: string): Promise<Source> {
  const abs = path.resolve(input);
  const stat = fs.statSync(abs);
  if (stat.isFile()) {
    const text = fs.readFileSync(abs, "utf8");
    return { kind: "idea", path: abs, text, tree: [], existingPlan: {}, buildTypes: detectFromText(text) };
  }
  const snap = await snapshotDir(abs);
  const existingPlan: Record<string, string> = {};
  let used = 0;
  const planPaths = snap.tree.filter((p: string) => PLAN_NAMES.includes(path.basename(p)) && (!p.includes("/") || /^docs\/[^/]+$/.test(p)));
  planPaths.sort((a: string, b: string) => PLAN_ORDER.indexOf(path.basename(a)) - PLAN_ORDER.indexOf(path.basename(b)));
  for (const rel of planPaths) {
    const body = fs.readFileSync(path.join(abs, rel), "utf8");
    if (used + body.length > PLAN_CAP) continue;
    existingPlan[rel] = body;
    used += body.length;
  }
  const pkg = snap.files["package.json"] ?? "";
  const types = new Set(TYPE_FILES.filter(([, f]) => f(snap.tree, pkg)).map(([k]) => k));
  // Words only from the start of the spec (its purpose), so a long plan's passing mentions don't add types.
  const spec = Object.entries(existingPlan).find(([k]) => path.basename(k) === "SPEC.md")?.[1] ?? "";
  for (const t of detectFromText(spec.slice(0, 2500))) types.add(t);
  return { kind: "repo", path: abs, text: formatSnapshot(snap), tree: listTree(abs), existingPlan, buildTypes: [...types] };
}
