import { lintCoverage, type CoverageKind } from "./coverage.js";
import { APP_FIELD, PlanFiles, STEP_FIELDS, Step, backticked, decisionIds, looksLikePath, parseSteps, requirementIds, sections, withoutFences } from "./planfiles.js";

export interface Finding {
  rule: "slot" | "files" | "either" | "schema" | "lockfile" | "gitignore" | "cover" | "open" | "trace" | "rebuild" | "baseline" | "launch" | "app" | "cover" | "plancheck";
  /** block: the plan can't pass; every finding also becomes a choice item. */
  level: "block" | "warn";
  where: string;
  text: string;
  step?: number;
}

/** SPEC.md sections a plan must have, so exact strings and data shapes have a place to be written. */
export const REQUIRED_SPEC_SECTIONS = ["Purpose", "Requirements", "Interfaces", "Exact strings", "Data shapes", "Edge cases and failure modes"];

/** Phrases that hand a choice to the builder. Whole words or phrases, any case. */
export const CHOICE_PHRASES = [
  "choose", "decide", "pick", "e.g.", "for example", "such as", "as needed", "if needed", "appropriate", "tbd", "todo",
  "if it fits", "or similar", "something like", "optional", "not decided yet", "either", "whichever", "and/or", "or equivalent", "or another",
];

const phraseRe = new RegExp(`(^|[^\\w])(${CHOICE_PHRASES.map((p) => p.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})(?=$|[^\\w])`, "i");
/** "(A or B)": a parenthesis offering alternatives. */
const parenOrRe = /\([^()]*\S\s+or\s+\S[^()]*\)/i;

const LOCKFILES: Record<string, string[]> = {
  "package.json": ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb"],
  "pyproject.toml": ["poetry.lock", "uv.lock", "pdm.lock"],
  "Cargo.toml": ["Cargo.lock"],
  "go.mod": ["go.sum"],
  Gemfile: ["Gemfile.lock"],
  "composer.json": ["composer.lock"],
};

export interface LintOptions {
  /** Paths that already exist in the repo (empty for a new project). */
  repoTree?: string[];
  /** A plan for an existing repo that was surveyed (DEC-103): SPEC.md needs What exists, Step 1 is the baseline (DEC-104). */
  repoMap?: { testCommand?: string };
  /** A web, mobile or game build: every step says what must work in the running app, for the checker (DEC-110). */
  appBuild?: boolean;
  /** A new game or app: SPEC.md covers every topic of its checklist (coverage.ts). */
  coverage?: CoverageKind;
}

/** Hosts a plan can launch on: the name as the plan would write it. */
export const LAUNCH_HOSTS = ["Coolify", "Railway", "Render", "Fly.io", "Vercel", "Netlify", "Heroku", "DigitalOcean App Platform", "Cloudflare Pages"];

/** The host SPEC.md's Tech stack says the app runs on, when it names one and doesn't leave the launch for later. */
export function launchHost(spec: string): string | undefined {
  const line = /^\s*[-*]\s*Hosting[^:\n]*:\s*(.+)$/im.exec(withoutFences(spec))?.[1] ?? "";
  if (!line || /not decided|\bnone\b|\blater\b|no step deploys/i.test(line)) return undefined;
  return LAUNCH_HOSTS.find((h) => new RegExp(`\\b${h.replace(/[.]/g, "\\.")}\\b`, "i").test(line));
}

/** The SPEC.md section a repo plan lists the repo map's F items in. */
export const WHAT_EXISTS = "What exists";

function scanChoice(text: string): string | undefined {
  const clean = text.replace(/`[^`]*`/g, "``");
  const m = phraseRe.exec(clean);
  if (m) return m[2];
  const p = parenOrRe.exec(clean);
  return p ? p[0] : undefined;
}

export function lintPlanFiles(files: PlanFiles, opts: LintOptions = {}): Finding[] {
  const out: Finding[] = [];
  const tree = new Set((opts.repoTree ?? []).map((p) => p.replace(/\\/g, "/")));
  const steps = parseSteps(files["BUILD_STEPS.md"]);
  const spec = files["SPEC.md"];
  const specSections = sections(withoutFences(spec));
  const headings = specSections.map((s) => s.heading.toLowerCase());

  if (!steps.length) out.push({ rule: "slot", level: "block", where: "BUILD_STEPS.md", text: 'No steps found. Each step starts with "## Step N: title".' });
  for (const h of REQUIRED_SPEC_SECTIONS) {
    if (!headings.includes(h.toLowerCase())) out.push({ rule: "slot", level: "block", where: "SPEC.md", text: `Missing section "## ${h}".` });
  }
  for (const s of specSections) {
    if (REQUIRED_SPEC_SECTIONS.map((h) => h.toLowerCase()).includes(s.heading.toLowerCase()) && !s.body.trim()) {
      out.push({ rule: "slot", level: "block", where: `SPEC.md: ${s.heading}`, text: `Section "${s.heading}" is empty. Write "None." only if the project truly has none.` });
    }
  }
  if (!/^## Commands/m.test(files["AGENTS.md"])) out.push({ rule: "slot", level: "block", where: "AGENTS.md", text: 'Missing "## Commands".' });
  if (opts.repoMap) {
    const we = specSections.find((s) => s.heading.toLowerCase() === WHAT_EXISTS.toLowerCase());
    if (!we) out.push({ rule: "slot", level: "block", where: "SPEC.md", text: `Missing section "## ${WHAT_EXISTS}": a plan for an existing repo lists what the repo already has (the F ids in REPO_MAP.md).` });
    else if (!/\bF\d+\b/.test(we.body)) out.push({ rule: "slot", level: "block", where: `SPEC.md: ${WHAT_EXISTS}`, text: `Section "${WHAT_EXISTS}" names no F id from REPO_MAP.md.` });
    const first = steps.find((st) => st.n === 1);
    const test = opts.repoMap.testCommand?.trim();
    if (first && test) {
      const onlyProgress = first.files.length > 0 && first.files.every((f) => f === "PROGRESS.md");
      if (!/^baseline\b/i.test(first.title) || !onlyProgress || !(first.fields.Check ?? "").includes(test)) {
        out.push({ rule: "baseline", level: "block", where: "BUILD_STEPS.md: step 1", step: 1, text: `Step 1 of a plan for an existing repo is "Baseline: the existing tests pass": Files \`PROGRESS.md\` only, Check \`${test}\`. It proves the check works before anything changes.` });
      }
    } else if (first && !/^add a test command\b/i.test(first.title)) {
      out.push({ rule: "baseline", level: "block", where: "BUILD_STEPS.md: step 1", step: 1, text: 'The repo has no test command, so Step 1 is "Add a test command": one smoke test, and its command is the Check.' });
    }
  }

  // Every step: every slot filled.
  const created = new Set<string>(tree);
  const dirs = new Set<string>();
  for (const st of steps) {
    const where = `BUILD_STEPS.md: step ${st.n}`;
    for (const f of STEP_FIELDS) {
      if (!st.fields[f] || !st.fields[f]!.trim()) out.push({ rule: "slot", level: "block", where, step: st.n, text: `The ${f} line is missing or empty.` });
    }
    if (st.fields.Files && !st.files.length) out.push({ rule: "slot", level: "block", where, step: st.n, text: "The Files line names no file in backticks." });
    if (st.fields.Check && !/`[^`]+`/.test(st.fields.Check)) out.push({ rule: "slot", level: "block", where, step: st.n, text: "The Check line has no command in backticks." });

    // A repo plan never marks a file that already exists as new: that step would rebuild it.
    if (opts.repoMap) {
      for (const m of (st.fields.Files ?? "").matchAll(/`([^`]+)`\s*\(new\)/gi)) {
        const p = m[1].replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
        if (tree.has(p)) out.push({ rule: "rebuild", level: "block", where, step: st.n, text: `\`${p}\` is marked (new) but the repo already has it. Change it in place, or plan a new file.` });
      }
    }
    for (const p of st.files) {
      created.add(p.replace(/\/$/, ""));
      if (p.endsWith("/")) dirs.add(p.replace(/\/$/, ""));
    }
    // Files-list check: a path a step's lines use must be in its Files, an earlier step's Files, or the repo.
    for (const f of ["Goal", "Do", "Interfaces", "Check", "Tests"] as const) {
      for (const tok of backticked(st.fields[f] ?? "").filter(looksLikePath)) {
        const p = tok.replace(/\/$/, "");
        const all = [...created];
        const known =
          created.has(p) ||
          all.some((c) => p.startsWith(`${c}/`) || c.startsWith(`${p}/`)) ||
          // a bare file name (fixture page, config) under a folder some step creates
          (!p.includes("/") && all.some((c) => c.endsWith(`/${p}`) || dirs.has(c)));
        if (!known) out.push({ rule: "files", level: "block", where, step: st.n, text: `\`${tok}\` is used on the ${f} line but no step up to this one lists it under Files, and the repo doesn't have it.` });
      }
    }
    // Choice-handing phrases on step lines block.
    for (const f of ["Goal", "Files", "Interfaces", "Do", "Check"] as const) {
      const hit = scanChoice(st.fields[f] ?? "");
      if (hit) out.push({ rule: hit === "not decided yet" ? "open" : "either", level: "block", where, step: st.n, text: `The ${f} line leaves a choice open: "${hit}".` });
    }
  }

  // SPEC prose: candidates the person can dismiss.
  for (const s of specSections) {
    if (/open questions/i.test(s.heading)) continue;
    for (const line of s.body.split("\n")) {
      if (/^>/.test(line.trim())) continue;
      const hit = scanChoice(line);
      if (hit) out.push({ rule: hit === "not decided yet" ? "open" : "either", level: hit === "not decided yet" ? "block" : "warn", where: `SPEC.md: ${s.heading}`, text: `"${line.trim().slice(0, 160)}" may leave a choice open ("${hit}").` });
    }
  }

  // Requirements covered, decision ids real.
  const decIds = new Set(decisionIds(files["DECISIONS.md"]));
  for (const r of requirementIds(spec)) {
    if (!steps.some((st) => new RegExp(`\\b${r}\\b`).test(st.fields.Covers ?? ""))) out.push({ rule: "cover", level: "block", where: "SPEC.md: Requirements", text: `${r} is not in any step's Covers line.` });
  }
  for (const st of steps) {
    for (const id of (st.fields.Decisions ?? "").match(/DEC-\d+/g) ?? []) {
      if (!decIds.has(id)) out.push({ rule: "cover", level: "block", where: `BUILD_STEPS.md: step ${st.n}`, step: st.n, text: `${id} is on the Decisions line but not in DECISIONS.md.` });
    }
  }

  // Lockfile and .gitignore for anything the plan creates.
  for (const [manifest, locks] of Object.entries(LOCKFILES)) {
    const has = (n: string) => [...created].some((p) => p === n || p.endsWith(`/${n}`));
    if (has(manifest) && !locks.some(has)) out.push({ rule: "lockfile", level: "block", where: "BUILD_STEPS.md", text: `A step creates ${manifest} but no step creates its lock file (${locks.join(" or ")}), so installs aren't repeatable.` });
  }
  if (!created.has(".gitignore")) out.push({ rule: "gitignore", level: "block", where: "BUILD_STEPS.md", text: "No step creates .gitignore and the repo has none; dependency and build folders would be committed." });

  // Schemas for data that crosses steps.
  const shapesBody = specSections.find((s) => s.heading.toLowerCase() === "data shapes")?.body ?? "";
  const defined = new Set<string>();
  const allText = [shapesBody, specSections.find((s) => s.heading.toLowerCase() === "interfaces")?.body ?? "", ...steps.map((s) => s.fields.Interfaces ?? "")].join("\n");
  for (const line of allText.split("\n")) {
    if (!/[{|]|:\s*\w/.test(line)) continue;
    for (const tok of backticked(line)) {
      const name = /^([A-Z][\w.]*)/.exec(tok)?.[1];
      if (name) defined.add(name.split(/[(<:\s]/)[0]);
    }
    const lead = /^\s*-\s*\*?\*?`?([A-Z][\w.]*)`?\*?\*?\s*[:=]/.exec(line);
    if (lead) defined.add(lead[1]);
  }
  const uses = new Map<string, Set<number>>();
  for (const st of steps) {
    for (const f of ["Goal", "Do", "Interfaces", "Tests"] as const) {
      for (const tok of backticked(st.fields[f] ?? "")) {
        const m = /^([A-Z][a-z0-9]+[A-Z][\w]*(?:\.[\w]+)?)$/.exec(tok);
        if (m) (uses.get(m[1]) ?? uses.set(m[1], new Set()).get(m[1])!).add(st.n);
      }
    }
  }
  for (const [name, inSteps] of uses) {
    if (inSteps.size >= 2 && !defined.has(name) && !defined.has(name.split(".")[0])) {
      out.push({ rule: "schema", level: "block", where: "SPEC.md: Data shapes", text: `\`${name}\` is used in steps ${[...inSteps].join(", ")} but its fields and types are written nowhere.` });
    }
  }
  // A web, mobile or game build: each step says what the checker must see working in the running app.
  if (opts.appBuild && steps.length) {
    for (const st of steps) {
      if (!(st.fields[APP_FIELD] ?? "").trim()) out.push({ rule: "app", level: "block", where: `BUILD_STEPS.md: step ${st.n}`, step: st.n, text: `The ${APP_FIELD} line is missing: number what a person must see working in the running app once this step is built, each one something a checker can do in a browser and see ("1. Pressing Attack moves every bought unit toward the gate."). Write "None: nothing new to see in the app." only for a step that changes nothing on screen.` });
    }
    if (steps.every((st) => /^none\b/i.test((st.fields[APP_FIELD] ?? "").trim()))) out.push({ rule: "app", level: "block", where: "BUILD_STEPS.md", text: `No step says what must work in the running app, so nothing checks the app itself. The steps that add screens or play need numbered ${APP_FIELD} criteria.` });
  }

  if (opts.coverage) out.push(...lintCoverage(files["SPEC.md"] ?? "", opts.coverage));

  // A plan that names where the app runs ends with the launch, checked at the address it is served at.
  const host = launchHost(spec);
  if (host && steps.length && !steps.some((st) => /`https:\/\/[^`\s]+`/.test(st.fields.Check ?? ""))) {
    const last = steps[steps.length - 1].n;
    out.push({
      rule: "launch",
      level: "block",
      where: "BUILD_STEPS.md",
      text: `The plan says it runs on ${host}, but no step launches it. Add a last step, "Step ${last + 1}: Launch on ${host}": Files the \`Dockerfile\` ${host} builds the app from, Check the https address the app is served at in backticks (onplan's milestone check waits for the deploy and passes when that address answers), and Needs a person: create the app on ${host} from this repo's default branch, with that address.`,
    });
  }
  return out;
}

export const blocking = (f: Finding[]) => f.filter((x) => x.level === "block");
export type { Step };
