import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PLAN_FILE_NAMES, PlanFiles, backticked, looksLikePath, parseSteps, sections } from "./planfiles.js";
import { lintPlanFiles } from "./lint.js";
import { listTree } from "./source.js";
import { loadCatalog } from "./catalog.js";
import { loadPrompt } from "./prompts.js";

export interface DriftFinding {
  check: "plan" | "file" | "export" | "progress" | "library" | "version" | "blocked" | "record";
  /** Which side to change to make them agree. */
  update: "code" | "plan" | "either" | "person";
  where: string;
  text: string;
}

/** Plan files may sit at the repo root or in docs/. */
export function findPlanFiles(repo: string): { files: PlanFiles; paths: Record<string, string>; progress?: string; record?: string } | undefined {
  const paths: Record<string, string> = {};
  for (const n of [...PLAN_FILE_NAMES, "PROGRESS.md", "onplan-record.json"]) {
    for (const rel of [n, `docs/${n}`]) {
      if (fs.existsSync(path.join(repo, rel))) {
        paths[n] = rel;
        break;
      }
    }
  }
  if (!paths["SPEC.md"] || !paths["BUILD_STEPS.md"]) return undefined;
  const read = (n: string) => (paths[n] ? fs.readFileSync(path.join(repo, paths[n]), "utf8") : "");
  const files = Object.fromEntries(PLAN_FILE_NAMES.map((n) => [n, read(n)])) as unknown as PlanFiles;
  return { files, paths, progress: paths["PROGRESS.md"] ? read("PROGRESS.md") : undefined, record: paths["onplan-record.json"] ? read("onplan-record.json") : undefined };
}

interface ProgressRow {
  step: string;
  status: string;
  commit: string;
}

export function parseProgress(md: string): { rows: ProgressRow[]; blocked: string[] } {
  const rows: ProgressRow[] = [];
  const lines = md.split("\n");
  const header = lines.find((l) => /^\|\s*Step\s*\|/i.test(l));
  if (header) {
    const cols = header.split("|").map((c) => c.trim().toLowerCase());
    const iStep = cols.indexOf("step");
    const iStatus = cols.findIndex((c) => c === "status");
    const iCommit = cols.findIndex((c) => c === "commit");
    for (const l of lines.slice(lines.indexOf(header) + 2)) {
      if (!l.startsWith("|")) break;
      const c = l.split("|").map((x) => x.trim());
      rows.push({ step: c[iStep] ?? "", status: (c[iStatus] ?? "").toLowerCase(), commit: iCommit >= 0 ? c[iCommit] ?? "" : "" });
    }
  }
  const blockedSection = sections(md).find((s) => /^blocked/i.test(s.heading))?.body ?? "";
  const blocked = blockedSection
    .split("\n")
    .map((l) => l.replace(/^[-*]\s+/, "").trim())
    .filter((l) => l && !/^(none|nothing yet)\b/i.test(l) && !l.startsWith("<!--"));
  for (const r of rows) if (/blocked/.test(r.status)) blocked.push(`Step ${r.step} is marked blocked in PROGRESS.md.`);
  return { rows, blocked };
}

const isDone = (s: string) => /\b(done|complete|completed|passed)\b/.test(s);

/** Comments dropped and string contents emptied, so braces and names inside them don't count. */
function bareCode(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, (m) => (m.startsWith("/") ? " " : '""'));
}

/** The top-level keys of the object literal whose "{" is at `open`. */
function objectKeys(code: string, open: number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let part = "";
  for (const ch of code.slice(open)) {
    if ("{([".includes(ch)) depth++;
    else if ("})]".includes(ch)) depth--;
    if (depth === 0) break;
    if (ch === "," && depth === 1) {
      parts.push(part);
      part = "";
    } else part += ch;
  }
  parts.push(part);
  parts[0] = parts[0].slice(1);
  return parts.flatMap((p) => /^\s*(?:(?:async|get|set)\s+)?\*?\s*([A-Za-z_$][\w$]*)\s*(?=[:(]|$)/.exec(p)?.[1] ?? []);
}

/** CommonJS: `exports.name =`, `module.exports = { ... }`, or `module.exports = Name` where Name is an object literal. */
function commonJsNames(text: string): string[] {
  const code = bareCode(text);
  const out = [...code.matchAll(/(?<![\w$.])(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map((m) => m[1]);
  for (const m of code.matchAll(/(?<![\w$.])module\.exports\s*=\s*(\{|([A-Za-z_$][\w$]*))/g)) {
    if (!m[2]) {
      out.push(...objectKeys(code, m.index + m[0].length - 1));
      continue;
    }
    const decl = new RegExp(`(?:const|let|var)\\s+${m[2].replace(/\$/g, "\\$&")}\\s*=\\s*\\{`).exec(code);
    if (decl) out.push(...objectKeys(code, decl.index + decl[0].length - 1));
  }
  return out;
}

function exportedNames(text: string): Set<string> {
  const out = new Set<string>();
  const res = [
    /export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g,
    /export\s*\{([^}]+)\}/g,
    /^(?:async\s+)?def\s+([A-Za-z_]\w*)|^class\s+([A-Za-z_]\w*)/gm,
    /\b(?:fun|class|interface|object|data class|enum class)\s+([A-Za-z_]\w*)/g,
    /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/gm,
    /\bpub\s+(?:fn|struct|enum|trait)\s+([A-Za-z_]\w*)/g,
  ];
  for (const re of res) {
    for (const m of text.matchAll(re)) {
      if (re.source.startsWith("export\\s*\\{")) m[1].split(",").forEach((n) => out.add(n.trim().split(/\s+as\s+/).pop()!.trim()));
      else out.add(m[1] ?? m[2]);
    }
  }
  for (const n of commonJsNames(text)) out.add(n);
  return out;
}

/** Names the Interfaces line declares as callables or types: `name(` or `Name` before ":" or "=". */
function declaredNames(interfaces: string): string[] {
  const out = new Set<string>();
  for (const tok of backticked(interfaces)) {
    const call = /^(?:[\w$]+\.)?([A-Za-z_$][\w$]*)\s*[(<]/.exec(tok);
    if (call) out.add(call[1]);
    const typ = /^([A-Z][\w$]*)\s*[:=]/.exec(tok);
    if (typ) out.add(typ[1]);
  }
  return [...out];
}

export interface CheckOptions {
  /** Treat steps as done for export and file checks when PROGRESS.md is absent. */
  assumeAllDone?: boolean;
}

export function checkRepo(repo: string, opts: CheckOptions = {}): { findings: DriftFinding[]; summary: string } {
  const found = findPlanFiles(repo);
  if (!found) return { findings: [{ check: "plan", update: "plan", where: repo, text: "No SPEC.md and BUILD_STEPS.md at the repo root or in docs/. Make a plan first: npm run plan -- <repo>." }], summary: "no plan" };
  const { files, progress, record } = found;
  const tree = listTree(repo);
  const treeSet = new Set(tree);
  const out: DriftFinding[] = [];
  const steps = parseSteps(files["BUILD_STEPS.md"]);
  const prog = progress ? parseProgress(progress) : { rows: [], blocked: [] };
  const done = new Set(steps.filter((s) => opts.assumeAllDone || isDone(prog.rows.find((r) => r.step === String(s.n))?.status ?? "")).map((s) => s.n));

  // The plan's own rules, judged against the real repo; only findings about the plan's text, not missing files yet to be built.
  for (const f of lintPlanFiles(files, { repoTree: tree })) {
    if (f.rule === "files" || f.rule === "lockfile" || f.rule === "gitignore") continue;
    out.push({ check: "plan", update: "plan", where: f.where, text: f.text });
  }

  // Done steps: every file exists; every declared interface is exported from one of the step's files.
  for (const s of steps.filter((x) => done.has(x.n))) {
    const stepFiles = s.files.filter((f) => !f.endsWith("/"));
    for (const f of stepFiles) {
      if (!treeSet.has(f)) out.push({ check: "file", update: "either", where: `BUILD_STEPS.md: step ${s.n}`, text: `Step ${s.n} is done but \`${f}\` isn't in the repo. Restore the file, or change the step's Files line through a plan PR.` });
    }
    const code = stepFiles.filter((f) => treeSet.has(f) && /\.(ts|tsx|js|mjs|cjs|py|kt|java|go|rs|swift)$/.test(f)).map((f) => fs.readFileSync(path.join(repo, f), "utf8"));
    if (!code.length) continue;
    const names = new Set(code.flatMap((c) => [...exportedNames(c)]));
    for (const n of declaredNames(s.fields.Interfaces ?? "")) {
      if (!names.has(n)) out.push({ check: "export", update: "either", where: `BUILD_STEPS.md: step ${s.n}`, text: `Step ${s.n}'s Interfaces line names \`${n}\`, but none of the step's files export it. Rename it in the code to match, or update the Interfaces line with a dated DEC through a plan PR.` });
    }
  }

  // PROGRESS.md agrees with git.
  for (const r of prog.rows.filter((x) => isDone(x.status))) {
    const hash = /[0-9a-f]{7,40}/.exec(r.commit)?.[0];
    if (!hash) {
      out.push({ check: "progress", update: "plan", where: "PROGRESS.md", text: `Step ${r.step} is marked done with no commit hash.` });
      continue;
    }
    try {
      execFileSync("git", ["cat-file", "-e", `${hash}^{commit}`], { cwd: repo, stdio: "ignore" });
    } catch {
      out.push({ check: "progress", update: "plan", where: "PROGRESS.md", text: `Step ${r.step} names commit ${hash}, which isn't in this repo's history.` });
    }
  }

  // Libraries: every dependency is named in the plan, at the pinned version where the plan pins one.
  const planText = PLAN_FILE_NAMES.map((n) => files[n]).join("\n");
  for (const manifest of tree.filter((p) => p === "package.json" || /^(packages|apps)\/[^/]+\/package\.json$/.test(p))) {
    const pkg = JSON.parse(fs.readFileSync(path.join(repo, manifest), "utf8"));
    const deps: Record<string, string> = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    for (const [name, range] of Object.entries(deps)) {
      if (String(range).startsWith("workspace:") || name.startsWith("@types/")) continue;
      const own = tree.some((p) => /package\.json$/.test(p) && p !== manifest && JSON.parse(fs.readFileSync(path.join(repo, p), "utf8")).name === name);
      if (own) continue;
      const esc = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      if (!new RegExp(`(^|[^\\w@/-])${esc}($|[^\\w/-])`).test(planText)) {
        out.push({ check: "library", update: "either", where: manifest, text: `\`${name}\` is a dependency, but the plan never names it. Remove it, or approve it with a dated DEC through a plan PR.` });
        continue;
      }
      const pin = new RegExp(`${esc}\`?[^\\n\\d]{0,20}?(\\d+\\.\\d+\\.\\d+)`).exec(planText)?.[1];
      const have = String(range).replace(/^[\^~=v]+/, "");
      if (pin && /^\d+\.\d+\.\d+$/.test(have) && pin !== have) out.push({ check: "version", update: "either", where: manifest, text: `\`${name}\` is ${have} in ${manifest}, but the plan pins ${pin}.` });
    }
  }

  // New choices found mid-build re-enter the choices flow.
  for (const b of prog.blocked) out.push({ check: "blocked", update: "person", where: "PROGRESS.md", text: `${b} Settle it with: npm run plan -- --replan ${repo === "." ? "." : repo}` });

  // The plan was made under older rules: say so, so it can be re-checked.
  if (record) {
    try {
      const r = JSON.parse(record);
      const { catalog } = loadCatalog();
      if (r.catalogVersion < catalog.version) out.push({ check: "record", update: "plan", where: "onplan-record.json", text: `This plan was made with gap catalog version ${r.catalogVersion}; the current one is ${catalog.version}. Re-check it with: npm run plan -- --replan ${repo === "." ? "." : repo} --recheck` });
      for (const [name, v] of Object.entries((r.prompts ?? {}) as Record<string, { file: string }>)) {
        const cur = loadPrompt(name).file;
        if (cur !== v.file) out.push({ check: "record", update: "plan", where: "onplan-record.json", text: `This plan used ${v.file}; the current prompt is ${cur}.` });
      }
    } catch {
      /* a broken record is reported by nothing else; ignore */
    }
  }

  const byCheck = out.reduce<Record<string, number>>((a, f) => ((a[f.check] = (a[f.check] ?? 0) + 1), a), {});
  const summary = out.length ? `${out.length} disagreement(s): ${Object.entries(byCheck).map(([k, v]) => `${k} ${v}`).join(", ")}` : "The plan and the code agree.";
  return { findings: out, summary };
}

export function formatFindings(findings: DriftFinding[]): string {
  const label = { code: "change the code", plan: "change the plan (through a PR with a dated DEC)", either: "change one side to match the other", person: "a decision for a person" } as const;
  return findings.map((f) => `- [${f.check}] ${f.where}: ${f.text} (${label[f.update]})`).join("\n");
}

export const touchedPaths = (text: string) => backticked(text).filter(looksLikePath);
