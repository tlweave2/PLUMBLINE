import { test } from "node:test";
import assert from "node:assert/strict";
import { ideaSentences, lintTrace, parseIntentAnswers, parsePreviewAnswers, renderIntentAnswers, writeIntentFiles } from "../src/intent.js";
import { SPEC, STEPS } from "./fixtures.js";

const draft = {
  playback: { for_whom: "Writers", problem: "Length", flows: ["Count words"], out_of_scope: [], assumptions: ["a", "b", "c"] },
  examples: [
    { id: "E1", flow: "Count words", kind: "normal" as const, given: "a file with two words", then: "words: 2" },
    { id: "E2", flow: "Count words", kind: "error" as const, given: "a missing file", then: "error: no such file" },
  ],
};

test("idea sentences are numbered for citing", () => {
  assert.deepEqual(ideaSentences("A tool. It counts words! Tests run offline."), ["A tool.", "It counts words!", "Tests run offline."]);
});

test("the person confirms, corrects or drops each example; corrections win", () => {
  const md = renderIntentAnswers(draft, "plans/x").replace(/(## P1[\s\S]*?)Answer:\s*\n/, "$1Answer: ok\n").replace(/(## E1[\s\S]*?)Answer:\s*\n/, "$1Answer: words: 2 (with a trailing newline)\n");
  assert.deepEqual(parseIntentAnswers(md, draft).errors, ["E2: no answer yet."]);
  const md2 = md.replace(/(## E2[\s\S]*?)Answer:\s*\n?/, "$1Answer: drop\n");
  const { answers, errors } = parseIntentAnswers(md2, draft);
  assert.deepEqual(errors, []);
  const files = writeIntentFiles(draft, answers, ["A tool."], "2026-12-19");
  assert.match(files.examples, /Then: words: 2 \(with a trailing newline\) \(corrected by the person\)/);
  assert.doesNotMatch(files.examples, /E2/);
  assert.match(files.intent, /S1: A tool\./);
});

test("traceability: invented requirements, untested examples and dropped sentences are flagged", () => {
  const examples = "## E1 (normal) Count\n## E4 (edge) Empty\n";
  const f = lintTrace(SPEC.replace("(S1, E1)", ""), STEPS, examples, 2);
  const text = f.map((x) => x.text).join("\n");
  assert.match(text, /R1 cites no source/);
  assert.match(text, /E4 is a confirmed example but no step/);
  assert.match(text, /S2 isn't cited/);
  assert.equal(lintTrace(SPEC, STEPS, "## E1 (normal) Count\n", 1).length, 0);
});

test("a preview answer that isn't ok goes back as an item", () => {
  const md = "## E1 x\n\nAnswer: ok\n\n## E2 y\n\nAnswer: the error should name the file\n";
  const r = parsePreviewAnswers(md, ["E1", "E2"]);
  assert.deepEqual(r.ok, ["E1"]);
  assert.deepEqual(r.wrong, [{ id: "E2", text: "the error should name the file" }]);
});
