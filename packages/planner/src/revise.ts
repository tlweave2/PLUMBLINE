/** Revise answers are patches to sections, not whole files, so a plan the size of the drone app's still fits in one answer. */
import { PlanFiles } from "./planfiles.js";

export const REVISE_FILES = ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md"] as const;
export type ReviseFile = (typeof REVISE_FILES)[number];

export interface RevisePatch {
  file: ReviseFile;
  /** Heading text without the leading "## " (for example "Exact strings" or "Step 3: Title"). Replaces that section's body. */
  section?: string;
  /** Exact text from the file that occurs once. Replaces it. */
  find?: string;
  replace: string;
}

export interface ReviseAnswer {
  patches?: RevisePatch[];
  changes?: unknown[];
  /** Older prompt versions (revise.v2 and earlier) returned whole files. Still accepted so old runs finish. */
  spec_md?: string;
  build_steps_md?: string;
  agents_md?: string;
}

export interface ApplyResult {
  files: PlanFiles;
  errors: string[];
  /** "patches" for the current answer shape, "files" for a whole-file answer from an older prompt. */
  kind: "patches" | "files";
  applied: number;
}

const isReviseFile = (f: unknown): f is ReviseFile => typeof f === "string" && (REVISE_FILES as readonly string[]).includes(f);

/** Find a "## Heading" section: its heading line and body. Steps can be named "Step N" or "Step N: title". */
function findSection(text: string, section: string): { start: number; bodyStart: number; bodyEnd: number } | undefined {
  const want = section.trim().replace(/^##\s+/, "");
  const wantLower = want.toLowerCase();
  const re = /^## (.+)$/gm;
  const marks = [...text.matchAll(re)];
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const heading = m[1].trim();
    const hLower = heading.toLowerCase();
    const stepMatch = /^step\s+(\d+)\b/i.exec(want);
    const matches = hLower === wantLower || (stepMatch !== null && new RegExp(`^step\\s+${stepMatch[1]}\\b`, "i").test(heading));
    if (!matches) continue;
    const headingLineEnd = (m.index ?? 0) + m[0].length;
    const next = i + 1 < marks.length ? marks[i + 1].index ?? text.length : text.length;
    // The body ends before the blank lines that separate this section from the next heading.
    let bodyEnd = next;
    while (bodyEnd > headingLineEnd && /\n/.test(text[bodyEnd - 1])) bodyEnd--;
    return { start: m.index ?? 0, bodyStart: headingLineEnd, bodyEnd };
  }
  return undefined;
}

/** Apply an answer to the current plan files. On any error nothing changes and every problem is listed. */
export function applyReviseAnswer(files: PlanFiles, raw: unknown): ApplyResult {
  const a = raw as ReviseAnswer;
  if (!a || typeof a !== "object" || Array.isArray(a)) return { files, errors: ["The answer must be a JSON object with a patches list."], kind: "patches", applied: 0 };

  if (a.patches === undefined) {
    // Whole-file shape from revise.v2 and earlier.
    const keys = ["spec_md", "build_steps_md", "agents_md"] as const;
    const missing = keys.filter((k) => typeof a[k] !== "string" || !a[k]!.trim());
    if (missing.length) {
      return { files, errors: missing.map((k) => `${k} is missing (or return a "patches" list).`), kind: "files", applied: 0 };
    }
    return { files: { ...files, "SPEC.md": a.spec_md!, "BUILD_STEPS.md": a.build_steps_md!, "AGENTS.md": a.agents_md! }, errors: [], kind: "files", applied: 3 };
  }

  if (!Array.isArray(a.patches)) return { files, errors: ['"patches" must be a list.'], kind: "patches", applied: 0 };
  const next: PlanFiles = { ...files };
  const errors: string[] = [];
  let applied = 0;

  a.patches.forEach((p: any, i: number) => {
    const where = `patches[${i}]`;
    if (!isReviseFile(p?.file)) {
      errors.push(`${where}.file must be one of ${REVISE_FILES.join(", ")}.`);
      return;
    }
    const file: ReviseFile = p.file;
    if (typeof p.replace !== "string") {
      errors.push(`${where}.replace must be a string.`);
      return;
    }
    const hasSection = typeof p.section === "string" && p.section.trim().length > 0;
    const hasFind = typeof p.find === "string" && p.find.length > 0;
    if (hasSection === hasFind) {
      errors.push(`${where} needs exactly one of "section" (heading text) or "find" (exact text in the file).`);
      return;
    }
    const text = next[file];
    if (hasSection) {
      const loc = findSection(text, p.section);
      if (!loc) {
        errors.push(`${where}: section "${p.section}" is not a "## " heading in ${file}.`);
        return;
      }
      const headingLine = text.slice(loc.start, loc.bodyStart);
      const before = text.slice(0, loc.start);
      const after = text.slice(loc.bodyEnd);
      const body = p.replace.trim();
      const rebuilt = `${before}${headingLine}\n\n${body}${after.startsWith("\n") ? "" : "\n"}${after}`;
      next[file] = rebuilt.endsWith("\n") ? rebuilt : `${rebuilt}\n`;
      applied++;
      return;
    }
    const find = p.find as string;
    const occurrences = text.split(find).length - 1;
    if (occurrences === 0) {
      errors.push(`${where}: the "find" text does not occur in ${file}. Copy it exactly from the file.`);
      return;
    }
    if (occurrences > 1) {
      errors.push(`${where}: the "find" text occurs ${occurrences} times in ${file}; include more surrounding text so it occurs once.`);
      return;
    }
    next[file] = text.replace(find, () => p.replace);
    applied++;
  });

  if (errors.length) return { files, errors, kind: "patches", applied: 0 };
  for (const f of REVISE_FILES) {
    if (!next[f].trim()) errors.push(`A patch left ${f} empty.`);
  }
  if (errors.length) return { files, errors, kind: "patches", applied: 0 };
  return { files: next, errors: [], kind: "patches", applied };
}
