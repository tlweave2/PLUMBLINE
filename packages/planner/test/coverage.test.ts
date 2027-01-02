import { test } from "node:test";
import assert from "node:assert/strict";
import { COVERAGE, coverageKind, lintCoverage, renderCoverage, renderTasteTopics } from "../src/coverage.js";
import { intentAnswerIds, lintTrace, parseIntentAnswers, renderIntentAnswers, validateIntent, writeIntentFiles, type IntentDraft } from "../src/intent.js";
import { lintPlanFiles } from "../src/lint.js";
import { parseSteps } from "../src/planfiles.js";
import { judgePlanCheck, planCheckBrief, planCheckFindings, renderPlanCheck, validatePlanCheck } from "../src/plancheck.js";
import { CORE, PACKS, packReference } from "../src/coverage.js";
import { LESSON_LIMIT, pickLessons, renderCoverLessons, renderTasteLessons, type Lesson } from "../src/lessons.js";
import { AGENTS, DECISIONS, SPEC, STEPS, TASTE } from "./fixtures.js";

// DEC-110: a game or app plan covers its whole checklist without the person asking topic by topic,
// and the taste calls are asked once, up front, each with a suggested answer.

const files = (over: Record<string, string> = {}) => ({ "SPEC.md": SPEC, "BUILD_STEPS.md": STEPS, "AGENTS.md": AGENTS, "DECISIONS.md": DECISIONS, ...over });

test("the checklist picks game for games, app for web and mobile, and nothing for a CLI", () => {
  assert.equal(coverageKind(["game", "web"]), "game");
  assert.equal(coverageKind(["web"]), "app");
  assert.equal(coverageKind(["mobile"]), "app");
  assert.equal(coverageKind(["cli"]), undefined);
  for (const topic of ["Look and style", "Screens and UI", "Sound", "Words and tone", "Difficulty and tuning", "Devices and layout", "Scope", "Launch", "How the checker grades"]) {
    assert.ok(COVERAGE.game.some((t) => t.heading === topic), topic);
  }
  assert.match(renderCoverage("game"), /## What every game plan covers/);
  assert.match(renderCoverage("game"), /propose a concrete value/);
  const taste = renderTasteTopics("game");
  for (const q of ["Art style and mood", "Tone of the words, and which languages", "Music and sound", "How big the first version is", "Which devices it has to work on"]) assert.match(taste, new RegExp(q));
});

test("a plan missing a checklist topic, or leaving one empty, is blocked with what it should cover", () => {
  assert.deepEqual(lintCoverage(SPEC, "app"), []);
  const noUi = lintCoverage(SPEC.replace(/## Screens and UI\n.*\n/, ""), "app");
  assert.equal(noUi.length, 1);
  assert.equal(noUi[0].rule, "cover");
  assert.equal(noUi[0].level, "block");
  assert.match(noUi[0].text, /doesn't cover "Screens and UI": add "## Screens and UI" with every screen/);
  const empty = lintCoverage(SPEC.replace("Short and plain, in English, all in Exact strings.", "None."), "app");
  assert.match(empty[0].text, /"Words and tone" is empty, and every app plan needs it/);
  // Some topics may be None, with a reason.
  assert.deepEqual(lintCoverage(SPEC.replace(/## Accounts and access\n.*\n/, "## Accounts and access\nNone.\n"), "app").map((f) => f.where), ["SPEC.md: Accounts and access"]);
  const grades = lintCoverage(SPEC.replace("- **Function (pass 8):** every command works with no errors.\n- **Craft (pass 6):** output lines are exact and tidy.", "Function and craft."), "app");
  assert.match(grades[0].text, /"- \*\*Name \(pass N\):\*\* what it judges"/);
  // A game plan has its own list.
  const game = lintCoverage(SPEC, "game").map((f) => f.text).join("\n");
  assert.match(game, /"Core loop and why it's fun"/);
  assert.match(game, /"Difficulty and tuning"/);
  assert.match(game, /"Sound"/);
  assert.doesNotMatch(game, /"Look and style"|"Launch"/);
  // Only when the run asks for it.
  assert.equal(lintPlanFiles(files({ "SPEC.md": SPEC.replace(/## Screens and UI\n.*\n/, "") })).some((f) => f.rule === "cover"), false);
  assert.equal(lintPlanFiles(files({ "SPEC.md": SPEC.replace(/## Screens and UI\n.*\n/, "") }), { coverage: "app" }).some((f) => f.rule === "cover"), true);
});

test("a web, mobile or game step without a Done in the app line is blocked", () => {
  assert.equal(parseSteps(STEPS)[0].fields["Done in the app"], "1. Running `demo notes.txt` prints `words: 3`.");
  assert.deepEqual(lintPlanFiles(files(), { appBuild: true }).filter((f) => f.rule === "app"), []);
  const none = STEPS.replace(/- \*\*Done in the app:\*\*.*\n/, "");
  assert.equal(lintPlanFiles(files({ "BUILD_STEPS.md": none })).some((f) => f.rule === "app"), false);
  const f = lintPlanFiles(files({ "BUILD_STEPS.md": none }), { appBuild: true }).filter((x) => x.rule === "app");
  assert.match(f[0].text, /The Done in the app line is missing/);
  const allNone = lintPlanFiles(files({ "BUILD_STEPS.md": STEPS.replace(/(- \*\*Done in the app:\*\*).*/, "$1 None: nothing new to see in the app.") }), { appBuild: true }).filter((x) => x.rule === "app");
  assert.match(allNone[0].text, /No step says what must work in the running app/);
});

const draft: IntentDraft = {
  playback: { for_whom: "Players", problem: "A short siege game", flows: ["Attack a castle"], out_of_scope: [], assumptions: ["a", "b", "c"] },
  examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow: "Attack a castle", kind: "normal" as const, given: `army ${n}`, then: `result ${n}` })),
  taste: TASTE.map((t, i) => ({ ...t, id: `T${i + 1}` })),
};

test("the taste calls are asked once, up front, and taking the suggestion is one ok", () => {
  assert.deepEqual(validateIntent({ ...draft, taste: undefined }, 3, { taste: true }), ["taste must list 4 to 12 calls for the person, each with question, suggested and why."]);
  assert.deepEqual(validateIntent(draft, 3, { taste: true }), []);
  assert.deepEqual(validateIntent({ ...draft, taste: [...TASTE.slice(0, 3), { question: "Sound?", suggested: "" }] }, 3, { taste: true }), ["taste[3] needs question, suggested and why."]);
  assert.deepEqual(intentAnswerIds(draft), ["P1", "T1", "T2", "T3", "T4", "E1", "E2", "E3"]);
  const md = renderIntentAnswers(draft, "plans/x");
  assert.match(md, /## T1 Your call: What tone should the words have\?\n\nSuggested: Short and plain\.\nWhy: It is a small tool\.\nOther answers: Friendly/);
  const filled = md.replace(/^Answer:[ \t]*$/gm, "Answer: ok").replace(/(## T2[\s\S]*?)Answer: ok/, "$1Answer: Desktop and a phone held sideways.");
  const { answers, errors } = parseIntentAnswers(filled, draft);
  assert.deepEqual(errors, []);
  const intent = writeIntentFiles(draft, answers, [], "2027-01-02").intent;
  assert.match(intent, /## The person's calls/);
  assert.match(intent, /- T1: What tone should the words have\? Short and plain\. \(suggested by onplan, taken by the person\)/);
  assert.match(intent, /- T2: Which devices must it work on\? Desktop and a phone held sideways\. \(the person's own answer\)/);
  // A requirement may cite a call as its source.
  assert.equal(lintTrace(SPEC.replace("(S1, E1)", "(T2)"), STEPS, "", 0).length, 0);
});

test("the checklist is a core list plus a pack per type, and a pack's topic replaces the core one", () => {
  assert.deepEqual(PACKS.map((p) => p.kind), ["game", "app"]);
  for (const c of CORE) for (const kind of ["game", "app"] as const) assert.equal(COVERAGE[kind].filter((t) => t.heading === c.heading).length, 1, `${kind}: ${c.heading}`);
  // The game pack's look, with style samples and AI art rules, replaces the core one.
  assert.match(COVERAGE.game.find((t) => t.heading === "Look and style")!.covers, /palette lock/);
  assert.match(packReference("game"), /# Reference: what a complete game plan covers/);
  assert.equal(packReference("app"), "");
});

test("the plan checker's answer is held to the whole checklist, judged by code, and its gaps become blocking items", () => {
  const all = (v: string) => ({ topics: COVERAGE.game.map((t) => ({ heading: t.heading, verdict: v })), milestones: { verdict: "complete" } });
  assert.deepEqual(validatePlanCheck(all("complete"), "game"), []);
  const errs = validatePlanCheck({ topics: [{ heading: "Sound", verdict: "thin" }], milestones: { verdict: "thin" } }, "game").join("\n");
  assert.match(errs, /exactly one entry with heading "Core loop and why it's fun" \(found 0\)/);
  assert.match(errs, /is thin, so it needs a gap/);
  assert.match(errs, /fill must be onplan or person/);
  assert.match(errs, /milestones needs a gap/);
  const person = { ...all("complete"), topics: all("complete").topics.map((t) => (t.heading === "Sound" ? { ...t, verdict: "missing", gap: "No music.", fill: "person" } : t)) };
  assert.match(validatePlanCheck(person, "game").join(), /needs a question and a suggested answer/);

  const bigSpec = SPEC; // an app spec: it has no game sections, so code fails it whatever the model says
  const judged = judgePlanCheck(all("complete") as any, "game", files({ "SPEC.md": bigSpec }), 2);
  assert.equal(judged.passed, false, "a missing section fails even when the checker says complete");
  const app = { topics: COVERAGE.app.map((t) => ({ heading: t.heading, verdict: "complete" as const })), milestones: { verdict: "complete" as const } };
  assert.equal(judgePlanCheck(app, "app", files(), 1).passed, true);
  const thin = { ...app, topics: app.topics.map((t) => (t.heading === "Words and tone" ? { heading: t.heading, verdict: "thin" as const, gap: "No tone for errors.", fill: "person" as const, question: "How should errors sound?", suggested: "Calm." } : t)) };
  const c = judgePlanCheck(thin, "app", files(), 3);
  assert.equal(c.passed, false);
  assert.deepEqual(planCheckFindings(c).map((f) => [f.rule, f.level, f.where, f.text]), [["plancheck", "block", "Plan check: Words and tone", "Too thin to build from: No tone for errors. This is the person's call: How should errors sound? (suggested: Calm.)"]]);
  assert.match(renderPlanCheck(c), /\| Words and tone \| too thin \| No tone for errors\. \|/);
  assert.match(renderPlanCheck(judgePlanCheck(app, "app", files(), 1)), /found every topic complete \(round 1\)/);
  const brief = planCheckBrief("game");
  assert.match(brief, /## The game checklist/);
  assert.match(brief, /## A plan judged complete, for the depth expected/);
  assert.doesNotMatch(planCheckBrief("app"), /judged complete/);
});

test("lessons are picked newest first, one of each, of the run's own checklist, and kept short", () => {
  const l = (n: number, over: Partial<Lesson> = {}): Lesson => ({ kind: "cover", topic: "Sound", text: `gap ${n}`, pack: "game", at: `2027-01-${String((n % 28) + 1).padStart(2, "0")}`, ...over });
  const picked = pickLessons([l(1), l(2), l(2), l(3, { pack: "app" }), l(4, { kind: "taste", topic: "Art style?" })], "game");
  assert.deepEqual(picked.map((x) => x.text), ["gap 4", "gap 2", "gap 1"]);
  assert.equal(pickLessons(Array.from({ length: 90 }, (_, i) => l(i)), "game").length, LESSON_LIMIT);
  assert.equal(renderTasteLessons([l(1)]), "");
  assert.equal(renderCoverLessons([l(4, { kind: "taste" })]), "");
  assert.match(renderTasteLessons([l(1, { kind: "correction", topic: "playback", text: "They corrected it." })]), /^## What this person chose on their earlier plans[\s\S]*\n- They corrected it\.$/);
});
