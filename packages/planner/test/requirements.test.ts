import test from "node:test";
import assert from "node:assert/strict";
import { answerText, applies, evaluate, factsFrom, pickRecommended, renderRequirements, requirementsToAsk, withRecommended, type Choice, type Item, type RequirementQuestion } from "../src/index.js";

const q = (o: Partial<RequirementQuestion>): RequirementQuestion => ({ id: "product.x", name: "X", question: "X?", nodeType: "product", appliesWhen: "always", recommended: [], sources: [], ...o });

test("conditions: true, false, or unknown", () => {
  const f = { "product.platforms": ["web"], "product.paid": true, "product.min_user_age": 16 };
  const cases: [string, boolean | undefined][] = [
    ["always", true],
    ["product.platforms has 'web'", true],
    ["product.platforms in ['ios', 'android']", false],
    ["not product.platforms has 'ios'", true],
    ["product.paid = true and (not filled(product.monetization) or product.monetization has 'x')", undefined],
    ["product.platforms has 'ios' and product.audience has 'consumer'", false],
    ["product.platforms has 'web' or product.audience has 'consumer'", true],
    ["product.min_user_age < 13", false],
    ["product.min_user_age >= 16", true],
    ["exists feature.kind = 'sign_up'", undefined],
    ["product.paid", true],
    ["product.paid = ", undefined],
    ["when it feels right", undefined],
    ["(product.paid = true", undefined],
  ];
  for (const [text, want] of cases) assert.equal(evaluate(text, f), want, text);
});

test("the first entry that matches is picked; one that can't be read means the last", () => {
  const platforms = q({ recommended: [{ when: "product.platforms has 'ios'", value: "phone", reason: "a" }, { when: "product.platforms has 'web'", value: "browser", reason: "b" }, { value: "other", reason: "c" }] });
  assert.equal(pickRecommended(platforms, factsFrom(["web"]))?.value, "browser");
  assert.equal(pickRecommended(platforms, factsFrom(["mobile"]))?.value, "phone");
  assert.equal(pickRecommended(platforms, {})?.value, "other");
  const broken = q({ recommended: [{ when: "%% nonsense", value: "no", reason: "" }, { when: "product.platforms has 'web'", value: "no", reason: "" }, { value: "fallback", reason: "" }] });
  assert.equal(pickRecommended(broken, factsFrom(["web"]))?.value, "fallback");
  assert.deepEqual(pickRecommended(q({ id: "product.platforms", recommended: [{ value: ["web"], reason: "" }] }), factsFrom(["cli"]))?.value, ["cli"]);
});

test("which questions are asked, and how they read", () => {
  const f = factsFrom(["web"]);
  assert.equal(applies(q({ appliesWhen: "product.is_game = true" }), f), false);
  assert.equal(applies(q({ nodeType: "integration" }), f), undefined);
  assert.equal(answerText(q({ name: "Paid" }), { value: false, reason: "" }), "Paid: No");
  assert.equal(answerText(q({ name: "Regions" }), { value: ["eu", "us_ca"], reason: "" }), "Regions: European Union, California");
  const asked = requirementsToAsk({ version: "1", questions: [
    q({ id: "product.paid", question: "Will anyone pay?", recommended: [{ value: false, reason: "" }] }),
    q({ id: "product.name", question: "What is it called?", recommended: [{ draft: "a short name", reason: "" }] }),
    q({ id: "product.game", appliesWhen: "product.is_game = true" }),
    q({ id: "feature.refunds", nodeType: "feature", question: "Refunds?", appliesWhen: "feature.kind = 'refunds'", recommended: [{ value: "manual", reason: "" }] }),
  ] }, f);
  const text = renderRequirements(asked);
  assert.match(text, /^- product\.paid: Will anyone pay\? Recommended: no\.$/m);
  assert.match(text, /^- product\.name: What is it called\? Write: a short name\.$/m);
  assert.match(text, /only for plans they fit[\s\S]*^- feature\.refunds: Refunds\? Recommended: manual\. Only if: feature\.kind = 'refunds'\.$/m);
  assert.doesNotMatch(text, /product\.game/);
});

test("catalog items reach the person already answered", () => {
  const item = (o: Partial<Item> = {}): Item => ({ id: "I1", source: "catalog", models: [], text: "Paid?", recommended: { decision: "Paid: no", reason: "Free is simpler." }, ...o });
  const base: Choice = { id: "C1", item_ids: ["I1"], question: "Paid?", steps: [], kind: "find_out", proposed_decision: "Ask around.", reason: "?" };
  assert.deepEqual(withRecommended(base, [item()]), { ...base, kind: "default", proposed_decision: "Paid: no", reason: "Free is simpler." });
  const person: Choice = { ...base, kind: "person", options: [{ label: "Yes", decision: "Charge.", changes: "" }, { label: "No", decision: "Free.", changes: "" }], recommended: 0 };
  assert.equal(withRecommended(person, [item()]).recommended, 1);
  const other = withRecommended(person, [item({ recommended: { decision: "Paid: later", reason: "" } })]);
  assert.equal(other.options![other.recommended!].decision, "Paid: later");
  assert.equal(other.options!.length, 3);
  assert.deepEqual(withRecommended(base, [item(), item({ id: "I2", recommended: undefined })]), base, "a choice about something else too keeps the sorter's proposal");
});
