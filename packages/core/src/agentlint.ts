import { chooseSource, inSync, isClaudeImport } from "./agentfiles.js";
import { detectBuildTypes, buildTypeFindings } from "./buildtypes.js";

export type AgentLevel = "block" | "warn" | "info";
export interface AgentFinding {
  level: AgentLevel;
  code: string;
  message: string;
  path?: string;
}
export interface GitFacts {
  newestCommitAt?: string;
  newestSrcCommitAt?: string;
}
export interface AgentLintInput {
  files: Record<string, string>;
  tree: string[];
}
export interface AgentLintOptions {
  now?: Date;
  git?: GitFacts;
}

const codeSpans = (text: string): string[] => [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
const codeBlocks = (text: string): string[] => [...text.matchAll(/```[\s\S]*?```/g)].map((m) => m[0]);
const stripCodeAndComments = (text: string): string =>
  text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "");

function section(text: string, heading: RegExp): string | undefined {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) return undefined;
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,2}\s/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join("\n");
}

const EXT = /\.(md|ts|tsx?|js|mjs|json|ya?ml|toml|py|sh|example)$/i;

function isPathToken(t: string): boolean {
  if (!t || /\s/.test(t)) return false;
  if (t.startsWith("-") || t.startsWith("http") || t.startsWith("origin/")) return false;
  return t.includes("/") || EXT.test(t);
}

function pathExists(p: string, tree: string[], files: Record<string, string>): boolean {
  const clean = p.replace(/\/$/, "");
  if (tree.includes(clean) || files[clean] !== undefined) return true;
  return tree.some((x) => x.startsWith(clean + "/")) || Object.keys(files).some((x) => x.startsWith(clean + "/"));
}

interface StepInfo {
  n: number | string;
  title: string;
  body: string;
  field: (name: string) => string | undefined;
}

function parseSteps(md: string): StepInfo[] {
  const out: StepInfo[] = [];
  const re = /^##\s+(?:Step\s+(\d+):\s*(.*)|(Final check))\s*$/gm;
  const heads: { n: number | string; title: string; index: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) {
    heads.push({ n: m[1] ? Number(m[1]) : "F", title: (m[2] ?? m[3] ?? "").trim(), index: m.index, end: re.lastIndex });
  }
  for (let i = 0; i < heads.length; i++) {
    const h = heads[i];
    const stop = i + 1 < heads.length ? heads[i + 1].index : md.length;
    const body = md.slice(h.end, stop);
    out.push({
      n: h.n,
      title: h.title,
      body,
      field: (name: string) => {
        const mm = new RegExp(`^\\s*[-*]\\s*\\*\\*${name}:\\*\\*\\s*(.*)$`, "mi").exec(body);
        return mm?.[1];
      },
    });
  }
  return out;
}

function parseJsonFiles(files: Record<string, string>, tree: string[]): { path: string; json: any }[] {
  const paths = new Set([...tree, ...Object.keys(files)].filter((p) => /(^|\/)package\.json$/.test(p) && files[p] !== undefined));
  const out: { path: string; json: any }[] = [];
  for (const p of paths) {
    try {
      out.push({ path: p, json: JSON.parse(files[p]) });
    } catch {}
  }
  return out;
}

function commandsFrom(text: string): string[] {
  const chunks = [...codeSpans(text), ...codeBlocks(text).map((b) => b.replace(/```[^\n]*\n?/g, ""))];
  const out: string[] = [];
  for (const chunk of chunks) {
    for (const line of chunk.split(/\r?\n/)) {
      for (const m of line.matchAll(/\bnpm (?:run [\w:.-]+(?: -w [\w/.-]+)?|test)\b|\bmake [\w.-]+\b/g)) out.push(m[0]);
    }
  }
  return [...new Set(out)];
}

function npmCommandExists(cmd: string, packages: { path: string; json: any }[]): boolean {
  const parts = cmd.split(/\s+/);
  if (parts[1] === "test") {
    const root = packages.find((p) => p.path === "package.json");
    return !!root?.json?.scripts?.test;
  }
  // npm run NAME [-w PATH]
  const name = parts[2];
  const wi = parts.indexOf("-w");
  if (wi >= 0 && parts[wi + 1]) {
    const want = parts[wi + 1].replace(/\/$/, "");
    const pkg = packages.find((p) => p.path === `${want}/package.json` || p.path.startsWith(`${want}/`));
    return !!pkg?.json?.scripts?.[name];
  }
  const root = packages.find((p) => p.path === "package.json");
  return !!root?.json?.scripts?.[name];
}

/** Deterministic agent-file checks from templates/agent-files/CHECKLIST.md. */
export function agentLint(input: AgentLintInput, options: AgentLintOptions = {}): AgentFinding[] {
  const { files, tree } = input;
  const now = options.now ?? new Date();
  const out: AgentFinding[] = [];
  const add = (level: AgentLevel, code: string, message: string, path?: string) => out.push({ level, code, message, ...(path ? { path } : {}) });
  const has = (p: string) => files[p] !== undefined || tree.includes(p);
  const agents = files["AGENTS.md"];
  const claudePath = files["CLAUDE.md"] !== undefined ? "CLAUDE.md" : files[".claude/CLAUDE.md"] !== undefined ? ".claude/CLAUDE.md" : undefined;
  const claude = claudePath ? files[claudePath] : undefined;
  const packages = parseJsonFiles(files, tree);
  const stepsEarly = (files["BUILD_STEPS.md"] ?? "").split(/\r?\n/);
  const created = new Set<string>();
  const stepTexts: string[] = [];
  let curStep = false;
  for (const l of stepsEarly) {
    if (/^##\s+Step\s+\d+/.test(l)) curStep = true;
    else if (/^##\s/.test(l)) curStep = false;
    if (!curStep) continue;
    stepTexts.push(l);
    const fl = /^\s*[-*]\s*\*\*Files:\*\*\s*(.*)$/i.exec(l);
    if (fl) for (const m of fl[1].matchAll(/`([^`]+)`/g)) created.add(m[1]);
  }
  const createsPkg = created.has("package.json");
  const stepMentions = (re: RegExp) => stepTexts.some((l) => /^\s*[-*]\s*\*\*(Do|Interfaces):\*\*/i.test(l) && re.test(l));

  /* ---------- F: files present ---------- */
  if (!agents || !agents.trim()) add("block", "F1", "Add a non-empty AGENTS.md at the repo root.", "AGENTS.md");
  if (!claudePath || !isClaudeImport(claude)) add("block", "F2", "Add CLAUDE.md containing only `@AGENTS.md` (or make it a symlink to AGENTS.md).", "CLAUDE.md");
  if (claude !== undefined && !isClaudeImport(claude) && /AGENTS\.md/i.test(claude)) add("warn", "F3", "Replace CLAUDE.md's instruction to read AGENTS.md with a real `@AGENTS.md` import.", claudePath);
  if (!has("SPEC.md")) add("block", "F4", "Add SPEC.md.", "SPEC.md");
  const buildMd = files["BUILD.md"] ?? "";
  if (!has("BUILD_STEPS.md") && !/^##\s+Milestones\b/im.test(buildMd)) add("block", "F5", "Add BUILD_STEPS.md (or BUILD.md with a Milestones section).", "BUILD_STEPS.md");
  if (!has("PROGRESS.md") && !/^##\s+Agent log\b/im.test(buildMd)) add("block", "F6", "Add PROGRESS.md (or BUILD.md with an Agent log section).", "PROGRESS.md");
  const readsEnv = Object.entries(files).some(([p, t]) => /\.(ts|tsx|js|mjs)$/.test(p) && !/\.test\./.test(p) && /process\.env\b/.test(t));
  if (readsEnv && !has(".env.example")) add("warn", "F7", "Add .env.example listing every environment variable the code reads.", ".env.example");
  const hasTestFile = [...tree, ...Object.keys(files), ...created].some((p) => /(^|\/)(tests?|__tests__)\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p));
  const planTestCmd = createsPkg && stepMentions(/\bnpm test\b|"test"\s*:|test script/i);
  const hasTestCmd = packages.some((p) => !!p.json?.scripts?.test) || (agents ? /\bnpm test\b|\bnode --test\b|\bvitest\b|\bjest\b|\bpytest\b|\bunittest\b/.test(agents) : false) || planTestCmd;
  if (!hasTestFile && !hasTestCmd) add("block", "F8", "Add a test file or a test command so an agent has something to run.", "AGENTS.md");
  if (has("CLAUDE.local.md")) {
    const gi = files[".gitignore"] ?? "";
    if (!/^\s*CLAUDE\.local\.md\s*$/m.test(gi)) add("warn", "F9", "Add CLAUDE.local.md to .gitignore.", ".gitignore");
    if (agents && isClaudeImport(claude)) add("warn", "F10", "Remove the committed CLAUDE.local.md; it stops Claude reading AGENTS.md.", "CLAUDE.local.md");
  }
  if (has("AGENTS.override.md")) add("warn", "F11", "Move AGENTS.override.md rules into AGENTS.md; Claude ignores the override file.", "AGENTS.override.md");
  if (has("BUILD_STEPS.md") && !has("DECISIONS.md") && !/^##\s+Decisions\b/im.test(files["SPEC.md"] ?? "")) add("warn", "F12", "Add DECISIONS.md (or a Decisions section in SPEC.md) next to BUILD_STEPS.md.", "DECISIONS.md");

  /* ---------- A: AGENTS.md content ---------- */
  if (agents && agents.trim()) {
    const spans = codeSpans(agents);
    const blocks = codeBlocks(agents);
    const commands = [...spans, ...blocks].join("\n");
    if (!/npm test|node --test|vitest|jest|pytest|unittest|go test|cargo test|make test/i.test(commands)) add("block", "A1", "Add a test command to AGENTS.md.", "AGENTS.md");
    if (!/(node --test\s+\S+\.test|npm test\s+--|vitest run\s+\S|jest\s+\S|pytest\s+\S+::|unittest\s+(?!discover\b)[\w.]+\w|go test -run|cargo test\s+\S+::|single test)/i.test(agents)) add("warn", "A2", "Add the command for running a single test to AGENTS.md.", "AGENTS.md");
    const jsStack = packages.some((p) => p.json?.scripts && (p.json.scripts.build || p.json.scripts.dev || p.json.scripts.lint || p.json.scripts.typecheck));
    if (jsStack) {
      const hasBuild = /npm run (build|dev|start)\b|tsc\b|next build|vite build/.test(commands);
      const hasCheck = /npm run (lint|typecheck)\b|tsc\b|eslint\b|next lint/.test(commands);
      if (!hasBuild || !hasCheck) add("warn", "A3", "Add the build/run and lint or typecheck commands to AGENTS.md.", "AGENTS.md");
    }
    if (!/^#{1,3}\s+.*\b(done|verify|verification)\b/im.test(agents) && !/\bdone means\b/i.test(agents)) add("block", "A4", "Add a Done means section to AGENTS.md.", "AGENTS.md");
    if (!/^#{1,3}\s+.*(never|constraints|rules|don't|do not)/im.test(agents)) add("warn", "A5", "Add a Never or constraints section to AGENTS.md.", "AGENTS.md");
    const lineCount = agents.split(/\r?\n/).length;
    if (lineCount > 200) add("warn", "A6", `Shorten AGENTS.md (${lineCount} lines); keep it under 200 lines.`, "AGENTS.md");
    // A7: instruction files on any folder path total under 32 KiB.
    const instPaths = [...new Set([...tree, ...Object.keys(files)])].filter((p) => /(^|\/)(AGENTS|CLAUDE)\.md$/.test(p) || /^\.claude\/rules\/.*\.md$/.test(p) || p === ".claude/CLAUDE.md");
    const dirs = new Set<string>([""]);
    for (const p of instPaths) dirs.add(p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
    for (const dir of dirs) {
      let total = 0;
      for (const p of instPaths) {
        const pd = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
        if (dir === "" || pd === dir || pd.startsWith(dir + "/")) total += Buffer.byteLength(files[p] ?? "", "utf8");
      }
      if (total >= 32768) {
        add("block", "A7", `Instruction files under ${dir || "the repo root"} total ${total} bytes; keep them under 32 KiB.`, dir ? `${dir}/AGENTS.md` : "AGENTS.md");
        break;
      }
    }
    if (/(sk-[A-Za-z0-9]|ghp_|AKIA[0-9A-Z]{16}|-----BEGIN|postgres:\/\/[^:\s]+:[^@\s]+@)/.test(agents)) add("block", "A8", "Remove the secret from AGENTS.md and read it from an environment variable.", "AGENTS.md");
    for (const span of spans) {
      for (const tok of span.split(/\s+/)) {
        if (!isPathToken(tok)) continue;
        const clean = tok.replace(/[),.;:]+$/, "");
        const made = [...created].some((c) => c === clean || c.startsWith(clean.replace(/\/$/, "") + "/"));
        if (clean.startsWith(".onplan/")) continue; // written while an agent works, never committed
        if (!pathExists(clean, tree, files) && !made) add("warn", "A9", `AGENTS.md names \`${clean}\`, which does not exist in the repo.`, "AGENTS.md");
      }
    }
    for (const cmd of commandsFrom(agents)) {
      if (cmd.startsWith("make ")) {
        const target = cmd.slice(5);
        const mk = files["Makefile"] ?? "";
        if (!new RegExp(`^${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:`, "m").test(mk)) add("warn", "A10", `AGENTS.md names \`${cmd}\`, but the Makefile has no such target.`, "AGENTS.md");
      } else {
        const parts = cmd.split(/\s+/);
        const scriptName = parts[1] === "test" ? "test" : parts[2];
        const planned = createsPkg && stepMentions(new RegExp(`npm (?:run )?${scriptName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b|"${scriptName}"\\s*:`));
        if (!npmCommandExists(cmd, packages) && !planned) add("warn", "A10", `AGENTS.md names \`${cmd}\`, but no package.json script provides it.`, "AGENTS.md");
      }
    }
    const emph = agents.split(/\r?\n/).filter((l) => /\b(IMPORTANT|MUST|NEVER)\b/.test(l)).length;
    if (emph > 3) add("info", "A12", `AGENTS.md uses IMPORTANT/MUST/NEVER on ${emph} lines; prefer a hook or shorter file.`, "AGENTS.md");
    const stripped = stripCodeAndComments(agents);
    if (/<[A-Za-z][^<>\n]{0,40}>/.test(stripped) || /\b(TODO|TBD)\b/.test(stripped)) add("block", "A13", "Fill in the template placeholders in AGENTS.md.", "AGENTS.md");
    for (const name of ["SPEC.md", "BUILD_STEPS.md", "PROGRESS.md"]) if (!agents.includes(name)) add("warn", "A14", `Mention ${name} by name in AGENTS.md.`, "AGENTS.md");
  }

  /* ---------- B: BUILD_STEPS.md content ---------- */
  const stepsMd = files["BUILD_STEPS.md"];
  const steps = stepsMd ? parseSteps(stepsMd) : [];
  if (stepsMd) {
    if (!steps.some((s) => typeof s.n === "number")) add("block", "B1", "Add at least one numbered step to BUILD_STEPS.md.", "BUILD_STEPS.md");
    for (const s of steps) {
      const label = typeof s.n === "number" ? `step ${s.n}` : "the Final check";
      const check = s.field("Check");
      if (!check || !/`[^`]+`/.test(check)) add("block", "B2", `Give ${label} a Check line with a command in backticks.`, "BUILD_STEPS.md");
      const fl = s.field("Files");
      if (!fl || !fl.trim()) add("warn", "B3", `Name the files ${label} touches on its Files line.`, "BUILD_STEPS.md");
      const cov = s.field("Covers");
      if (!cov || !cov.trim()) add("warn", "B4", `Say which requirements ${label} covers on its Covers line.`, "BUILD_STEPS.md");
      if (s.field("Needs a person") === undefined) add("info", "B5", `Mark whether ${label} needs a person.`, "BUILD_STEPS.md");
    }
    const decisionsMd = files["DECISIONS.md"] ?? "";
    const specForB = files["SPEC.md"] ?? "";
    const specDecisions = section(specForB, /^##\s+Decisions\b/i) ?? "";
    const knownIds = new Set([...decisionsMd.matchAll(/\b(DEC-\d+|Q\d+)\b/g)].map((m) => m[1]));
    for (const m of specDecisions.matchAll(/\b(D-O\d+)\b/g)) knownIds.add(m[1]);
    for (const s of steps) {
      const label = typeof s.n === "number" ? `step ${s.n}` : "the Final check";
      const dl = s.field("Decisions");
      if (dl === undefined) add("warn", "B7", `Give ${label} a Decisions line.`, "BUILD_STEPS.md");
      else {
        for (const m of dl.matchAll(/\b(DEC-\d+|D-O\d+|Q\d+)\b/g)) if (!knownIds.has(m[1])) add("warn", "B7", `${label} names ${m[1]}, which is not in DECISIONS.md or SPEC.md Decisions.`, "BUILD_STEPS.md");
      }
      for (const field of ["Goal", "Files", "Interfaces", "Do"]) {
        const val = (s.field(field) ?? "").replace(/`[^`]*`/g, "");
        for (const p of ["choose", "decide", "pick", "e.g.", "for example", "such as", "as needed", "if needed", "appropriate", "TBD", "TODO", "if it fits", "or similar", "something like", "optional", "not decided yet"]) {
          const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          if (new RegExp(`(^|[^A-Za-z0-9])${esc}([^A-Za-z0-9]|$)`, "i").test(val)) add("block", "B6", `${label} ${field} leaves a decision open ("${p}"); pin it in DECISIONS.md.`, "BUILD_STEPS.md");
        }
        if (/\([^)]+\bor\b[^)]+\)/i.test(val)) add("block", "B6", `${label} ${field} offers alternatives in parentheses; pick one and pin it in DECISIONS.md.`, "BUILD_STEPS.md");
      }
    }
    if (/^\s*[-*]\s*\*\*Q\d+\*\*\s*\[open\]/im.test(decisionsMd)) add("block", "B8", "Answer every open question in DECISIONS.md before an unattended run.", "DECISIONS.md");
    const reqs = [...specForB.matchAll(/^[-*]\s*\*\*(R\d+)\*\*/gm)].map((m) => m[1]);
    const covered = new Set<number>();
    for (const s of steps) {
      const cov = s.field("Covers") ?? "";
      for (const m of cov.matchAll(/R(\d+)\s*(?:to|-|–)\s*R?(\d+)/gi)) for (let i = Number(m[1]); i <= Number(m[2]); i++) covered.add(i);
      for (const m of cov.matchAll(/\bR(\d+)\b/g)) covered.add(Number(m[1]));
    }
    const missing = reqs.filter((r) => !covered.has(Number(r.slice(1))));
    if (missing.length) add("warn", "B4", `No step covers requirement(s) ${missing.join(", ")}.`, "BUILD_STEPS.md");
  }

  /* ---------- S: SPEC.md content ---------- */
  const spec = files["SPEC.md"];
  if (spec) {
    const purpose = section(spec, /^##\s+Purpose\b/i) ?? "";
    const words = purpose.split(/\s+/).filter(Boolean).length;
    if (words < 20) add("block", "S1", "Write a Purpose section of at least 20 words in SPEC.md.", "SPEC.md");
    const reqLines = spec.split(/\r?\n/).filter((l) => /^[-*]\s+\*\*R\d+\*\*|^[-*]\s+R\d+\b/.test(l));
    if (!reqLines.length) add("warn", "S2", "Add numbered requirements (R1, R2, ...) to SPEC.md.", "SPEC.md");
    for (const l of reqLines) {
      if (!/check\s*:/i.test(l)) add("warn", "S3", "Give every requirement a check in SPEC.md.", "SPEC.md");
      const id = /\bR\d+\b/.exec(l)?.[0];
      if (id) break;
    }
    if (!/^##\s+Out of scope\b/im.test(spec)) add("warn", "S4", "Add an Out of scope section to SPEC.md.", "SPEC.md");
    const dec = [section(spec, /^##\s+Decisions\b/i), files["DECISIONS.md"]].filter(Boolean).join("\n");
    if (!dec || !/\(\d{4}-\d{2}-\d{2}\)/.test(dec) || !/because|why:/i.test(dec)) add("warn", "S5", "Add dated Decisions with reasons to SPEC.md or DECISIONS.md.", "SPEC.md");
    if (!/^##\s+Tech stack\b/im.test(spec) || !/deploy target|hosting/i.test(spec)) add("warn", "S6", "Add a Tech stack section naming the deploy target to SPEC.md.", "SPEC.md");
    const oq = section(spec, /^##\s+Open questions\b/i) ?? "";
    for (const m of oq.matchAll(/(?:raised[^)]*?)?(\d{4}-\d{2}-\d{2})/g)) {
      const d = new Date(`${m[1]}T00:00:00Z`);
      if (!Number.isNaN(d.getTime()) && (now.getTime() - d.getTime()) / 86400000 > 7) {
        add("warn", "S7", `Open question from ${m[1]} is older than 7 days; answer it or remove it.`, "SPEC.md");
        break;
      }
    }
    const lr = /Last reviewed:\s*(\d{4}-\d{2}-\d{2})/.exec(spec);
    if (lr && options.git?.newestSrcCommitAt) {
      const reviewed = new Date(`${lr[1]}T00:00:00Z`).getTime();
      const newest = new Date(options.git.newestSrcCommitAt).getTime();
      if (newest - reviewed > 30 * 86400000) add("warn", "S8", "Update Last reviewed in SPEC.md; src/ changed more than 30 days later.", "SPEC.md");
    }
  }

  /* ---------- P: PROGRESS.md truth checks (non-git) ---------- */
  const progress = files["PROGRESS.md"];
  if (progress) {
    const rows = progress.split(/\r?\n/).map((l) => {
      const m = /^\|\s*(?:Step\s+)?(\d+|F)\b[^|]*\|(.*)$/i.exec(l);
      return m ? { n: m[1], rest: m[2], line: l } : undefined;
    }).filter(Boolean) as { n: string; rest: string; line: string }[];
    const stepNums = steps.filter((s) => typeof s.n === "number").map((s) => String(s.n));
    const rowNums = new Set(rows.map((r) => r.n));
    const missing = stepNums.filter((n) => !rowNums.has(n));
    if (steps.length && (missing.length || rows.length !== stepNums.length)) add("warn", "P1", `PROGRESS.md should have one row per step in BUILD_STEPS.md${missing.length ? ` (missing: ${missing.join(", ")})` : ""}.`, "PROGRESS.md");
    for (const r of rows) if (!/\d{4}-\d{2}-\d{2}/.test(r.line) && !/\|\s*not started\s*\|/i.test(r.line)) add("warn", "P2", `Timestamp the row for step ${r.n} in PROGRESS.md.`, "PROGRESS.md");
    for (const r of rows) if (/in progress|partly|partly/i.test(r.rest) && !/remaining|\//i.test(r.rest)) add("info", "P6", `Split the partly done row for step ${r.n} into done and remaining.`, "PROGRESS.md");
    const lu = /Last updated:\s*(\d{4}-\d{2}-\d{2})/.exec(progress);
    const openSteps = steps.filter((s) => typeof s.n === "number" && !rows.some((r) => r.n === String(s.n) && /\bdone\b/i.test(r.rest))).length;
    if (lu && options.git?.newestCommitAt && openSteps > 0) {
      const updated = new Date(`${lu[1]}T00:00:00Z`).getTime();
      const newest = new Date(options.git.newestCommitAt).getTime();
      if (newest - updated > 3 * 86400000) add("warn", "P7", "Update PROGRESS.md; it is more than 3 days behind the newest commit.", "PROGRESS.md");
    }
    const blocked = section(progress, /^##\s+Blocked\b/i);
    if (blocked) {
      for (const l of blocked.split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !/^<!--/.test(x) && !/^none\.?$/i.test(x) && !/^[-*]\s*none\.?$/i.test(x))) {
        if (!/unblocks?/i.test(l)) add("warn", "P8", "Say what unblocks each blocked item in PROGRESS.md.", "PROGRESS.md");
      }
    }
  }

  /* ---------- C: CLAUDE.md / AGENTS.md drift ---------- */
  if (claude !== undefined && agents && !isClaudeImport(claude)) {
    const aCmds = new Set(commandsFrom(agents));
    const cCmds = new Set(commandsFrom(claude));
    const same = aCmds.size === cCmds.size && [...aCmds].every((c) => cCmds.has(c));
    if (!same) add("warn", "C1", "CLAUDE.md and AGENTS.md list different commands; keep them in step.", claudePath);
  }
  const nestedAgents = [...new Set([...tree, ...Object.keys(files)])].filter((p) => /(^|\/)AGENTS\.md$/.test(p) && p !== "AGENTS.md");
  const anyClaude = [...tree, ...Object.keys(files)].some((p) => /(^|\/)CLAUDE\.md$/.test(p));
  if (anyClaude) {
    for (const p of nestedAgents) {
      const dir = p.slice(0, p.lastIndexOf("/"));
      const sibling = `${dir}/CLAUDE.md`;
      if (!isClaudeImport(files[sibling])) add("warn", "C3", `Add ${sibling} containing \`@AGENTS.md\` next to ${p}.`, sibling);
    }
  }
  const choice = chooseSource({ "CLAUDE.md": files["CLAUDE.md"], "AGENTS.md": files["AGENTS.md"] });
  if (choice.source && files[choice.source] !== undefined) {
    const stale = inSync(choice.source, files[choice.source]!, files);
    for (const p of stale) if (has(p)) add("warn", "C4", `Regenerate ${p} from ${choice.source} (run sync-agents).`, p);
  }

  // Build-type checks T-* (step 7).
  const manifests: Record<string, string> = {};
  for (const [p, t] of Object.entries(files)) {
    if (/(^|\/)(package\.json|Dockerfile|docker-compose\.ya?ml|pyproject\.toml|requirements\.txt|go\.mod|Cargo\.toml|Gemfile|pubspec\.yaml|build\.gradle(?:\.kts)?|Podfile|app\.json|project\.godot)$/.test(p)) manifests[p] = t;
  }
  const types = detectBuildTypes([...new Set([...tree, ...Object.keys(files)])], manifests);
  out.push(...buildTypeFindings(types, input));

  return out;
}

/** Text line(s) for get_plan (DEC-34): ready, or the block count and up to 5 block messages. */
export function agentFilesText(findings: AgentFinding[]): string {
  const blocks = findings.filter((f) => f.level === "block");
  if (!blocks.length) return "Agent files: ready";
  return [`Agent files: ${blocks.length} blocking problems`, ...blocks.slice(0, 5).map((f) => `- ${f.code} ${f.message}`)].join("\n");
}

export function readiness(findings: AgentFinding[]): { ready: boolean; block: number; warn: number } {
  const block = findings.filter((f) => f.level === "block").length;
  const warn = findings.filter((f) => f.level === "warn").length;
  return { ready: block === 0, block, warn };
}
