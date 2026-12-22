import test, { after } from "node:test";
import assert from "node:assert/strict";
import { parsePlan, designProgress, type Llm } from "@plumbline/core";
import { openPglite, migrate, Hub, startDesignDraft, answerDesignQuestions, approveDesign, loadDesignDraft } from "../src/index.js";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const DESIGN = [
  { text: "Shows a todo list screen backed by SQLite." },
  { text: "Rule: no login screen is ever shown." },
];
const GOOD = `# Todo

## Goal

A tiny todo app students can host for free, with persistence.

## Design

- **S1** Shows a todo list screen backed by SQLite.
- **S2** Rule: no login screen is ever shown.

## Milestones

- [ ] **M1** List UI — owner: ana — delivers: S1 — check: \`npm test\` — done when: items render
- [ ] **M2** Persistence — owner: ben — delivers: S2 — check: \`npm test\` — done when: items survive a restart

## Decisions

- **D1** (2026-12-01) Use SQLite.

## Out of scope

- Logins
- Mobile app

## Open questions

## Agent log
`;

function fakeLlm(): Llm {
  return async (system, user) => {
    if (system.includes("You draft the Design section")) {
      const answered = /ANSWERS TO EARLIER QUESTIONS/.test(user);
      return JSON.stringify({ design: DESIGN, questions: answered ? [] : ["Which database should store the todos?"] });
    }
    if (system.includes("You write BUILD.md")) return GOOD;
    return "{}";
  };
}

test("a new plan drafts Design and asks questions before any milestones are written; approval is required", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const { team } = await hub.createTeam("Design", "acme/design");
  const llm = fakeLlm();
  const d = await startDesignDraft(hub, team, llm, { description: "a todo app" });
  assert.equal(d.status, "questions");
  assert.equal(d.design.length, 2);
  assert.deepEqual(d.questions, ["Which database should store the todos?"]);
  assert.equal((await hub.teamById(team.id))!.planMd, ""); // no milestones yet
  await assert.rejects(() => approveDesign(hub, team, llm), /Answer the design questions/);
  const answered = await answerDesignQuestions(hub, team, llm, "Use SQLite.");
  assert.equal(answered.status, "awaiting_approval");
  assert.deepEqual(answered.questions, []);
  assert.equal((await hub.teamById(team.id))!.planMd, ""); // still no milestones before approval
  const r = await approveDesign(hub, team, llm);
  assert.equal(r.attempts, 1);
  const plan = parsePlan((await hub.teamById(team.id))!.planMd);
  assert.deepEqual(plan.design.map((x) => x.id), ["S1", "S2"]);
  assert.deepEqual(plan.milestones.map((m) => m.designItems), [["S1"], ["S2"]]);
  assert.deepEqual(plan.milestones.map((m) => m.check), ["`npm test`", "`npm test`"]);
  assert.equal(designProgress(plan).every((x) => !x.built), true);
  assert.equal((await loadDesignDraft(hub, team.id))!.status, "approved");
});
