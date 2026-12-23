import test from "node:test";
import assert from "node:assert/strict";
import { parsePlan, appendLog, addQuestion, addDecision, setMilestoneDone, answerQuestion, progress, SKELETON, formatLogEntry, parseLogLine, addDesignItem, addMilestone, setMilestoneCheck, designProgress, nextTask, nextWork, milestoneMissing } from "../src/index.js";

const sample = `# Demo

## Goal

Ship a demo.

## Milestones

- [x] **M1** Setup — owner: ana — done when: repo exists
- [ ] **M2** Build — owner: ben

## Decisions

- **D1** (2026-12-01) Use Postgres.

## Out of scope

- Mobile app

## Notes

Keep me untouched.

## Open questions

- **Q1** [open] Which host? (raised by ana, 2026-12-02)

## Agent log
`;

test("parses every section", () => {
  const p = parsePlan(sample);
  assert.equal(p.title, "Demo");
  assert.equal(p.goal, "Ship a demo.");
  assert.equal(p.milestones.length, 2);
  assert.equal(p.milestones[0].done, true);
  assert.equal(p.milestones[0].owner, "ana");
  assert.equal(p.milestones[0].doneWhen, "repo exists");
  assert.equal(p.decisions[0].id, "D1");
  assert.equal(p.decisions[0].text, "Use Postgres.");
  assert.deepEqual(p.outOfScope, ["Mobile app"]);
  assert.equal(p.questions[0].raisedBy, "ana");
  assert.deepEqual(progress(p), { done: 1, total: 2, percent: 50 });
});

test("appendLog round-trips and preserves unknown sections", () => {
  const entry = { time: "2026-12-05T10:00:00Z", author: "ben/claude-code", milestone: "M2", summary: "Added login", files: ["a.ts", "b.ts"] };
  const md = appendLog(sample, entry);
  assert.ok(md.includes("Keep me untouched."));
  const p = parsePlan(md);
  assert.deepEqual(p.log, [entry]);
  const md2 = appendLog(md, { ...entry, summary: "Second", files: [], milestone: undefined });
  assert.equal(parsePlan(md2).log.length, 2);
  assert.ok(md2.indexOf("Added login") < md2.indexOf("Second"));
});

test("log line survives parentheses and em dashes in summary", () => {
  const e = { time: "t", author: "a", milestone: "M1", summary: "Fix foo (bar) — baz", files: ["x"] };
  assert.deepEqual(parseLogLine(formatLogEntry(e).slice(2)), e);
});

test("questions and decisions get the next number", () => {
  const q = addQuestion(sample, "Need SSO?\nmaybe", "ben", "2026-12-05");
  assert.equal(q.question.id, "Q2");
  assert.equal(parsePlan(q.md).questions.length, 2);
  const d = addDecision(q.md, "No SSO for now", "2026-12-05");
  assert.equal(d.decision.id, "D2");
});

test("answering a question and ticking a milestone edit only that line", () => {
  let md = answerQuestion(sample, "Q1", "Vercel");
  const q = parsePlan(md).questions[0];
  assert.equal(q.status, "answered");
  assert.equal(q.answer, "Vercel");
  md = setMilestoneDone(md, "M2", true);
  assert.equal(progress(parsePlan(md)).done, 2);
  assert.throws(() => setMilestoneDone(md, "M9", true));
});

test("sections are created when missing, skeleton parses", () => {
  const md = appendLog("# T\n", { time: "t", author: "a", summary: "s", files: [] });
  assert.equal(parsePlan(md).log.length, 1);
  assert.equal(parsePlan(SKELETON("X")).milestones.length, 1);
});

test("headings inside code fences are ignored", () => {
  const md = "# T\n\n## Goal\n\n```\n## Decisions\n```\n";
  assert.equal(parsePlan(md).decisions.length, 0);
});

const EMPTY_DESIGN = "# Demo\n\n## Goal\n\nA real goal that is long enough to count.\n\n## Design\n\n## Milestones\n\n## Decisions\n\n## Out of scope\n\n## Open questions\n\n## Agent log\n";

test("Design items parse and a milestone is only done when its check passes and its design items exist", () => {
  let md = EMPTY_DESIGN;
  const a = addDesignItem(md, "Shows one todo list screen backed by SQLite.");
  md = a.md;
  assert.equal(a.item.id, "S1");
  md = addMilestone(md, "List UI", "items render", "ana", { designItems: ["S1"], check: "`npm test`" }).md;
  const plan = parsePlan(md);
  assert.equal(plan.design[0].id, "S1");
  const m = plan.milestones.find((x) => x.id === "M1")!;
  assert.deepEqual(m.designItems, ["S1"]);
  assert.equal(m.check, "`npm test`");
  assert.ok(milestoneMissing(plan, m).some((x) => x.includes("check has not passed")));
  md = setMilestoneCheck(md, "M1", true, "2026-12-22");
  let p2 = parsePlan(md);
  assert.equal(p2.milestones.find((x) => x.id === "M1")!.done, true);
  assert.equal(designProgress(p2).find((d) => d.id === "S1")!.built, true);
  md = setMilestoneCheck(md, "M1", false, "2026-12-22");
  p2 = parsePlan(md);
  assert.equal(p2.milestones.find((x) => x.id === "M1")!.done, false);
  assert.match(nextTask(p2), /M1 List UI: check npm test has not passed/);
});

test("a passed check does not tick a milestone whose design item is missing or listed wrongly", () => {
  const md = SKELETON("Demo").replace("- [ ] **M1** First milestone — owner: you — done when: you can describe the finish line", "- [ ] **M1** First — owner: you — delivers: S9 — check: `npm test` — done when: it works");
  const after = setMilestoneCheck(md, "M1", true, "2026-12-22");
  assert.equal(parsePlan(after).milestones[0].done, false);
  assert.ok(milestoneMissing(parsePlan(after), parsePlan(after).milestones[0]).some((x) => x.includes("S9")));
});

test("nextTask returns the next unbuilt design item when checks pass, and old plans still work", () => {
  let md = EMPTY_DESIGN;
  md = addDesignItem(md, "Shows one todo list screen backed by SQLite.").md;
  md = addDesignItem(md, "Rule: a restart keeps every saved item.").md;
  md = addMilestone(md, "List UI", "items render", "ana", { designItems: ["S1"], check: "https://demo.example/health" }).md;
  md = setMilestoneCheck(md, "M1", true, "2026-12-22");
  const plan = parsePlan(md);
  assert.match(nextTask(plan), /Design item S2:/);
  const legacy = parsePlan("# Old\n\n## Milestones\n\n- [ ] **M1** Old — owner: x — done when: y\n");
  assert.equal(legacy.design.length, 0);
  assert.match(nextTask(legacy), /M1 Old/);
});

test("nextWork gives the open milestone, its check, its Design items and only the decisions it names", () => {
  const md = "# P\n\n## Goal\n\nX.\n\n## Design\n\n- **S1** Stores items as D2 says.\n- **S2** Other.\n\n## Milestones\n\n- [x] **M1** Done — done when: x\n- [ ] **M2** Store — delivers: S1 — check: `npm test` — done when: items stay\n\n## Decisions\n\n- **D1** (2026-12-01) Plain CSS.\n- **D2** (2026-12-01) Use SQLite.\n";
  const w = nextWork(parsePlan(md))!;
  assert.deepEqual([w.milestone.id, w.check, w.items.map((i) => i.id), w.decisions.map((d) => d.id)], ["M2", "npm test", ["S1"], ["D2"]]);
  assert.equal(nextWork(parsePlan(md.replace("[ ]", "[x]"))), undefined);
});
