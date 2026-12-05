import test from "node:test";
import assert from "node:assert/strict";
import { parsePlan, appendLog, addQuestion, addDecision, setMilestoneDone, answerQuestion, progress, SKELETON, formatLogEntry, parseLogLine } from "../src/index.js";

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
