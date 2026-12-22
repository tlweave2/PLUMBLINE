import test from "node:test";
import assert from "node:assert/strict";
import { generatePlan, extractMarkdown, validateGenerated, formatSnapshot, lintPlan, healthText, parsePlan, SKELETON, draftDesign, completeDesignPlan, type Llm } from "../src/index.js";

const GOOD = `# Todo app

## Goal

A tiny todo app students can host for free, with persistence.

## Design

- **S1** Shows a list of todo items on one screen, stored in SQLite.
- **S2** A restart keeps every saved item.
- **S3** Rule: there is no login screen and no mobile app.

## Milestones

- [x] **M1** List UI — owner: unassigned — delivers: S1 — check: \`npm test\` — done when: items render
- [ ] **M2** Persistence — owner: unassigned — delivers: S2 — check: \`npm test\` — done when: items survive a restart

## Decisions

- **D1** (2026-12-05) Use SQLite (assumed from package.json).

## Out of scope

- Logins
- Mobile app

## Open questions

## Agent log
`;

test("extractMarkdown strips fences and preamble", () => {
  assert.equal(extractMarkdown("```markdown\n" + GOOD.trim() + "\n```"), GOOD);
  assert.ok(extractMarkdown("Sure! Here:\n\n" + GOOD).startsWith("# Todo app"));
});

test("validateGenerated accepts a good plan and names what is wrong with a bad one", () => {
  assert.deepEqual(validateGenerated(GOOD), []);
  const errs = validateGenerated("# X\n\n## Goal\n\nshort\n");
  assert.ok(errs.length >= 4);
});

test("generatePlan retries once with the validation errors, then succeeds", async () => {
  const seen: string[] = [];
  const llm: Llm = async (_s, u) => (seen.push(u), seen.length === 1 ? "# Bad\n" : GOOD);
  const r = await generatePlan(llm, { description: "todo app", today: "2026-12-05" });
  assert.equal(r.attempts, 2);
  assert.match(seen[1], /previous answer had problems/);
  assert.equal(parsePlan(r.md).milestones.length, 2);
});

test("generatePlan gives up after two bad answers and refuses empty input", async () => {
  await assert.rejects(() => generatePlan(async () => "nope", { description: "x", today: "d" }), /could not produce a valid plan/);
  await assert.rejects(() => generatePlan(async () => GOOD, { today: "d" }), /description or a repository/);
});

test("snapshot is capped and untrusted input is fenced", () => {
  const s = formatSnapshot({ tree: Array.from({ length: 5000 }, (_, i) => `f${i}.ts`), files: { "README.md": "x".repeat(50_000) }, commits: ["a"] });
  assert.ok(s.length <= 18_000);
});

test("lintPlan finds gaps, stale questions and ghost milestones", () => {
  const bare = parsePlan("# T\n");
  const codes = lintPlan(bare).map((f) => f.code);
  for (const c of ["goal", "milestones", "decisions", "scope"]) assert.ok(codes.includes(c), c);
  const md = SKELETON("T").replace("Describe what this build is for, in one or two sentences.", "A real goal that is long enough to count.") +
    "\n- [2026-11-01T00:00:00Z] **a** M9 — old (files: x)\n";
  const f = lintPlan(parsePlan(md.replace("## Open questions\n", "## Open questions\n\n- **Q1** [open] Which host? (raised by a, 2026-11-01)\n")), new Date("2026-12-05"));
  const c2 = f.map((x) => x.code);
  assert.ok(c2.includes("stale:Q1"));
  assert.ok(c2.includes("ghost:M9"));
  assert.ok(c2.includes("quiet"));
  assert.match(healthText(f), /gaps?\./);
  assert.equal(healthText([]), "Plan health: no gaps found.");
});

test("draftDesign returns numbered S items and asks unclear questions before milestones", async () => {
  let system = "";
  const llm: Llm = async (s) => ((system = s), JSON.stringify({ design: [{ text: "Shows a list of todos on one screen." }, { text: "Rule: no login screen is ever shown." }], questions: ["Which database should store the todos?"] }));
  const d = await draftDesign(llm, { description: "todo app", today: "2026-12-22" });
  assert.match(system, /Design section/);
  assert.deepEqual(d.design.map((x) => x.id), ["S1", "S2"]);
  assert.deepEqual(d.questions, ["Which database should store the todos?"]);
});

test("draftDesign retries once on a bad answer", async () => {
  let calls = 0;
  const llm: Llm = async () => (++calls === 1 ? "not json" : JSON.stringify({ design: [{ text: "Shows a list of todos on one screen." }], questions: [] }));
  const d = await draftDesign(llm, { description: "todo app", today: "2026-12-22" });
  assert.equal(calls, 2);
  assert.equal(d.design.length, 1);
});

test("completeDesignPlan keeps the approved Design and rejects a changed one", async () => {
  const design = parsePlan(GOOD).design;
  const r = await completeDesignPlan(async () => GOOD, { description: "todo app", today: "2026-12-05" }, design);
  assert.equal(r.attempts, 1);
  await assert.rejects(() => completeDesignPlan(async () => GOOD.replace("A restart keeps every saved item.", "Something else entirely."), { description: "todo app", today: "2026-12-05" }, design), /could not produce a valid plan/);
  await assert.rejects(() => completeDesignPlan(async () => GOOD, { description: "todo app", today: "2026-12-05" }, []), /Approve a Design section/);
});
