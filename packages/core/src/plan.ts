/**
 * BUILD.md format (plain markdown, reads fine on GitHub):
 *
 *   # Project name
 *   ## Goal               free text
 *   ## Milestones         - [ ] **M1** Title — owner: name — done when: text
 *   ## Decisions          - **D1** (2026-12-05) text
 *   ## Out of scope       - text
 *   ## Open questions     - **Q1** [open] text (raised by x, date)
 *                         - **Q2** [answered] text — answer: text
 *   ## Agent log          - [ISO time] **author** M1 — summary (files: a, b)
 *
 * The parser is forgiving: unknown sections are preserved, and writers only
 * touch the section they own, so hand edits are never lost.
 */

export interface DesignItem {
  id: string;
  number: number;
  text: string;
}
export interface Milestone {
  id: string;
  title: string;
  done: boolean;
  owner?: string;
  doneWhen?: string;
  /** Design items (S1, S2...) this milestone delivers. */
  designItems?: string[];
  /** Runnable check: a test command in backticks or a URL. */
  check?: string;
  checkPassed?: boolean;
  checkAt?: string;
  /** Last failing check output tail (at most 2000 characters). */
  checkOutput?: string;
}
export interface Decision {
  id: string;
  number: number;
  date?: string;
  text: string;
}
export interface Question {
  id: string;
  number: number;
  status: "open" | "answered";
  text: string;
  raisedBy?: string;
  date?: string;
  answer?: string;
}
export interface LogEntry {
  time: string;
  author: string;
  milestone?: string;
  summary: string;
  files: string[];
}
export interface Plan {
  title: string;
  goal: string;
  design: DesignItem[];
  milestones: Milestone[];
  decisions: Decision[];
  outOfScope: string[];
  questions: Question[];
  log: LogEntry[];
}

export const SECTIONS = {
  goal: "Goal",
  design: "Design",
  milestones: "Milestones",
  decisions: "Decisions",
  outOfScope: "Out of scope",
  questions: "Open questions",
  log: "Agent log",
} as const;

type SectionKey = keyof typeof SECTIONS;

const norm = (s: string) => s.trim().toLowerCase();
const sectionKeyFor = (heading: string): SectionKey | undefined =>
  (Object.keys(SECTIONS) as SectionKey[]).find((k) => norm(SECTIONS[k]) === norm(heading));

/** Split a document into a preamble and `## ` sections, keeping raw lines. */
export interface RawDoc {
  preamble: string[];
  sections: { heading: string; lines: string[] }[];
}

export function splitDoc(md: string): RawDoc {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const doc: RawDoc = { preamble: [], sections: [] };
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const m = !inFence && /^##\s+(.+?)\s*$/.exec(line);
    if (m) doc.sections.push({ heading: m[1], lines: [] });
    else if (doc.sections.length) doc.sections[doc.sections.length - 1].lines.push(line);
    else doc.preamble.push(line);
  }
  return doc;
}

export function joinDoc(doc: RawDoc): string {
  const out: string[] = [...doc.preamble];
  for (const s of doc.sections) {
    out.push(`## ${s.heading}`, ...s.lines);
  }
  return out.join("\n");
}

const bullets = (lines: string[]) =>
  lines.filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => l.replace(/^\s*[-*]\s+/, "").trim());

function parseMilestone(raw: string): Milestone | undefined {
  const m = /^\[( |x|X)\]\s+\*\*(M\d+)\*\*\s+(.*)$/.exec(raw);
  if (!m) return undefined;
  const parts = m[3].split(/\s+—\s+/);
  const ms: Milestone = { id: m[2], title: parts[0].trim(), done: m[1].toLowerCase() === "x" };
  for (const p of parts.slice(1)) {
    const t = p.trim();
    const o = /^owner:\s*(.+)$/i.exec(t);
    const d = /^done when:\s*(.+)$/i.exec(t);
    const del = /^(?:delivers|delivers|design items?):\s*(.+)$/i.exec(t);
    const chk = /^check:\s*(.+)$/i.exec(t);
    const res = /^check result:\s*(pass|fail)(?:\s*\((\d{4}-\d{2}-\d{2})\))?/i.exec(t);
    const out = /^check output:\s*(.*)$/i.exec(t);
    if (o) ms.owner = o[1].trim();
    if (d) ms.doneWhen = d[1].trim();
    if (del) ms.designItems = [...new Set([...del[1].matchAll(/\bS\d+\b/g)].map((x) => x[0]))];
    if (chk) ms.check = chk[1].trim();
    if (res) { ms.checkPassed = res[1].toLowerCase() === "pass"; if (res[2]) ms.checkAt = res[2]; }
    if (out) ms.checkOutput = out[1].trim();
  }
  return ms;
}

function parseDesign(raw: string): DesignItem | undefined {
  const m = /^\*\*(S\d+)\*\*\s*[—:-]?\s*(.*)$/.exec(raw);
  if (!m) return undefined;
  return { id: m[1], number: Number(m[1].slice(1)), text: m[2].trim() };
}

function parseDecision(raw: string): Decision | undefined {
  const m = /^\*\*D(\d+)\*\*\s*(?:\((\d{4}-\d{2}-\d{2})\))?\s*[—:-]?\s*(.*)$/.exec(raw);
  if (!m) return undefined;
  return { id: `D${m[1]}`, number: Number(m[1]), date: m[2], text: m[3].trim() };
}

function parseQuestion(raw: string): Question | undefined {
  const m = /^\*\*Q(\d+)\*\*\s*\[(open|answered)\]\s*(.*)$/.exec(raw);
  if (!m) return undefined;
  let text = m[3];
  const q: Question = { id: `Q${m[1]}`, number: Number(m[1]), status: m[2] as "open" | "answered", text };
  const ans = /\s+—\s+answer:\s*(.*)$/.exec(text);
  if (ans) {
    q.answer = ans[1].trim();
    text = text.slice(0, ans.index);
  }
  const by = /\s+\(raised by ([^,)]+)(?:,\s*(\d{4}-\d{2}-\d{2}))?\)\s*$/.exec(text);
  if (by) {
    q.raisedBy = by[1].trim();
    q.date = by[2];
    text = text.slice(0, by.index);
  }
  q.text = text.trim();
  return q;
}

export function parseLogLine(raw: string): LogEntry | undefined {
  const m = /^\[([^\]]+)\]\s+\*\*(.+?)\*\*\s+(?:(M\d+)\s+)?—\s+(.*)$/.exec(raw);
  if (!m) return undefined;
  let summary = m[4];
  let files: string[] = [];
  const f = /\s+\(files:\s*([^)]*)\)\s*$/.exec(summary);
  if (f) {
    files = f[1].split(",").map((s) => s.trim()).filter(Boolean);
    summary = summary.slice(0, f.index);
  }
  return { time: m[1], author: m[2], milestone: m[3], summary: summary.trim(), files };
}

export function parsePlan(md: string): Plan {
  const doc = splitDoc(md);
  const titleLine = doc.preamble.find((l) => /^#\s+/.test(l));
  const plan: Plan = {
    title: titleLine ? titleLine.replace(/^#\s+/, "").trim() : "Untitled",
    goal: "",
    design: [],
    milestones: [],
    decisions: [],
    outOfScope: [],
    questions: [],
    log: [],
  };
  for (const s of doc.sections) {
    const key = sectionKeyFor(s.heading);
    if (!key) continue;
    switch (key) {
      case "goal":
        plan.goal = s.lines.join("\n").trim();
        break;
      case "design":
        plan.design = bullets(s.lines).map(parseDesign).filter((x): x is DesignItem => !!x);
        break;
      case "milestones":
        plan.milestones = bullets(s.lines).map(parseMilestone).filter((x): x is Milestone => !!x);
        break;
      case "decisions":
        plan.decisions = bullets(s.lines).map(parseDecision).filter((x): x is Decision => !!x);
        break;
      case "outOfScope":
        plan.outOfScope = bullets(s.lines);
        break;
      case "questions":
        plan.questions = bullets(s.lines).map(parseQuestion).filter((x): x is Question => !!x);
        break;
      case "log":
        plan.log = bullets(s.lines).map(parseLogLine).filter((x): x is LogEntry => !!x);
        break;
    }
  }
  return plan;
}

export function progress(plan: Plan): { done: number; total: number; percent: number } {
  const total = plan.milestones.length;
  const done = plan.milestones.filter((m) => m.done).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** True when a milestone check is a runnable test command (in backticks) or an http(s) URL. */
export function isRunnableCheck(check: string | undefined): boolean {
  if (!check) return false;
  const t = check.trim();
  return /^https?:\/\/\S+$/i.test(t) || /`[^`]+`/.test(t) || /^(npm|node|npx|pnpm|yarn|pytest|python|cargo|go|make|bash|sh)\b/.test(t);
}

/** Extract the runnable part of a check (the command in backticks or the URL). */
export function checkCommand(check: string | undefined): string {
  if (!check) return "";
  const t = check.trim();
  const m = /`([^`]+)`/.exec(t);
  if (m) return m[1].trim();
  return t;
}

/**
 * Milestones whose step PROGRESS.md doesn't show as done, so a passing check says nothing about them yet: two steps
 * can share one test command. Empty when PROGRESS.md isn't this plan's table of steps (no row with a milestone's title).
 * The workflow template plan-check.yml.tmpl has the same rule.
 */
export function notBuiltYet(progressMd: string | undefined, milestones: Pick<Milestone, "id" | "title">[]): Set<string> {
  const plain = (t: string) => t.replace(/[`*_]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const rows = new Map<string, { text: string; done: boolean }>();
  let status = -1;
  for (const l of (progressMd ?? "").split(/\r?\n/)) {
    const cells = l.split("|");
    if (/^\|\s*Step\s*\|/i.test(l)) status = cells.findIndex((c) => /^\s*status\s*$/i.test(c));
    const n = /^\|\s*(?:Step\s+)?(\d+)\b/i.exec(l)?.[1];
    if (n && status > 0 && !rows.has(`M${n}`)) rows.set(`M${n}`, { text: plain(l), done: /^\W*(done|completed?|passed)\b/i.test(cells[status] ?? "") });
  }
  if (!milestones.some((m) => plain(m.title) && rows.get(m.id)?.text.includes(plain(m.title)))) return new Set();
  return new Set(milestones.filter((m) => !rows.get(m.id)?.done).map((m) => m.id));
}

/** Why a milestone is not ready to be marked done (empty when it is ready). */
export function milestoneMissing(plan: Plan, m: Milestone): string[] {
  const missing: string[] = [];
  if (plan.design.length || m.designItems?.length || m.check) {
    if (!isRunnableCheck(m.check)) missing.push("no runnable check (test command in backticks or URL)");
    for (const id of m.designItems ?? []) if (!plan.design.some((d) => d.id === id)) missing.push(`design item ${id} does not exist`);
    if (!m.designItems?.length) missing.push("no design items listed (delivers: S#)");
    if (!m.checkPassed) missing.push("check has not passed");
  }
  return missing;
}

/** Which design items are built: every milestone that delivers an item is done. */
export function designProgress(plan: Plan): { id: string; text: string; built: boolean; milestones: string[] }[] {
  return plan.design.map((d) => {
    const ms = plan.milestones.filter((m) => (m.designItems ?? []).includes(d.id));
    return { id: d.id, text: d.text, built: ms.length > 0 && ms.every((m) => m.done), milestones: ms.map((m) => m.id) };
  });
}

/** The next thing to build: a failing/unrun check, or the next unbuilt design item. */
export function nextTask(plan: Plan): string {
  const failing = plan.milestones.find((m) => !m.done && isRunnableCheck(m.check) && m.checkPassed !== true);
  if (failing) {
    const extra = milestoneMissing(plan, failing).filter((x) => x !== "check has not passed" && x !== "check has not passed");
    return `Milestone ${failing.id} ${failing.title}: check ${checkCommand(failing.check)} has not passed${extra.length ? ` (${extra.join("; ")})` : ""}.`;
  }
  const unbuilt = designProgress(plan).find((d) => !d.built);
  if (unbuilt) return `Design item ${unbuilt.id}: ${unbuilt.text}${unbuilt.milestones.length ? ` (delivered by ${unbuilt.milestones.join(", ")})` : " (no milestone delivers it yet)"}.`;
  const open = plan.milestones.find((m) => !m.done);
  if (open) return `Milestone ${open.id} ${open.title}${open.check ? `: check ${checkCommand(open.check)}` : ""}.`;
  return "All milestones and design items are built.";
}

/** nextTask plus the last failing check's output tail, for agents that need to see why it failed. */
export function nextTaskDetail(plan: Plan): string {
  const base = nextTask(plan);
  const m = plan.milestones.find((x) => !x.done && x.checkPassed === false && x.checkOutput && base.includes(x.id));
  return m?.checkOutput ? `${base} Last output: ${m.checkOutput}` : base;
}

/* ------------------------------ writers ------------------------------ */

function getOrCreateSection(doc: RawDoc, key: SectionKey) {
  let s = doc.sections.find((x) => sectionKeyFor(x.heading) === key);
  if (!s) {
    s = { heading: SECTIONS[key], lines: [""] };
    doc.sections.push(s);
  }
  return s;
}

/** Append a bullet after the last bullet (or at the end) of a section. */
function appendBullet(s: { lines: string[] }, bullet: string) {
  let last = -1;
  s.lines.forEach((l, i) => {
    if (/^\s*[-*]\s+/.test(l)) last = i;
  });
  if (last >= 0) s.lines.splice(last + 1, 0, bullet);
  else {
    // trim trailing blanks, add bullet, then a blank separator
    while (s.lines.length && s.lines[s.lines.length - 1].trim() === "") s.lines.pop();
    s.lines.push("", bullet, "");
  }
}

const clean = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();

export function formatLogEntry(e: LogEntry): string {
  const files = e.files.length ? ` (files: ${e.files.join(", ")})` : "";
  return `- [${e.time}] **${clean(e.author)}** ${e.milestone ? e.milestone + " " : ""}— ${clean(e.summary)}${files}`;
}

export function appendLog(md: string, entry: LogEntry): string {
  const doc = splitDoc(md);
  appendBullet(getOrCreateSection(doc, "log"), formatLogEntry(entry));
  return ensureTrailingNewline(joinDoc(doc));
}

export function nextNumber(plan: Plan, kind: "decisions" | "questions"): number {
  const nums = plan[kind].map((x) => x.number);
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

export function formatQuestion(q: Question): string {
  const by = q.raisedBy ? ` (raised by ${clean(q.raisedBy)}${q.date ? ", " + q.date : ""})` : "";
  const ans = q.answer ? ` — answer: ${clean(q.answer)}` : "";
  return `- **${q.id}** [${q.status}] ${clean(q.text)}${by}${ans}`;
}

export function addQuestion(md: string, text: string, raisedBy: string, date: string): { md: string; question: Question } {
  const plan = parsePlan(md);
  const number = nextNumber(plan, "questions");
  const question: Question = { id: `Q${number}`, number, status: "open", text: clean(text), raisedBy, date };
  const doc = splitDoc(md);
  appendBullet(getOrCreateSection(doc, "questions"), formatQuestion(question));
  return { md: ensureTrailingNewline(joinDoc(doc)), question };
}

export function formatDecision(d: Decision): string {
  return `- **${d.id}**${d.date ? ` (${d.date})` : ""} ${clean(d.text)}`;
}

export function addDecision(md: string, text: string, date: string): { md: string; decision: Decision } {
  const plan = parsePlan(md);
  const number = nextNumber(plan, "decisions");
  const decision: Decision = { id: `D${number}`, number, date, text: clean(text) };
  const doc = splitDoc(md);
  appendBullet(getOrCreateSection(doc, "decisions"), formatDecision(decision));
  return { md: ensureTrailingNewline(joinDoc(doc)), decision };
}

export function formatDesignItem(d: DesignItem): string {
  return `- **${d.id}** ${clean(d.text)}`;
}

export function addDesignItem(md: string, text: string): { md: string; item: DesignItem } {
  const plan = parsePlan(md);
  const n = Math.max(0, ...plan.design.map((d) => d.number)) + 1;
  const item: DesignItem = { id: `S${n}`, number: n, text: clean(text) };
  const doc = splitDoc(md);
  appendBullet(getOrCreateSection(doc, "design"), formatDesignItem(item));
  return { md: ensureTrailingNewline(joinDoc(doc)), item };
}

function formatMilestoneLine(m: Milestone): string {
  const parts = [`- [${m.done ? "x" : " "}] **${m.id}** ${clean(m.title)}`];
  if (m.owner) parts.push(`owner: ${clean(m.owner)}`);
  if (m.designItems?.length) parts.push(`delivers: ${m.designItems.join(", ")}`);
  if (m.check) parts.push(`check: ${clean(m.check)}`);
  if (m.checkPassed !== undefined) parts.push(`check result: ${m.checkPassed ? "pass" : "fail"}${m.checkAt ? ` (${m.checkAt})` : ""}`);
  if (m.checkOutput) parts.push(`check output: ${clean(m.checkOutput)}`);
  if (m.doneWhen) parts.push(`done when: ${clean(m.doneWhen)}`);
  return parts.join(" — ");
}

/** Record a milestone's check result. It is ticked only when the check passed and its design items exist. */
export function setMilestoneCheck(md: string, id: string, passed: boolean, date = new Date().toISOString().slice(0, 10), outputTail?: string): string {
  const plan = parsePlan(md);
  const m = plan.milestones.find((x) => x.id === id);
  if (!m) throw new Error(`No milestone ${id} in plan`);
  if (!isRunnableCheck(m.check)) throw new Error(`Milestone ${id} has no runnable check`);
  m.checkPassed = passed;
  m.checkAt = date;
  if (passed) delete m.checkOutput;
  else if (outputTail !== undefined) m.checkOutput = outputTail.slice(-2000);
  const missingItems = (m.designItems ?? []).filter((d) => !plan.design.some((x) => x.id === d));
  const noItems = plan.design.length > 0 && !(m.designItems ?? []).length;
  m.done = passed && missingItems.length === 0 && !noItems;
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const idx = lines.findIndex((l) => new RegExp(`^\\s*[-*]\\s+\\[[ xX]\\]\\s+\\*\\*${id}\\*\\*`).test(l));
  if (idx >= 0) lines[idx] = formatMilestoneLine(m);
  return ensureTrailingNewline(lines.join("\n"));
}

/** Mark a milestone done/undone by rewriting only its checkbox. */
export function setMilestoneDone(md: string, id: string, done: boolean): string {
  const re = new RegExp(`^(\\s*[-*]\\s+)\\[[ xX]\\](\\s+\\*\\*${id}\\*\\*)`, "m");
  if (!re.test(md)) throw new Error(`No milestone ${id} in plan`);
  return md.replace(re, `$1[${done ? "x" : " "}]$2`);
}

/** Resolve an open question in place. */
export function answerQuestion(md: string, id: string, answer: string): string {
  const plan = parsePlan(md);
  const q = plan.questions.find((x) => x.id === id);
  if (!q) throw new Error(`No question ${id} in plan`);
  const doc = splitDoc(md);
  const s = getOrCreateSection(doc, "questions");
  const idx = s.lines.findIndex((l) => new RegExp(`^\\s*[-*]\\s+\\*\\*${id}\\*\\*`).test(l));
  s.lines[idx] = formatQuestion({ ...q, status: "answered", answer });
  return ensureTrailingNewline(joinDoc(doc));
}

function ensureTrailingNewline(s: string) {
  return s.endsWith("\n") ? s : s + "\n";
}

/** The work order block get_plan starts with: the next milestone, what it delivers, its check, cited decisions, out of scope and rules. */
/** The next open milestone with its check, the Design items it delivers and the decisions it names. */
export function nextWork(plan: Plan) {
  const m = plan.milestones.find((x) => !x.done);
  if (!m) return undefined;
  const items = plan.design.filter((d) => (m.designItems ?? []).includes(d.id));
  const text = [m.title, m.doneWhen ?? "", m.check ?? "", ...items.map((d) => d.text)].join(" ");
  const cited = [...new Set([...text.matchAll(/\b(?:DEC-|D)(\d+)\b/g)].map((x) => `D${x[1]}`))];
  return { milestone: m, items, decisions: plan.decisions.filter((d) => cited.includes(d.id)), check: isRunnableCheck(m.check) ? checkCommand(m.check) : undefined };
}

export function workOrder(plan: Plan): string {
  const work = nextWork(plan);
  if (!work) return "";
  const { milestone: m, items, decisions } = work;
  const check = work.check ?? "none";
  const lines = [
    "## Work order",
    `Milestone: ${m.id} ${m.title}`,
    "Delivers Design items:",
    ...(items.length ? items.map((d) => `- ${d.id}: ${d.text}`) : ["- (none listed)"]),
    `Check: ${check}`,
    ...(decisions.length ? ["Decisions:", ...decisions.map((d) => `- ${d.id}: ${d.text}`)] : []),
    "Out of scope:",
    ...(plan.outOfScope.length ? plan.outOfScope.map((o) => `- ${o}`) : ["- (none)"]),
    "Rules:",
    `- Write ${m.id} to .onplan/current-milestone when you start it.`,
    "- One milestone per PR.",
    `- The PR title starts with "${m.id}:".`,
    "- Run the check before you stop.",
    "- If the plan doesn't settle a choice, call raise_question and stop that milestone instead of guessing.",
  ];
  return lines.join("\n");
}

/** Short plain-words summary for agents that only need the headline. */
export function summarize(plan: Plan): string {
  const p = progress(plan);
  const open = plan.questions.filter((q) => q.status === "open");
  const next = plan.milestones.find((m) => !m.done);
  return [
    `${plan.title}: ${p.done}/${p.total} milestones done (${p.percent}%).`,
    next ? `Current milestone: ${next.id} ${next.title}${next.doneWhen ? ` (done when ${next.doneWhen})` : ""}.` : "All milestones done.",
    `${plan.decisions.length} decisions, ${plan.outOfScope.length} out-of-scope items, ${open.length} open questions.`,
  ].join(" ");
}

export const SKELETON = (title: string, goal = "Describe what this build is for, in one or two sentences.") => `# ${title}

## Goal

${goal}

## Design

- **S1** What the product does, in one specific sentence a code change could clearly break.

## Milestones

- [ ] **M1** First milestone — owner: you — done when: you can describe the finish line

## Decisions

- **D1** (${new Date().toISOString().slice(0, 10)}) Record choices here so agents and teammates stop re-litigating them.

## Out of scope

- Things this build will not do (agents will not build these).

## Open questions

## Agent log
`;

/* ------------- hosted mode: swap a section's bullets wholesale ------------- */

function replaceBullets(md: string, key: SectionKey, bullets: string[]): string {
  const doc = splitDoc(md);
  const s = getOrCreateSection(doc, key);
  s.lines = ["", ...bullets, ""];
  return ensureTrailingNewline(joinDoc(doc));
}

/** Return md with its Agent log replaced by the given entries. */
export function withLog(md: string, log: LogEntry[]): string {
  return replaceBullets(md, "log", log.map(formatLogEntry));
}

/** Return md with its Open questions replaced by the given questions. */
export function withQuestions(md: string, questions: Question[]): string {
  return replaceBullets(md, "questions", questions.map(formatQuestion));
}

/** Append a milestone with the next free M number. */
export function addMilestone(md: string, title: string, doneWhen?: string, owner = "unassigned", opts: { designItems?: string[]; check?: string } = {}): { md: string; milestone: Milestone } {
  const plan = parsePlan(md);
  const n = Math.max(0, ...plan.milestones.map((m) => Number(m.id.slice(1)))) + 1;
  const milestone: Milestone = { id: `M${n}`, title: clean(title), done: false, owner, doneWhen: doneWhen ? clean(doneWhen) : undefined, ...(opts.designItems?.length ? { designItems: opts.designItems } : {}), ...(opts.check ? { check: opts.check } : {}) };
  const doc = splitDoc(md);
  appendBullet(getOrCreateSection(doc, "milestones"), formatMilestoneLine(milestone));
  return { md: ensureTrailingNewline(joinDoc(doc)), milestone };
}
