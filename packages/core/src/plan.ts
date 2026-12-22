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

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
  owner?: string;
  doneWhen?: string;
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
  milestones: Milestone[];
  decisions: Decision[];
  outOfScope: string[];
  questions: Question[];
  log: LogEntry[];
}

export const SECTIONS = {
  goal: "Goal",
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
    const o = /^owner:\s*(.+)$/i.exec(p.trim());
    const d = /^done when:\s*(.+)$/i.exec(p.trim());
    if (o) ms.owner = o[1].trim();
    if (d) ms.doneWhen = d[1].trim();
  }
  return ms;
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
export function addMilestone(md: string, title: string, doneWhen?: string, owner = "unassigned"): { md: string; milestone: Milestone } {
  const plan = parsePlan(md);
  const n = Math.max(0, ...plan.milestones.map((m) => Number(m.id.slice(1)))) + 1;
  const milestone: Milestone = { id: `M${n}`, title: clean(title), done: false, owner, doneWhen: doneWhen ? clean(doneWhen) : undefined };
  const doc = splitDoc(md);
  appendBullet(getOrCreateSection(doc, "milestones"), `- [ ] **${milestone.id}** ${milestone.title} — owner: ${owner}${milestone.doneWhen ? ` — done when: ${milestone.doneWhen}` : ""}`);
  return { md: ensureTrailingNewline(joinDoc(doc)), milestone };
}
