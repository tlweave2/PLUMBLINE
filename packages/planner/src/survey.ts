/**
 * Read an existing repo before planning it (DEC-103, docs/REPO-AND-AGENT-LOOP.md section 2.2).
 * onplan picks the files to read, the model writes a repo map, and every path and command in the map is checked here.
 * REPO_MAP.md is rendered from the map by code, never written by the model.
 */

export const COMMAND_KEYS = ["install", "run", "build", "test", "lint", "typecheck"] as const;
export type CommandKey = (typeof COMMAND_KEYS)[number];
export const FEATURE_STATUSES = ["works", "partial", "unknown"] as const;

export interface RepoMapCommand {
  command: string;
  evidence: string;
}

export interface RepoMap {
  summary: string;
  stack: { name: string; evidence: string }[];
  commands: Record<CommandKey, RepoMapCommand | null>;
  areas: { name: string; paths: string[]; what: string }[];
  features: { id: string; text: string; evidence: string[]; tests: string[]; status: (typeof FEATURE_STATUSES)[number] }[];
  conventions: string[];
  gaps: { text: string; evidence: string[] }[];
  unknowns: string[];
  /** Only when onplan can't read the repo: the output of git ls-files, sent by the agent. */
  tree?: string[];
}

/** All picked files together, and one file, in characters. */
export const SURVEY_TOTAL_CAP = 120_000;
export const SURVEY_FILE_CAP = 8_000;
/** The whole answer, in characters of JSON. */
export const REPO_MAP_CAP = 40_000;

export interface SurveyPick {
  /** Files to read, most useful first. */
  files: string[];
  /** Test files, sent as names only. */
  tests: string[];
}

const norm = (p: string) => p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
const base = (p: string) => p.split("/").pop() ?? p;
const depth = (p: string) => p.split("/").length - 1;

const MANIFESTS = ["package.json", "pyproject.toml", "go.mod", "Cargo.toml", "Gemfile", "pom.xml", "Makefile", "requirements.txt"];
const TEST_FILE = /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]+\.py$|_test\.(py|go)$/;

/** Command sources to try by name when onplan has no file list. */
export const ROOT_COMMAND_SOURCES = [...MANIFESTS, "README.md", "readme.md", "README"];

/** Files that say which commands exist: manifests, Makefiles and READMEs, at the root or one or two folders down. */
export function isCommandSource(p: string): boolean {
  const b = base(p);
  if (depth(p) > 2) return false;
  return MANIFESTS.includes(b) || /^readme(\.(md|markdown|txt|rst))?$/i.test(b);
}

/** Paths that package.json names as its entry points (main, module, bin). */
function entriesFromPackage(pkgText: string | undefined, dir: string): string[] {
  if (!pkgText) return [];
  let pkg: any;
  try {
    pkg = JSON.parse(pkgText);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const k of ["main", "module"]) if (typeof pkg?.[k] === "string") out.push(pkg[k]);
  if (typeof pkg?.bin === "string") out.push(pkg.bin);
  else if (pkg?.bin && typeof pkg.bin === "object") for (const v of Object.values(pkg.bin)) if (typeof v === "string") out.push(v);
  return out.map((p) => norm(dir ? `${dir}/${p}` : p));
}

/**
 * Which files the survey reads, in order, with no model (DEC-103).
 * Caps on size are applied when the files are read (collectSurveyFiles); this only orders and limits by count.
 */
export function pickSurveyFiles(tree: string[], manifests: Record<string, string>, buildTypes: string[]): SurveyPick {
  const all = tree.map(norm).filter(Boolean);
  const inTree = new Set(all);
  const files: string[] = [];
  const add = (p: string | undefined) => {
    if (p && inTree.has(p) && !files.includes(p)) files.push(p);
  };
  const first = (re: RegExp, n: number) => all.filter((p) => re.test(p)).sort((a, b) => depth(a) - depth(b) || a.localeCompare(b)).slice(0, n);

  // 1. READMEs, then the agent files and .env.example.
  for (const p of first(/^readme(\.(md|markdown|txt|rst))?$/i, 3)) add(p);
  for (const p of ["AGENTS.md", "CLAUDE.md", ".env.example"]) add(p);
  // 2. Manifests at the root, then up to 6 one or two folders down (workspaces).
  for (const m of MANIFESTS) add(m);
  for (const p of first(new RegExp(`^[^/]+(/[^/]+)?/(${MANIFESTS.map((m) => m.replace(".", "\\.")).join("|")})$`), 6)) add(p);
  // 3. CI workflows.
  for (const p of first(/^\.github\/workflows\/[^/]+\.ya?ml$/, 5)) add(p);
  // 4. Entry points: what package.json names, the usual names, then the ones for each build type.
  for (const [p, text] of Object.entries(manifests)) if (base(p) === "package.json") for (const e of entriesFromPackage(text, p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "")) add(e);
  for (const p of first(/^(src\/)?(index|main|app|server|cli)\.(ts|tsx|js|mjs|cjs|py|go|rs)$/, 6)) add(p);
  for (const p of first(/^(packages|apps)\/[^/]+\/src\/(index|main|server|cli)\.(ts|tsx|js|mjs)$/, 8)) add(p);
  for (const p of first(/^cmd\/[^/]+\/main\.go$/, 5)) add(p);
  for (const p of first(/(^|\/)(manage\.py|urls\.py)$/, 5)) add(p);
  if (buildTypes.some((t) => t === "web" || t === "api")) {
    for (const p of first(/(^|\/)app\/(.+\/)?(page|route|layout)\.(tsx?|jsx?)$/, 15)) add(p);
    for (const p of first(/(^|\/)pages\/.+\.(tsx?|jsx?)$/, 15)) add(p);
    for (const p of first(/(^|\/)routes?\/[^/]+\.(ts|js|py|go)$/, 10)) add(p);
  }
  if (buildTypes.includes("mobile")) for (const p of first(/(^|\/)(AndroidManifest\.xml|capacitor\.config\.(ts|json))$/, 3)) add(p);
  // 5. Schemas, models and the three newest migrations.
  for (const p of first(/(^|\/)(schema\.(prisma|sql|graphql|ts)|models\.(py|ts))$/, 5)) add(p);
  for (const p of all.filter((x) => /(^|\/)migrations\/[^/]+\.(sql|ts|js|py)$/.test(x)).sort().reverse().slice(0, 3)) add(p);
  // 6. The first five docs.
  for (const p of first(/^docs\/[^/]+\.md$/, 5)) add(p);

  const tests = all.filter((p) => TEST_FILE.test(p) && !files.includes(p)).sort();
  return { files, tests };
}

export interface SurveyFile {
  path: string;
  text: string;
  cut: boolean;
}

/** Read the picked files under the caps: 8 KB a file, 120 KB in all. A file that doesn't fit is skipped. */
export async function collectSurveyFiles(paths: string[], read: (rel: string) => string | undefined | Promise<string | undefined>): Promise<SurveyFile[]> {
  const out: SurveyFile[] = [];
  let used = 0;
  for (const p of paths) {
    let text: string | undefined;
    try {
      text = await read(p);
    } catch {
      continue;
    }
    if (text === undefined) continue;
    const cut = text.length > SURVEY_FILE_CAP;
    const body = cut ? text.slice(0, SURVEY_FILE_CAP) : text;
    if (used + body.length > SURVEY_TOTAL_CAP) continue;
    used += body.length;
    out.push({ path: p, text: body, cut });
  }
  return out;
}

/* ---------------- checking an answer ---------------- */

function pathChecker(tree: string[]): (p: string) => boolean {
  const set = new Set(tree.map(norm));
  const all = [...set];
  return (p) => {
    const n = norm(p);
    return !!n && (set.has(n) || all.some((t) => t.startsWith(`${n}/`)));
  };
}

function codeIn(readme: string): string[] {
  const out: string[] = [];
  for (const m of readme.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) out.push(...m[1].split("\n"));
  for (const m of readme.matchAll(/`([^`\n]+)`/g)) out.push(m[1]);
  return out.map((l) => l.replace(/^\s*[$>]\s*/, "").trim()).filter(Boolean);
}

function scriptsOf(manifests: Record<string, string>): Set<string> {
  const s = new Set<string>();
  for (const [p, text] of Object.entries(manifests)) {
    if (base(p) !== "package.json") continue;
    try {
      for (const k of Object.keys(JSON.parse(text)?.scripts ?? {})) s.add(k);
    } catch {}
  }
  return s;
}

/** True when one command (no &&) is backed by a manifest script, a Makefile target, a README code block or the manifest's own tool. */
function oneCommandFound(cmd: string, manifests: Record<string, string>, scripts: Set<string>, readmeCode: string[]): boolean {
  const c = cmd.trim().replace(/\s+/g, " ");
  if (!c) return false;
  if (readmeCode.some((l) => l.replace(/\s+/g, " ") === c || l.replace(/\s+/g, " ").includes(c))) return true;
  const has = (name: string) => Object.keys(manifests).some((p) => base(p) === name);
  const words = c.split(" ");
  const tool = words[0];
  if (["npm", "pnpm", "yarn", "bun"].includes(tool) && has("package.json")) {
    const args = words.slice(1).filter((w, i, a) => !w.startsWith("-") && !(i > 0 && /^(-w|--workspace|--filter|-C|--prefix)$/.test(a[i - 1])));
    if (!args.length) return tool === "yarn";
    if (["ci", "install", "i"].includes(args[0])) return true;
    const script = args[0] === "run" || args[0] === "run-script" ? args[1] : args[0];
    return !!script && scripts.has(script);
  }
  if (tool === "npx") return false;
  if (tool === "make") {
    const target = words.slice(1).find((w) => !w.startsWith("-"));
    const mk = Object.entries(manifests).find(([p]) => base(p) === "Makefile")?.[1] ?? "";
    return !!target && new RegExp(`^${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:`, "m").test(mk);
  }
  if (tool === "go") return has("go.mod");
  if (tool === "cargo") return has("Cargo.toml");
  if (tool === "bundle") return has("Gemfile");
  if (tool === "mvn" || tool === "./mvnw") return has("pom.xml");
  if (tool === "pip" || (tool === "python" && words[1] === "-m" && words[2] === "pip")) return has("requirements.txt") || has("pyproject.toml");
  if (tool === "pytest" || (tool === "python" && words[1] === "-m" && words[2] === "pytest")) {
    return Object.entries(manifests).some(([p, t]) => ["pyproject.toml", "requirements.txt"].includes(base(p)) && /pytest/.test(t));
  }
  return false;
}

/** True when every part of a command (split on && and ;) is backed by the repo's files. */
export function commandFound(cmd: string, manifests: Record<string, string>): boolean {
  const scripts = scriptsOf(manifests);
  const readmeCode = Object.entries(manifests).filter(([p]) => /^readme/i.test(base(p))).flatMap(([, t]) => codeIn(t));
  const parts = cmd.split(/&&|;/).map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => oneCommandFound(p, manifests, scripts, readmeCode));
}

const isStr = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
const isStrList = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === "string");
const WIRED = /(^|\/)(app|pages|routes?|api|cmd|handlers?|controllers?)\//;

/**
 * Problems with a repo map, one plain line each (DEC-103). Empty means it is accepted.
 * `tree` is the repo's file list; when onplan has none, pass the answer's own `tree`.
 */
export function validateRepoMap(x: unknown, tree: string[], manifests: Record<string, string>): string[] {
  const errs: string[] = [];
  const m = x as RepoMap;
  if (!m || typeof m !== "object" || Array.isArray(m)) return ["The answer must be one JSON object with the keys the instructions list."];
  const size = JSON.stringify(m).length;
  if (size > REPO_MAP_CAP) errs.push(`The answer is ${size} characters of JSON; keep it under ${REPO_MAP_CAP}. Shorten texts and list fewer areas, not fewer features with evidence.`);
  if (!tree.length) errs.push('onplan can\'t read this repo\'s file list: add "tree", the output of `git ls-files`, so every path can be checked.');
  if (m.tree !== undefined && !isStrList(m.tree)) errs.push('"tree" must be a list of paths.');
  const ok = pathChecker(tree);
  const missing = (where: string, p: unknown) => {
    if (!isStr(p)) errs.push(`${where} must be a path.`);
    else if (tree.length && !ok(p)) errs.push(`${where} "${p}" is not in the repo. Cite only paths that exist.`);
  };

  if (!isStr(m.summary)) errs.push('"summary" must say in a sentence or two what this repo is and who uses it.');
  if (!Array.isArray(m.stack)) errs.push('"stack" must be a list.');
  else m.stack.forEach((s, i) => {
    if (!isStr(s?.name)) errs.push(`stack[${i}].name is missing.`);
    missing(`stack[${i}].evidence`, s?.evidence);
  });

  if (!m.commands || typeof m.commands !== "object" || Array.isArray(m.commands)) errs.push(`"commands" must be an object with ${COMMAND_KEYS.join(", ")}, each a command or null.`);
  else {
    for (const k of COMMAND_KEYS) {
      const c = (m.commands as Record<string, RepoMapCommand | null | undefined>)[k];
      if (c === undefined) {
        errs.push(`commands.${k} is missing; write null when the repo has none.`);
        continue;
      }
      if (c === null) continue;
      if (!isStr(c?.command)) {
        errs.push(`commands.${k}.command must be the exact command, or commands.${k} null.`);
        continue;
      }
      missing(`commands.${k}.evidence`, c.evidence);
      if (!commandFound(c.command, manifests)) errs.push(`commands.${k} "${c.command}" isn't in a manifest script, a Makefile target or a README code block: set commands.${k} to null and put it in "unknowns".`);
    }
  }

  if (!Array.isArray(m.areas)) errs.push('"areas" must be a list.');
  else m.areas.forEach((a, i) => {
    if (!isStr(a?.name)) errs.push(`areas[${i}].name is missing.`);
    if (!isStrList(a?.paths) || !a.paths.length) errs.push(`areas[${i}].paths must list at least one path.`);
    else a.paths.forEach((p, j) => missing(`areas[${i}].paths[${j}]`, p));
  });

  if (!Array.isArray(m.features) || !m.features.length) errs.push('"features" must list at least one thing the repo already does.');
  else {
    const seen = new Set<string>();
    m.features.forEach((f, i) => {
      const id = f?.id;
      if (typeof id !== "string" || !/^F\d+$/.test(id)) errs.push(`features[${i}].id must be F1, F2 and so on.`);
      else if (seen.has(id)) errs.push(`${id} is used twice; every feature needs its own id.`);
      else seen.add(id);
      const name = typeof id === "string" ? id : `features[${i}]`;
      if (!isStr(f?.text)) errs.push(`${name}.text must say what the feature does.`);
      if (!isStrList(f?.evidence) || !f.evidence.length) errs.push(`${name} needs at least one evidence path.`);
      else f.evidence.forEach((p, j) => missing(`${name}.evidence[${j}]`, p));
      if (!isStrList(f?.tests)) errs.push(`${name}.tests must be a list of test paths (empty when there are none).`);
      else f.tests.forEach((p, j) => missing(`${name}.tests[${j}]`, p));
      if (!FEATURE_STATUSES.includes(f?.status as never)) errs.push(`${name}.status must be works, partial or unknown.`);
      else if (f.status === "works" && !(isStrList(f.tests) && f.tests.length) && !(isStrList(f.evidence) && f.evidence.some((p) => WIRED.test(norm(p))))) {
        errs.push(`${name} is marked works with no test and no route or page it's wired to: set status to partial or unknown.`);
      }
    });
  }

  if (!isStrList(m.conventions)) errs.push('"conventions" must be a list of sentences (empty when there are none).');
  if (!Array.isArray(m.gaps)) errs.push('"gaps" must be a list (empty when there are none).');
  else m.gaps.forEach((g, i) => {
    if (!isStr(g?.text)) errs.push(`gaps[${i}].text is missing.`);
    if (!isStrList(g?.evidence)) errs.push(`gaps[${i}].evidence must be a list of paths.`);
    else g.evidence.forEach((p, j) => missing(`gaps[${i}].evidence[${j}]`, p));
  });
  if (!isStrList(m.unknowns)) errs.push('"unknowns" must be a list of sentences (empty when there are none).');
  return errs;
}

/* ---------------- REPO_MAP.md ---------------- */

const tick = (p: string) => `\`${p}\``;

/** REPO_MAP.md, written by code from an accepted map. `verified` is false when the paths were checked against the agent's own file list. */
export function renderRepoMap(m: RepoMap, opts: { verified?: boolean; notRight?: Record<string, string> } = {}): string {
  const lines: string[] = ["# Repo map", ""];
  lines.push("What this repo already has, read before planning. Every path below was checked against the repo's file list.");
  if (opts.verified === false) lines.push("", "Not checked against GitHub: the paths were checked against the file list the agent sent.");
  lines.push("", "## Summary", "", m.summary.trim(), "");
  lines.push("## Stack", "", ...(m.stack.length ? m.stack.map((s) => `- ${s.name} (${tick(s.evidence)})`) : ["None found."]), "");
  lines.push("## Commands", "");
  for (const k of COMMAND_KEYS) {
    const c = m.commands[k];
    lines.push(`- ${k[0].toUpperCase()}${k.slice(1)}: ${c ? `${tick(c.command)} (${tick(c.evidence)})` : "unknown"}`);
  }
  lines.push("", "## Areas", "", ...(m.areas.length ? m.areas.map((a) => `- **${a.name}** (${a.paths.map(tick).join(", ")}): ${a.what}`) : ["None listed."]), "");
  lines.push("## What's there now", "");
  for (const f of m.features) {
    const tests = f.tests.length ? `; tests: ${f.tests.map(tick).join(", ")}` : "; no tests";
    const said = opts.notRight && f.id in opts.notRight ? ` The person says this is not right${opts.notRight[f.id] ? `: ${opts.notRight[f.id]}` : ""}.` : "";
    lines.push(`- **${f.id}** [${f.status}] ${f.text} (${f.evidence.map(tick).join(", ")}${tests})${said}`);
  }
  lines.push("", "## Conventions", "", ...(m.conventions.length ? m.conventions.map((c) => `- ${c}`) : ["None listed."]), "");
  lines.push("## Gaps", "", ...(m.gaps.length ? m.gaps.map((g) => `- ${g.text}${g.evidence.length ? ` (${g.evidence.map(tick).join(", ")})` : ""}`) : ["None found."]), "");
  lines.push("## Unknowns", "", ...(m.unknowns.length ? m.unknowns.map((u) => `- ${u}`) : ["None."]), "");
  return lines.join("\n");
}
