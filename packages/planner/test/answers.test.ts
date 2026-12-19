import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAnswers, renderAnswers, resolve, appendDecisions, Choice } from "../src/choices.js";

const choices: Choice[] = [
  { id: "C1", item_ids: ["I1"], question: "Exit code on failure?", steps: [1], kind: "person", options: [{ label: "3", decision: "Exit 3 when the tool fails.", changes: "CI can tell crashes apart." }, { label: "1", decision: "Exit 1 when the tool fails.", changes: "Same as problems found." }], recommended: 0, reason: "Clearer." },
  { id: "C2", item_ids: ["I2"], question: "Lock file?", steps: [1], kind: "default", proposed_decision: "Commit package-lock.json in step 1.", reason: "Repeatable installs." },
  { id: "C3", item_ids: ["I3"], question: "Indent?", steps: [], kind: "not_a_choice", reason: "Formatting doesn't change behaviour." },
];
const items = [1, 2, 3].map((n) => ({ id: `I${n}`, source: "guess" as const, models: ["a"], text: `item ${n}` }));

test("render, fill, parse and resolve", () => {
  const md = renderAnswers(1, "plans/demo", choices, items);
  assert.match(md, /## C1 \[person\]/);
  assert.match(md, /Answer: accept/);
  assert.match(md, /Answer: dismiss/);
  let r = parseAnswers(md, choices);
  assert.deepEqual(r.errors, ["C1: no answer yet (Exit code on failure?)"]);
  r = parseAnswers(md.replace(/(## C1[\s\S]*?)Answer:\s*\n/, "$1Answer: 1\n"), choices);
  assert.deepEqual(r.errors, []);
  const res = resolve(choices, r.answers, "- **DEC-04** old");
  assert.deepEqual(res.decisions.map((d) => d.id), ["DEC-05", "DEC-06"]);
  assert.deepEqual(res.dismissedItemIds, ["I3"]);
  const out = appendDecisions("# d\n", 1, "2026-12-19", res);
  assert.match(out, /## Decided in round 1 \(2026-12-19\)/);
  assert.match(out, /\*\*DEC-05\*\* Exit 3 when the tool fails\./);
});

test("accept on a person choice is refused; a sentence is the person's own decision", () => {
  const md = renderAnswers(1, "d", choices, items).replace(/(## C1[\s\S]*?)Answer:\s*\n/, "$1Answer: accept\n");
  assert.match(parseAnswers(md, choices).errors.join(), /person choice/);
  const md2 = renderAnswers(1, "d", choices, items).replace(/(## C1[\s\S]*?)Answer:\s*\n/, "$1Answer: Exit 4 when the tool fails.\n");
  const r = parseAnswers(md2, choices);
  const res = resolve(choices, r.answers, "");
  assert.equal(res.decisions[0].text, "Exit 4 when the tool fails.");
  assert.match(res.decisions[0].why, /own decision/);
});
