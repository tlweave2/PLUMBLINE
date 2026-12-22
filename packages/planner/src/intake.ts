/** Intake before the idea: what the person states becomes decisions, not silent defaults. */

export interface IntakeForm {
  users: { who: string; howMany: string; technical: string };
  mustHave: string;
  mustNotHave: string;
  stack: { language: string; framework: string; database: string };
  hosting: string;
  budget: { hostingPerMonth: string; aiPerMonth: string };
  look: { references: string; images: string[] };
}

export function emptyIntake(): IntakeForm {
  return {
    users: { who: "", howMany: "", technical: "" },
    mustHave: "",
    mustNotHave: "",
    stack: { language: "", framework: "", database: "" },
    hosting: "",
    budget: { hostingPerMonth: "", aiPerMonth: "" },
    look: { references: "", images: [] },
  };
}

export function normaliseIntake(partial: Partial<IntakeForm> = {}): IntakeForm {
  const e = emptyIntake();
  return {
    users: { ...e.users, ...(partial.users ?? {}) },
    mustHave: partial.mustHave ?? "",
    mustNotHave: partial.mustNotHave ?? "",
    stack: { ...e.stack, ...(partial.stack ?? {}) },
    hosting: partial.hosting ?? "",
    budget: { ...e.budget, ...(partial.budget ?? {}) },
    look: { references: partial.look?.references ?? "", images: [...(partial.look?.images ?? [])] },
  };
}

const oneLine = (s: string) => s.replace(/\r?\n/g, " ").trim();

export function renderIntake(form: IntakeForm): string {
  const f = normaliseIntake(form);
  return [
    "# Intake",
    "",
    "## Users",
    `Who they are: ${oneLine(f.users.who)}`,
    `How many: ${oneLine(f.users.howMany)}`,
    `How technical: ${oneLine(f.users.technical)}`,
    "",
    "## Must have",
    f.mustHave.trim(),
    "",
    "## Must not have",
    f.mustNotHave.trim(),
    "",
    "## Stack",
    `Language: ${oneLine(f.stack.language)}`,
    `Framework: ${oneLine(f.stack.framework)}`,
    `Database: ${oneLine(f.stack.database)}`,
    "",
    "## Hosting",
    oneLine(f.hosting),
    "",
    "## Budget",
    `Hosting per month: ${oneLine(f.budget.hostingPerMonth)}`,
    `AI per month: ${oneLine(f.budget.aiPerMonth)}`,
    "",
    "## Look and feel",
    `References: ${oneLine(f.look.references)}`,
    "Images:",
    ...f.look.images.map((p) => `- ${p}`),
    "",
  ].join("\n");
}

function section(md: string, name: string): string {
  const re = new RegExp(`^##\\s+${name}\\s*$`, "im");
  const m = re.exec(md);
  if (!m) return "";
  const start = m.index + m[0].length;
  const next = /^##\s+/m.exec(md.slice(start));
  return md.slice(start, next ? start + next.index : md.length).trim();
}

function labelled(body: string, label: string): string {
  const re = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:[ \\t]*(.*)$`, "im");
  return (re.exec(body)?.[1] ?? "").trim();
}

export function parseIntake(md: string): IntakeForm {
  const f = emptyIntake();
  const users = section(md, "Users");
  f.users = { who: labelled(users, "Who they are"), howMany: labelled(users, "How many"), technical: labelled(users, "How technical") };
  f.mustHave = section(md, "Must have");
  f.mustNotHave = section(md, "Must not have");
  const stack = section(md, "Stack");
  f.stack = { language: labelled(stack, "Language"), framework: labelled(stack, "Framework"), database: labelled(stack, "Database") };
  f.hosting = section(md, "Hosting");
  const budget = section(md, "Budget");
  f.budget = { hostingPerMonth: labelled(budget, "Hosting per month"), aiPerMonth: labelled(budget, "AI per month") };
  const look = section(md, "Look and feel");
  const imagesStart = /^Images:[ \t]*$/im.exec(look);
  f.look.references = labelled(look, "References");
  if (imagesStart) {
    const after = look.slice(imagesStart.index + imagesStart[0].length);
    f.look.images = after
      .split(/\r?\n/)
      .map((l) => /^\s*[-*]\s+(.*\S)\s*$/.exec(l)?.[1]?.trim())
      .filter((x): x is string => !!x);
  }
  return f;
}

export const isYouChoose = (s: string | undefined) => {
  const t = (s ?? "").trim();
  return !t || /^you choose\.?$/i.test(t);
};

export interface IntakeDecision {
  id: string;
  topic: string;
  text: string;
}

export function intakeDecisions(form: IntakeForm, date: string): IntakeDecision[] {
  const f = normaliseIntake(form);
  const out: { topic: string; text: string }[] = [];
  const users = [f.users.who, f.users.howMany, f.users.technical].map((x) => x.trim()).filter(Boolean);
  if (users.length) out.push({ topic: "users", text: `Users: ${users.join("; ")}.` });
  if (!isYouChoose(f.mustHave)) out.push({ topic: "other", text: `Must have: ${oneLine(f.mustHave)}.` });
  if (!isYouChoose(f.mustNotHave)) out.push({ topic: "other", text: `Must not have: ${oneLine(f.mustNotHave)}.` });
  const stack = [f.stack.language, f.stack.framework].map((x) => x.trim()).filter((x) => !isYouChoose(x));
  if (stack.length) out.push({ topic: "stack", text: `Stack: ${stack.join("; ")}.` });
  if (!isYouChoose(f.stack.database)) out.push({ topic: "data", text: `Data store: ${oneLine(f.stack.database)}.` });
  if (!isYouChoose(f.hosting)) out.push({ topic: "hosting", text: `Hosting: ${oneLine(f.hosting)}.` });
  if (!isYouChoose(f.budget.hostingPerMonth)) out.push({ topic: "cost", text: `Hosting budget per month: ${oneLine(f.budget.hostingPerMonth)}.` });
  if (!isYouChoose(f.budget.aiPerMonth)) out.push({ topic: "cost", text: `AI budget per month: ${oneLine(f.budget.aiPerMonth)}.` });
  const look = [f.look.references.trim(), ...f.look.images].filter(Boolean);
  if (look.length) out.push({ topic: "look", text: `Look and feel: ${look.map(oneLine).join("; ")}.` });
  return out.map((d, i) => ({ id: `DEC-${String(i + 1).padStart(2, "0")}`, topic: d.topic, text: d.text }));
}

export function renderIntakeDecisions(decisions: IntakeDecision[], date: string): string {
  if (!decisions.length) return "";
  return `# Decisions\n\n## Stated by the person at intake (${date})\n\n${decisions.map((d) => `- **${d.id}** ${d.text} Why: stated by the person at intake.`).join("\n")}\n`;
}

/** Map stated intake answers to intake.json question ids so the catalog marks them answered. */
export function intakeQuestionAnswers(form: IntakeForm): Record<string, string> {
  const f = normaliseIntake(form);
  const out: Record<string, string> = {};
  if (!isYouChoose(f.users.who)) out.purpose = [f.users.who, f.users.howMany, f.users.technical].map((x) => x.trim()).filter(Boolean).join("; ");
  if (!isYouChoose(f.mustHave)) out.flows = oneLine(f.mustHave);
  if (!isYouChoose(f.mustNotHave)) out.out_of_scope = oneLine(f.mustNotHave);
  const stack = [f.stack.language, f.stack.framework].map((x) => x.trim()).filter((x) => !isYouChoose(x)).join("; ");
  if (stack) out.language = stack;
  if (!isYouChoose(f.stack.database)) out.data_store = oneLine(f.stack.database);
  if (!isYouChoose(f.hosting)) out.hosting = oneLine(f.hosting);
  const look = [f.look.references.trim(), ...f.look.images].filter(Boolean).join("; ");
  if (look) out.design_source = `LOOK.md: ${look}`;
  return out;
}

export interface IntakeItemSpec {
  topic: string;
  text: string;
}

/** Fields left empty or set to "you choose" become catalog items that are always sorted as person choices. */
export function intakeItems(form: IntakeForm, buildTypes: string[]): IntakeItemSpec[] {
  const f = normaliseIntake(form);
  const out: IntakeItemSpec[] = [];
  if (![f.users.who, f.users.howMany, f.users.technical].some((x) => x.trim())) out.push({ topic: "users", text: "Who are the users (who they are, how many, how technical)?" });
  if (isYouChoose(f.mustHave)) out.push({ topic: "other", text: "What must the product have?" });
  if (isYouChoose(f.mustNotHave)) out.push({ topic: "other", text: "What must the product not have?" });
  if (isYouChoose(f.stack.language) || isYouChoose(f.stack.framework)) out.push({ topic: "stack", text: "Which language and framework should the stack use?" });
  if (isYouChoose(f.stack.database)) out.push({ topic: "data", text: "Where should data be stored?" });
  if (isYouChoose(f.hosting)) out.push({ topic: "hosting", text: "Where should it run (hosting)?" });
  if (isYouChoose(f.budget.hostingPerMonth)) out.push({ topic: "cost", text: "What is the monthly hosting budget?" });
  if (isYouChoose(f.budget.aiPerMonth) && buildTypes.includes("ai")) out.push({ topic: "cost", text: "What is the monthly AI budget?" });
  if (isYouChoose(f.look.references) && !f.look.images.length) out.push({ topic: "look", text: "What should the look and feel be like (references or images)?" });
  return out;
}
