import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlaceholder, plainText, readable, userText } from "../src/index.js";

test("broken punctuation is fixed, and real abbreviations are left alone", () => {
  assert.equal(plainText("The day ends at midnight (which is my guess)., when the streak is counted."), "The day ends at midnight (which is my guess), when the streak is counted.");
  assert.equal(plainText("It saves at once., so nothing is lost."), "It saves at once, so nothing is lost.");
  assert.equal(plainText("Fruit, bread, etc., in a list."), "Fruit, bread, etc., in a list.");
  assert.equal(plainText("It prints `a)., b`."), "It prints a)., b.", "text in backticks is never changed");
});

test("internal ids never reach a person", () => {
  for (const [from, to] of [
    ["Habits are kept on the device (DEC-13).", "Habits are kept on the device."],
    ["The plan covers it (R1–R12, E4).", "The plan covers it."],
    ["This breaks R1–R12.", "This breaks the requirements."],
    ["DEC-13 says so.", "An earlier decision says so."],
    ["It follows DEC-02 and DEC-13.", "It follows earlier decisions."],
    ["See DEC-04: Hosting: Coolify.", "Hosting: Coolify."],
    ['The person changed DEC-03 from "a" to "b"', 'The person changed an earlier decision from "a" to "b"'],
    ["Taken from the idea (S2, E4).", "Taken from the idea."],
    ["Files go to Cloudflare R2 or Amazon's storage (S3).", "Files go to Cloudflare R2 or Amazon's storage (S3)."],
  ]) assert.equal(plainText(from), to);
});

test("spaces that matter are marked, ordinary ones are not", () => {
  const parts = userText("'Drink  water' duplicates 'Drink water'");
  assert.deepEqual(parts, [{ kind: "text", text: "'Drink" }, { kind: "space", text: "  " }, { kind: "text", text: "water' duplicates 'Drink water'" }]);
  assert.deepEqual(userText("the name 'water ' is trimmed").filter((p) => p.kind === "space"), [{ kind: "space", text: " " }]);
  for (const s of ["One sentence.  Another one.", "the users' own habits and 'a' and 'b' lists", "  indented"]) assert.equal(userText(s).some((p) => p.kind === "space"), false, s);
});

test("backticks become code", () => {
  assert.deepEqual(userText("Run `npm test` now"), [{ kind: "text", text: "Run " }, { kind: "code", text: "npm test" }, { kind: "text", text: " now" }]);
  assert.deepEqual(userText("```\na  b\nc\n```"), [{ kind: "code", text: "a  b\nc" }]);
  assert.equal(plainText("a lone ` stays"), "a lone ` stays");
});

test("catalog codes read as labels, and sentences are left alone", () => {
  assert.equal(readable("eu, us ca, us other"), "European Union, California, other US states");
  assert.equal(readable("no", { id: "product.has_accounts" }), "No accounts or sign-in");
  assert.equal(readable("no"), "No");
  assert.equal(readable("email_password"), "Email password");
  assert.equal(readable('{"build": 0, "monthly_run": 5}'), "Build: 0, Monthly run: 5");
  assert.equal(readable("Store data in the EU, and nowhere else."), "Store data in the EU, and nowhere else.");
  for (const s of ["answer", "<legal name>", "string", "TBD"]) assert.ok(isPlaceholder(s), s);
  for (const s of ["Ana Lopez", "Lap Counter", "", undefined]) assert.ok(!isPlaceholder(s), String(s));
});
