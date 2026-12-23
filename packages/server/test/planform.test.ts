import test from "node:test";
import assert from "node:assert/strict";
import { readAnswerForm } from "../src/index.js";

const f = (o: Record<string, string>) => new URLSearchParams(o);

test("Check: everything is right unless the person wrote something or dropped it", () => {
  const r = readAnswerForm("intent-answer", f({ intent_P1_ok: "1", intent_P1_text: "", intent_E1_ok: "1", intent_E1_text: " It prints 3 ", intent_E2_ok: "1", intent_E2_drop: "1", intent_E3_text: "" }));
  assert.deepEqual(r.values, { P1: "ok", E1: "It prints 3", E2: "drop", E3: "" });
});

test("Choices: picked answers go through, and written ones win", () => {
  const r = readAnswerForm("answer", f({ answer_C1: "2", answer_C1_text: "", answer_C2: "accept", answer_C2_text: "Use Vitest.", answer_C3: "dismiss", answer_C4_text: "" }));
  assert.deepEqual(r.values, { C1: "2", C2: "Use Vitest.", C3: "dismiss" });
  assert.equal(r.error, undefined);
});

test("Choices: the older field names still work", () => {
  assert.deepEqual(readAnswerForm("answer", f({ accept_C1: "accept", answer_C1: "", dismiss_C2: "1", answer_C3: "1" })).values, { C1: "accept", C2: "dismiss", C3: "1" });
});

test("Choices: sensitive answers need the one Confirm these box", () => {
  const no = readAnswerForm("answer", f({ has_sensitive: "1", answer_C1_text: "" }));
  assert.match(no.error ?? "", /Confirm these/);
  assert.equal(no.confirmSensitive, false);
  const yes = readAnswerForm("answer", f({ has_sensitive: "1", confirm_sensitive: "1" }));
  assert.equal(yes.error, undefined);
  assert.equal(yes.confirmSensitive, true);
});

test("Look: ok unless something is off", () => {
  assert.deepEqual(readAnswerForm("preview-answer", f({ preview_E1: "ok", preview_E1_text: "", preview_SCR1: "ok", preview_SCR1_text: "The button goes on top" })).values, { E1: "ok", SCR1: "The button goes on top" });
});
