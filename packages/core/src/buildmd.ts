import { checkCommand, isRunnableCheck, parsePlan } from "./plan.js";

const withoutFences = (md: string) => md.replace(/```[\s\S]*?```/g, "");

function sections(md: string): { heading: string; body: string }[] {
  const out: { heading: string; body: string }[] = [];
  const marks = [...md.matchAll(/^## (.+)$/gm)];
  marks.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index ?? md.length : md.length;
    out.push({ heading: m[1].trim(), body: md.slice(start, end).trim() });
  });
  return out;
}

interface Step { n: number; title: string; fields: Record<string, string> }
function parseSteps(buildSteps: string): Step[] {
  const out: Step[] = [];
  for (const part of withoutFences(buildSteps).split(/^## Step\s+/m).slice(1)) {
    const head = /^(\d+)\s*[:.]\s*(.*)$/m.exec(part);
    if (!head) continue;
    const fields: Record<string, string> = {};
    for (const line of part.split("\n").slice(1)) {
      const m = /^-\s+\*\*([^*:]+):\*\*\s*(.*)$/.exec(line.trim());
      if (m) fields[m[1].trim()] = m[2].trim();
    }
    out.push({ n: Number(head[1]), title: head[2].trim(), fields });
  }
  return out;
}

export interface BuildMdInput {
  specMd: string;
  buildStepsMd: string;
  decisionsMd: string;
  today: string;
}

export interface BuildMdResult {
  md: string;
  /** Blocking gaps found while converting the plan files. */
  gaps: string[];
}

function sectionBody(md: string, heading: string): string {
  const clean = withoutFences(md);
  return sections(clean).find((s) => s.heading.trim().toLowerCase() === heading.toLowerCase())?.body ?? "";
}

function designFromSpec(specMd: string): { id: string; text: string }[] {
  const existing = sectionBody(specMd, "Design");
  const fromDesign: { id: string; text: string }[] = [];
  for (const line of existing.split("\n")) {
    const m = /^\s*[-*]\s+\*\*(S\d+)\*\*\s*[—:-]?\s*(.*)$/.exec(line);
    if (m) fromDesign.push({ id: m[1], text: m[2].trim() });
  }
  if (fromDesign.length) return fromDesign;
  const reqs = sectionBody(specMd, "Requirements");
  const out: { id: string; text: string }[] = [];
  for (const line of reqs.split("\n")) {
    const m = /^\s*[-*]\s+\*\*(R\d+)\*\*\s*(.*)$/.exec(line);
    if (!m) continue;
    const text = m[2]
      .replace(/\s+—\s+check:.*$/i, "")
      .replace(/\s*\((?:S\d+|E\d+|DEC-\d+|existing plan)[^)]*\)\s*$/i, "")
      .trim();
    out.push({ id: m[1].replace(/^R/, "S"), text });
  }
  return out;
}

function decisionLines(decisionsMd: string): { id: string; number: number; text: string }[] {
  const out: { id: string; number: number; text: string }[] = [];
  for (const line of decisionsMd.split(/\r?\n/)) {
    const m = /\*\*(DEC-(\d+))\*\*/.exec(line);
    if (!m) continue;
    const text = line.replace(/^\s*[-*]\s*/, "").replace(`**${m[1]}**`, "").trim();
    out.push({ id: m[1], number: Number(m[2]), text });
  }
  return out;
}

/** Convert SPEC.md, BUILD_STEPS.md and DECISIONS.md into one BUILD.md, pure code with no model call. */
export function buildMdFromPlanFiles(input: BuildMdInput): BuildMdResult {
  const gaps: string[] = [];
  const spec = input.specMd ?? "";
  const stepsMd = input.buildStepsMd ?? "";
  const decisionsMd = input.decisionsMd ?? "";
  const titleLine = spec.split(/\r?\n/).find((l) => /^#\s+\S/.test(l));
  const title = titleLine ? titleLine.replace(/^#\s+/, "").trim() : "Project";
  const goal = sectionBody(spec, "Purpose").trim() || sectionBody(spec, "Goal").trim() || title;
  const design = designFromSpec(spec);
  const designIds = new Set(design.map((d) => d.id));
  const steps = parseSteps(stepsMd);
  const milestones: string[] = [];
  for (const s of steps) {
    const covers = [...(s.fields.Covers ?? "").matchAll(/\bR(\d+)\b/g)].map((m) => `S${m[1]}`);
    const delivers = [...new Set(covers)].filter((id) => designIds.has(id));
    const check = s.fields.Check ?? "";
    const parts = [`- [ ] **M${s.n}** ${s.title.trim()}`, "owner: agent"];
    if (delivers.length) parts.push(`delivers: ${delivers.join(", ")}`);
    if (isRunnableCheck(check)) {
      const cmd = checkCommand(check);
      parts.push(`check: \`${cmd}\``);
    } else {
      gaps.push(`Step ${s.n} has no runnable check`);
    }
    parts.push(`done when: ${(s.fields.Goal ?? s.title).replace(/\s+/g, " ").trim()}`);
    milestones.push(parts.join(" — "));
  }
  if (!steps.length) gaps.push("BUILD_STEPS.md has no steps");
  if (!design.length) gaps.push("SPEC.md has no Design items or requirements");
  const decisions = decisionLines(decisionsMd);
  if (!decisions.length) gaps.push("DECISIONS.md has no DEC entries");
  const outOfScope = sectionBody(spec, "Out of scope")
    .split("\n")
    .map((l) => /^\s*[-*]\s+(.*\S)\s*$/.exec(l)?.[1]?.trim())
    .filter((x): x is string => !!x);
  const lines = [
    `# ${title}`,
    "",
    "## Goal",
    "",
    goal,
    "",
    "## Design",
    "",
    ...design.map((d) => `- **${d.id}** ${d.text}`),
    "",
    "## Milestones",
    "",
    ...milestones,
    "",
    "## Decisions",
    "",
    ...decisions.map((d) => `- **D${d.number}** (${input.today}) ${d.id}: ${d.text.replace(/\s+/g, " ").trim()}`),
    "",
    "## Out of scope",
    "",
    ...outOfScope.map((o) => `- ${o}`),
    "",
    "## Open questions",
    "",
    "## Agent log",
    "",
  ];
  const md = lines.join("\n");
  const parsed = parsePlan(md);
  if (!parsed.milestones.length && steps.length) gaps.push("No milestones were produced");
  return { md, gaps };
}
