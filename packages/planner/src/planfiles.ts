/** Read the parts of SPEC.md and BUILD_STEPS.md that the checks need. Format: templates/agent-files/files/*.tmpl. */

export const STEP_FIELDS = ["Goal", "Covers", "Decisions", "Files", "Interfaces", "Do", "Check", "Tests", "Safe to repeat", "Needs a person"] as const;
/** The line a step of a web, mobile or game build has on top: what must work in the running app, checked in a real browser. */
export const APP_FIELD = "Done in the app";
export type StepField = (typeof STEP_FIELDS)[number] | typeof APP_FIELD;

export interface Step {
  n: number;
  title: string;
  fields: Partial<Record<StepField, string>>;
  /** Paths in backticks on the Files line. */
  files: string[];
}

export interface PlanFiles {
  "SPEC.md": string;
  "BUILD_STEPS.md": string;
  "AGENTS.md": string;
  "DECISIONS.md": string;
}

export const PLAN_FILE_NAMES: (keyof PlanFiles)[] = ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md"];

/** Strip fenced code blocks so scans don't read examples. */
export const withoutFences = (md: string) => md.replace(/```[\s\S]*?```/g, "");

export function backticked(text: string): string[] {
  return [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim());
}

const FILE_EXTENSIONS = new Set(
  "ts tsx js jsx mjs cjs json jsonc md mdx txt html htm css scss sass less yml yaml toml lock kt kts java py pyi go rs rb php cs swift sql sh bash ps1 bat env gradle xml svg png jpg jpeg gif ico webp pdf csv tsv ini cfg conf proto graphql prisma vue svelte astro dart c h cpp hpp m mm plist pbxproj tflite onnx bin wav mp3 mp4 ipynb".split(" "),
);
/** Folders tools create; a plan names them without a step creating them. */
const GENERATED_DIRS = /^(node_modules|dist|build|out|coverage|target|\.next|\.venv|__pycache__|\.gradle)\/?$/;

/** A backticked token that looks like a path in the repo: a folder ending in "/", a dotfile, or a name with a known file extension. */
export function looksLikePath(token: string): boolean {
  if (/\s/.test(token) || token.length > 160) return false;
  if (/^(https?:|[a-z]+:\/\/)/i.test(token)) return false;
  if (/^\//.test(token)) return false; // a URL route such as /missing.html
  if (/^[<{(\[]|[()=|<>{}*,;:'"]/.test(token)) return false;
  if (/^-/.test(token)) return false;
  if (GENERATED_DIRS.test(token)) return false;
  if (/^\.[\w.-]+$/.test(token)) return true; // .gitignore, .env.example
  if (/^[\w@.\-/]+\/$/.test(token)) return true; // a folder
  const ext = /\.([A-Za-z0-9]{1,10})$/.exec(token)?.[1];
  return !!ext && FILE_EXTENSIONS.has(ext.toLowerCase()) && /^[\w@.\-/]+$/.test(token);
}

export function parseSteps(buildSteps: string): Step[] {
  const steps: Step[] = [];
  const parts = withoutFences(buildSteps).split(/^## Step\s+/m).slice(1);
  for (const part of parts) {
    const head = /^(\d+)\s*[:.]\s*(.*)$/m.exec(part);
    if (!head) continue;
    const fields: Step["fields"] = {};
    for (const line of part.split("\n").slice(1)) {
      const m = /^-\s+\*\*([^*:]+):\*\*\s*(.*)$/.exec(line.trim());
      if (m && ([...STEP_FIELDS, APP_FIELD] as readonly string[]).includes(m[1].trim())) fields[m[1].trim() as StepField] = m[2].trim();
      else if (m === null && line.startsWith("  ") && Object.keys(fields).length) {
        // continuation line of the previous field (indented sub-bullets on Interfaces)
        const last = Object.keys(fields).pop() as StepField;
        fields[last] = `${fields[last]}\n${line.trim()}`;
      }
    }
    steps.push({ n: Number(head[1]), title: head[2].trim(), fields, files: backticked(fields.Files ?? "").filter(looksLikePath) });
  }
  return steps;
}

export interface Section {
  heading: string;
  body: string;
}

export function sections(md: string): Section[] {
  const out: Section[] = [];
  const re = /^## (.+)$/gm;
  const marks = [...md.matchAll(re)];
  marks.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index ?? md.length : md.length;
    out.push({ heading: m[1].trim(), body: md.slice(start, end).trim() });
  });
  return out;
}

export function requirementIds(spec: string): string[] {
  return [...new Set([...spec.matchAll(/\*\*(R\d+)\*\*/g)].map((m) => m[1]))];
}

export function decisionIds(decisions: string): string[] {
  return [...new Set([...decisions.matchAll(/\*\*(DEC-\d+)\*\*/g)].map((m) => m[1]))];
}
