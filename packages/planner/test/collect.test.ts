import { test } from "node:test";
import assert from "node:assert/strict";
import { collectItems } from "../src/collect.js";
import { parseSteps } from "../src/planfiles.js";
import { STEPS, outline } from "./fixtures.js";

const planSteps = parseSteps(STEPS);

test("identical outlines with no guesses give no items", () => {
  const r = collectItems({ outlines: { a: outline("a"), b: outline("b") }, planSteps, repoTree: [], lint: [], dismissed: [] });
  assert.equal(r.items.length, 0);
});

test("guesses, missing questions, file additions and differences all become items", () => {
  const a = outline("a", [{ what: "exit code on error", assumed: "1" }]);
  const b = outline("b", [], ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/count.ts", "test/count.test.ts", "src/cli.ts"]);
  b.steps[0].libraries = [{ name: "typescript", version: "5.6.3" }];
  (b as any).missing = [{ where: "BUILD_STEPS.md: step 1", question: "What does an unreadable file print?" }];
  const r = collectItems({ outlines: { a, b }, planSteps, repoTree: [], lint: [], dismissed: [] });
  const by = (s: string) => r.items.filter((i) => i.source === s);
  assert.equal(by("guess").length, 1);
  assert.equal(by("missing").length, 1);
  assert.equal(by("missing")[0].step, 1);
  assert.ok(by("files").some((i) => /src\/cli\.ts/.test(i.text)));
  assert.ok(by("diff").some((i) => /typescript/.test(i.text) && /5\.6\.3/.test(i.text)));
  assert.ok(by("diff").some((i) => /src\/cli\.ts/.test(i.text)));
});

test("a dismissed guess doesn't come back", () => {
  const a = outline("a", [{ what: "Indentation style", assumed: "2 spaces" }]);
  const r = collectItems({ outlines: { a, b: outline("b") }, planSteps, repoTree: [], lint: [], dismissed: ["indentation style assumed 2 spaces"] });
  assert.equal(r.items.length, 0);
  assert.equal(r.dismissedHits, 1);
});

test("signatures that differ only in spacing or keywords are the same", () => {
  const a = outline("a");
  const b = outline("b");
  b.steps[0].interfaces = [{ name: "src/count.ts countWords", signature: "export function countWords( text: string ): number;" }];
  const r = collectItems({ outlines: { a, b }, planSteps, repoTree: [], lint: [], dismissed: [] });
  assert.equal(r.items.length, 0);
});

test("an outline that wouldn't satisfy a confirmed example is an item, and so is a disagreement on it", () => {
  const a: any = outline("a");
  const b: any = outline("b");
  a.examples = [{ id: "E1", satisfied: true, output: "words: 2" }];
  b.examples = [{ id: "E1", satisfied: false, output: "2", why: "the plan prints only the number" }];
  const r = collectItems({ outlines: { a, b }, planSteps, repoTree: [], lint: [], dismissed: [] });
  assert.ok(r.items.some((i) => i.source === "example" && /E1/.test(i.text) && /only the number/.test(i.text)));
  assert.ok(r.items.some((i) => i.source === "diff" && /E1: a says satisfied, b says not satisfied/.test(i.text)));
});
