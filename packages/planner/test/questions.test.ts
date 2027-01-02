import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PlanRun, type Deps } from "../src/engine.js";
import { DEFAULT_CONFIG, type PlanConfig } from "../src/config.js";
import { ModelCallError, fakeClient, type CallRequest } from "../src/models.js";
import { sourceFromIdea } from "../src/source.js";
import { emptyIntake } from "../src/intake.js";
import { choiceAudience, isOpen, resolveBuilder, type Choice } from "../src/choices.js";
import { isBuilderText, itemAudience } from "../src/audience.js";
import { itemAudience as fromIndex } from "../src/index.js";
import { AGENTS, DECISIONS, SPEC, STEPS, fence, outline, withTaste, fakePlanCheck } from "./fixtures.js";

const IDEA = "A tiny habit tracker web page for me: add a habit, tick it off each day and see my streak.";
const config: PlanConfig = {
  ...structuredClone(DEFAULT_CONFIG), drafter: "a", sorter: "a", reviser: "a", generalizer: "a", outliners: ["a2", "b"], maxRounds: 2,
  models: [{ id: "a", api: "fake", pricePerMTok: { input: 1000, output: 1000 } }, { id: "a2", api: "fake" }, { id: "b", api: "fake" }],
};

/** What the live test of 2026-12-24 kept asking about, with the label a model might give each. */
const BUILDER = [
  "Which test framework runs the tests?", "How should localStorage be faked in tests?", "Should the clock be a mock or a parameter?", "What does the storage wrapper return when the key is missing?",
  "How many px of padding does each habit row get?", "What font size in rem does the streak use?", "What does `streakFor()` return for an empty list?", "Which build step creates PROGRESS.md?",
  "Should a pre-commit hook run the check?", "Which file wrapper reads the saved data?", "What is the CSS breakpoint for phones?", "Should package.json pin exact versions?",
];
const USER: [string, string, string][] = [
  ["What happens to a streak after a missed day?", "other", "The streak goes back to 0."], ["What do you see when saving fails?", "other", "Show \"Couldn't save. Try again.\""],
  ["Can a habit be deleted?", "other", "Yes, after a confirmation."], ["What happens with two habits of the same name?", "other", "Refuse the second one."],
  ["When does a day end?", "other", "At midnight on your device."], ["Can past days be ticked?", "other", "Only today and yesterday."], ["How long can a habit's name be?", "other", "60 characters."],
  ["Is there a limit on habits?", "other", "50 habits."], ["In which order are habits listed?", "other", "Oldest first."], ["Who can see your habits?", "security", "Only you, on this device."],
];

function brain(calls: CallRequest[], guesses: (round: number, id: string) => object[], opts: { label?: boolean; plancheck?: (user: string, n: number) => object } = {}) {
  let checks = 0;
  return (id: string) => (req: CallRequest): string => {
    calls.push(req);
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    const round = Number(/^r(\d+)/.exec(req.callId)?.[1]);
    if (tag === "intent") return fence({ playback: { for_whom: "You", problem: "Keeping habits", flows: ["Tick a habit"], out_of_scope: [], assumptions: ["a", "b", "c"] }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow: "Tick a habit", kind: "normal", given: `day ${n}`, then: `streak ${n}` })), ...withTaste(req.user) });
    if (tag === "preview") return fence({ previews: [1, 2, 3].map((n) => ({ example: `E${n}`, output: `streak ${n}` })), screens: [{ id: "SCR1", name: "Habits", examples: ["E1"], layout: { type: "list", label: "Habits" } }] });
    if (tag === "draft") return fence({ spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, decisions_md: DECISIONS, catalog: [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => ({ id: m[1], status: "answered", answer: "x", where: "LOOK.md" })) });
    if (tag === "sort") {
      const items = [...req.user.matchAll(/^- (I\d+) \[(\w+)[^\]]*\]: (.*)$/gm)].map((m) => ({ id: m[1], source: m[2], text: m[3] }));
      const label = (audience: string) => (opts.label === false ? {} : { audience });
      const own = items.filter((i) => i.source === "intake").map((i) => ({ item_ids: [i.id], question: i.text.replace("Intake: ", ""), steps: [], kind: "person", ...label("user"), topic: "other", options: [{ label: "Simple", decision: "Keep it simple.", changes: "" }, { label: "More", decision: "Do more.", changes: "" }], recommended: 0, reason: "Simple." }));
      const rest = items.filter((i) => i.source !== "intake").map((i) => {
        const known = USER.find(([q]) => i.text.startsWith(q));
        // A model gets some labels wrong: every third building detail comes back as the person's.
        const n = BUILDER.findIndex((q) => i.text.startsWith(q));
        return { item_ids: [i.id], question: i.text.replace(/ \(assumed: .*/, ""), steps: [1], kind: "default", ...label(known || n % 3 === 0 ? "user" : "builder"), topic: known?.[1] ?? "other", proposed_decision: known?.[2] ?? `Take the plain option for ${i.id}.`, reason: "Usual." };
      });
      return fence({ choices: [...own, ...rest] });
    }
    // With a plan checker in the test, revise leaves a mark so each version of the plan is a new one to check.
    if (tag === "revise") return fence(opts.plancheck ? { spec_md: `${SPEC}\nRevised in round ${round}.\n`, build_steps_md: STEPS, agents_md: AGENTS, changes: [] } : { patches: [], spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, changes: [] });
    if (tag === "outline") return fence({ ...(outline(id, guesses(round, id) as never) as object), examples: [1, 2, 3].map((n) => ({ id: `E${n}`, satisfied: true })) });
    if (tag === "generalize") return fence({ additions: [] });
    if (tag === "plancheck") return fence(opts.plancheck ? opts.plancheck(req.user, ++checks) : fakePlanCheck(req.user));
    throw new Error(`unexpected prompt ${tag}`);
  };
}

const guess = (q: string, who: "user" | "builder") => ({ what: q, assumed: "the plain one", for: who });

/** Answer every set with what is already picked, and collect the questions the person was shown. */
async function plan(b: (id: string) => (req: CallRequest) => string, extra: Partial<Deps> = {}, idea = IDEA, clientsFor?: Deps["clients"]) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "onplan-q-")), "run");
  const read = (f: string) => fs.readFileSync(path.join(dir, f), "utf8");
  const run = PlanRun.start(dir, sourceFromIdea(idea, emptyIntake()), { config, clients: clientsFor ?? Object.fromEntries(config.models.map((m) => [m.id, fakeClient(m, b(m.id))])), today: () => "2026-12-24", ...extra });
  const sets: { message: string; choices: Choice[] }[] = [];
  let r = await run.run();
  for (let i = 0; i < 8 && r.phase.endsWith("answer"); i++) {
    if (r.phase === "answer") sets.push({ message: r.message, choices: JSON.parse(read(`${run.roundDir()}/choices.json`)) });
    const f = r.files[0];
    fs.writeFileSync(f, fs.readFileSync(f, "utf8").split(/^## /m).map((s) => s.replace(/^Answer:[ \t]*$/m, `Answer: ${r.phase === "answer" ? (/^\w+ \[person\]/.test(s) ? "1" : "accept") : "ok"}`)).join("## "));
    r = await run.apply();
  }
  return { run, r, sets, read, asked: sets.flatMap((s) => s.choices.filter(isOpen).map((c) => c.question)) };
}

test("the habit tracker asks about 15 questions at most, none about tests, fakes or CSS, and stops when only building details are left", async () => {
  const calls: CallRequest[] = [];
  const b = brain(calls, (round, id) => (round === 1 ? (id === "b" ? USER.map(([q]) => guess(q, "user")) : BUILDER.slice(0, 7).map((q) => guess(q, "builder"))) : BUILDER.slice(7).map((q) => guess(q, "builder"))));
  const { run, r, sets, read, asked } = await plan(b);
  assert.equal(r.phase, "done", r.message);
  assert.ok(asked.length >= 8 && asked.length <= 15, `${asked.length} questions: ${asked.join(" | ")}`);
  assert.deepEqual(asked.filter((q) => /test|fake|mock|css|px|rem\b|hook|wrapper|PROGRESS|\(\)|package\.json/i.test(q)), []);
  assert.deepEqual(sets.map((s) => /^Set \d+/.exec(s.message)?.[0]), ["Set 1", "Set 2"], "sets count from 1");
  assert.ok(asked.includes("Who can see your habits?"), "a privacy question is asked even when the limit drops smaller ones");
  const decisions = read("final/DECISIONS.md");
  assert.equal((decisions.match(/Decided by onplan\./g) ?? []).length, BUILDER.length + (USER.length - (asked.length - sets[0].choices.length)), "every building detail, and each question past the limit, is written down as a decision");
  const ids = [...decisions.matchAll(/\*\*(DEC-\d+)\*\*/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "no decision id is used twice");
  assert.equal(calls.filter((c) => c.callId.startsWith("r3-")).length, 0, "building details alone don't start another round");
  assert.deepEqual(run.state.exit?.leftovers, []);
  assert.match(run.state.exit!.reason, /No questions were left for you/);
  // DEC-110: a new app asks its taste calls up front, and the draft is held to the whole app checklist.
  assert.match(calls.find((c) => c.system.startsWith("[onplan:intent]"))!.user, /## The person's calls to ask up front\n[\s\S]*- Look and feel/);
  assert.match(calls.find((c) => c.system.startsWith("[onplan:draft]"))!.user, /## What every app plan covers\n[\s\S]*- \*\*Empty, loading and error states:\*\*/);
  assert.match(read("final/INTENT.md"), /## The person's calls\n[\s\S]*- T1: What tone should the words have\? Short and plain\. \(suggested by onplan, taken by the person\)/);
});

test("a sorter that gives no labels still doesn't pass building details to the person", async () => {
  const { r, asked } = await plan(brain([], (round) => (round === 1 ? BUILDER.map((q) => guess(q, "user")) : []), { label: false }));
  assert.equal(r.phase, "done", r.message);
  assert.deepEqual(asked.filter((q) => BUILDER.includes(q)), []);
});

test("which questions are building details, and which only sound like it", () => {
  for (const q of BUILDER) assert.ok(isBuilderText(q), q);
  for (const [q] of USER) assert.ok(!isBuilderText(q), q);
  for (const q of ["Can teachers set a mock exam?", "How is a fake review reported?", "Should players see their test scores?", "Which webhook does the shop call?", "What profit margin is shown?"]) assert.ok(!isBuilderText(q), q);
  const c = (o: Partial<Choice>): Choice => ({ id: "C1", item_ids: ["I1"], question: "Q?", steps: [], kind: "default", proposed_decision: "X.", reason: "", ...o });
  const item = (source: "intake" | "guess" | "diff") => [{ id: "I1", source, models: [], text: "Q?" }];
  assert.equal(choiceAudience(c({ audience: "builder" }), item("intake")), "user", "what the person was asked at the start stays theirs");
  assert.equal(choiceAudience(c({}), item("guess")), "user");
  assert.equal(choiceAudience(c({}), item("diff")), "builder");
  assert.equal(itemAudience({ source: "missing", text: "Who pays?", audience: "builder" }), "builder");
  assert.equal(fromIndex, itemAudience);
});

test("a building detail with no pick takes the outliner's assumption, or is left to the reviser", () => {
  const c = (id: string, question: string): Choice => ({ id, item_ids: [`I${id.slice(1)}`], question, steps: [2], kind: "person", options: [], reason: "" });
  const out = resolveBuilder([c("C1", "Cache size (assumed: 10)"), c("C2", "Step 2 has no lock file.")], [{ id: "I1", source: "guess", models: ["a"], text: "Cache size (assumed: 10)" }, { id: "I2", source: "lint", models: [], text: "Step 2 has no lock file." }], "- **DEC-04** x");
  assert.deepEqual(out.decisions.map((d) => [d.id, d.text]), [["DEC-05", "Cache size: 10"]]);
  assert.match(out.clarifications[0].text, /simplest way that fits the plan: Step 2 has no lock file/);
});

test("a second model that fails is recorded and the round goes on; only the drafter stops a plan", async () => {
  const events: [string, Record<string, unknown>][] = [];
  const b = brain([], () => []);
  const clients = (broken: string[]) => Object.fromEntries(config.models.map((m) => {
    const ok = fakeClient(m, b(m.id));
    return [m.id, broken.includes(m.id) ? { ...ok, call: async () => { throw new ModelCallError(`${m.id} ran out of output tokens`, { input: 1000, output: 8000 }); } } : ok];
  }));
  const onEvent: Deps["onEvent"] = (type, meta) => { events.push([type, meta]); };
  const one = await plan(b, { onEvent }, IDEA, clients(["b"]));
  assert.equal(one.r.phase, "done", one.r.message);
  assert.deepEqual(events, [["plan_model_failed", { model: "b", round: 1, message: "b ran out of output tokens" }]]);
  assert.match(one.read("run-log.md"), /outliner b failed \(b ran out of output tokens\)/);
  assert.equal(one.run.state.usage.b.output, 8000, "the failed call's tokens are counted");
  const both = await plan(b, { onEvent }, IDEA, clients(["a2", "b"]));
  assert.equal(both.r.phase, "done", both.r.message);
  assert.match(both.run.state.exit!.reason, /last check of the plan couldn't run/, "a plan nobody checked says so");
  await assert.rejects(() => plan(b, { onEvent }, IDEA, clients(["a"])), /ran out of output tokens/);
});

test("the month's budget still stops the plan when an outliner hits it", async () => {
  const b = brain([], () => []);
  const stop = Object.assign(new Error("This project has used its $25 AI budget for this month."), { stopsPlan: true });
  const clients = Object.fromEntries(config.models.map((m) => [m.id, m.id === "b" ? { spec: m, call: async () => { throw stop; } } : fakeClient(m, b(m.id))]));
  await assert.rejects(() => plan(b, {}, IDEA, clients), /AI budget for this month/);
});

test("what was assumed reads as words, has no placeholders, and fits the picked budget", async () => {
  const q = (id: string, name: string, recommended: object[], labels?: Record<string, string>) => ({ id, name, question: `${name}?`, nodeType: "product", appliesWhen: "always", recommended, sources: [], ...(labels ? { labels } : {}) });
  const requirements = async () => ({ version: "1", questions: [
    q("product.regions_served", "Regions served", [{ value: ["eu", "us_ca", "us_other"], reason: "r" }]),
    q("product.paid", "Paid product", [{ value: false, reason: "r" }]),
    q("product.deployment_model", "Who runs it", [{ value: "hosted_saas", reason: "r" }], { hosted_saas: "You host it" }),
    q("area_privacy_legal.operator_legal_name", "Operator legal name", [{ draft: "the legal name from the owner's account", reason: "r" }]),
    q("product.name", "Name", [{ draft: "a short name", reason: "r" }]),
    q("product.budget_constraints", "Budget", [{ draft: "about USD 25", reason: "r" }]),
    q("area_hosting.cost_budget_monthly", "Monthly cost", [{ draft: "about USD 25", reason: "r" }]),
    q("area_hosting.backups", "Backups", [{ draft: "a backup plan", reason: "r" }]),
  ] }) as never;
  const drafted: Record<string, string> = { "product.regions_served": "eu, us ca, us other", "product.paid": "no", "product.deployment_model": "hosted saas", "area_privacy_legal.operator_legal_name": "answer", "product.name": "habitly", "area_hosting.cost_budget_monthly": "$25 a month", "area_hosting.backups": "Daily backups at $5 a month" };
  const calls: CallRequest[] = [];
  const base = brain(calls, () => []);
  const b = (id: string) => (req: CallRequest) => {
    if (/^\[onplan:draft\]/.test(req.system)) {
      calls.push(req);
      return fence({ spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, decisions_md: DECISIONS, catalog: [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => ({ id: m[1], status: "answered", answer: drafted[m[1]] ?? "x", where: drafted[m[1]] ? "recommended" : "LOOK.md" })) });
    }
    return base(id)(req).replaceAll("Keep it simple.", "Spend $0 a month.");
  };
  const { sets, read } = await plan(b, { requirements });
  const rows = JSON.parse(read("rounds/00/draft-catalog.json")) as { id: string; status: string; answer?: string; where?: string }[];
  const of = (id: string) => rows.find((c) => c.id === id);
  assert.equal(of("product.regions_served")?.answer, "European Union, California, other US states");
  assert.equal(of("product.paid")?.answer, "Free, with no payments");
  assert.equal(of("product.deployment_model")?.answer, "You host it");
  assert.equal(of("product.name")?.answer, "habitly", "a name stays as written");
  assert.equal(of("area_privacy_legal.operator_legal_name")?.status, "open");
  assert.ok(sets[0].choices.some((c) => /^Operator legal name\?/.test(c.question)), "a name only the person knows is asked, not made up");
  assert.equal(of("product.budget_constraints"), undefined, "the budget is asked, so it isn't assumed as well");
  assert.equal(of("area_hosting.cost_budget_monthly")?.answer, "Spend $0 a month.");
  assert.equal(of("area_hosting.backups")?.status, "open", "an assumption that costs more than the budget is dropped");
  assert.match(calls.find((c) => c.callId.startsWith("r0-revise"))!.user, /sets the budget\. Replace every cost figure/);
});

test("the run's spend is saved after every call, not only when a step ends", async () => {
  const seen: number[] = [];
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "onplan-q-")), "run");
  const b = brain([], () => []);
  const spy = (id: string) => (req: CallRequest) => { seen.push(JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8")).usage.a?.calls ?? 0); return b(id)(req); };
  const run = PlanRun.start(dir, sourceFromIdea(IDEA, emptyIntake()), { config, clients: Object.fromEntries(config.models.map((m) => [m.id, fakeClient(m, spy(m.id))])) });
  await run.run();
  fs.writeFileSync(path.join(dir, "intent/answers.md"), fs.readFileSync(path.join(dir, "intent/answers.md"), "utf8").replace(/^Answer:[ \t]*$/gm, "Answer: ok"));
  await run.apply(); // draft, then sort, in one step
  assert.deepEqual(seen, [0, 1, 2]);
});

test("the plan checker's gaps go back into the loop, and the plan finishes only once a check of its final version passes (DEC-110)", async () => {
  const calls: CallRequest[] = [];
  // The first check finds the sound missing; every later one finds the plan complete.
  const gap = (user: string, n: number) => {
    const all = fakePlanCheck(user);
    if (n > 1) return all;
    return { ...all, topics: all.topics.map((x) => (x.heading === "Words and tone" ? { heading: x.heading, verdict: "missing", gap: "No tone is given for the streak messages.", fill: "person", question: "How should the streak messages sound?", suggested: "Warm and short." } : x)) };
  };
  const b = brain(calls, () => [], { plancheck: gap });
  const { r, read } = await plan(b);
  assert.equal(r.phase, "done", r.message);
  const checks = calls.filter((c) => c.system.startsWith("[onplan:plancheck]"));
  assert.ok(checks.length >= 2, "checked once with the gap and again after it was filled");
  assert.match(checks[0].user, /## The app checklist\n/);
  assert.match(checks[0].user, /===== FILE: SPEC\.md =====/);
  assert.match(read("rounds/01/items.json"), /Plan check: Words and tone: Missing: No tone is given for the streak messages\. This is the person's call: How should the streak messages sound\? \(suggested: Warm and short\.\)/);
  assert.match(read("final/PLAN_CHECK.md"), /found every topic complete/);
  assert.equal(JSON.parse(read("final/onplan-record.json")).planCheck.passed, true);
});

test("a plan the checker never passes finishes with its gaps left for the person and a record that stops the lock", async () => {
  const calls: CallRequest[] = [];
  const never = (user: string) => ({ ...fakePlanCheck(user), milestones: { verdict: "thin", gap: "Step 1 has no style samples for the person to pick from." } });
  const { r, read } = await plan(brain(calls, () => [], { plancheck: never }));
  assert.equal(r.phase, "stopped", r.message);
  const rec = JSON.parse(read("final/onplan-record.json"));
  assert.equal(rec.planCheck.passed, false);
  assert.deepEqual(rec.planCheck.gaps, ["Plan check: milestones: The milestones aren't complete: Step 1 has no style samples for the person to pick from."]);
  assert.match(read("final/LEFTOVERS.md"), /Step 1 has no style samples/);
  assert.match(read("final/PLAN_CHECK.md"), /found gaps/);
});

test("onplan learns from a person's own runs without asking, and their next plan starts from it (DEC-111)", async () => {
  const gapOnce = (user: string, n: number) => {
    const all = fakePlanCheck(user);
    return n > 1 ? all : { ...all, topics: all.topics.map((x) => (x.heading === "Empty, loading and error states" ? { heading: x.heading, verdict: "thin", gap: "No wording for a failed save.", fill: "onplan" } : x)) };
  };
  const saved: any[] = [];
  const first = await (async () => {
    const calls: CallRequest[] = [];
    const b = brain(calls, () => [], { plancheck: gapOnce });
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "onplan-l-")), "run");
    const run = PlanRun.start(dir, sourceFromIdea(IDEA, emptyIntake()), { config, clients: Object.fromEntries(config.models.map((m) => [m.id, fakeClient(m, b(m.id))])), today: () => "2027-01-02", lessons: async () => [], onLessons: async (l) => { saved.push(...l); } });
    let r = await run.run();
    for (let i = 0; i < 8 && r.phase.endsWith("answer"); i++) {
      const f = r.files[0];
      let md = fs.readFileSync(f, "utf8");
      md = r.phase === "intent_answer" ? md.replace(/(## T2[\s\S]*?)Answer:[ \t]*$/m, "$1Answer: A phone held sideways, and desktop.") : md;
      fs.writeFileSync(f, md.split(/^## /m).map((s) => s.replace(/^Answer:[ \t]*$/m, `Answer: ${r.phase === "answer" ? (/^\w+ \[person\]/.test(s) ? "1" : "accept") : "ok"}`)).join("## "));
      r = await run.apply();
    }
    return { r, run, dir };
  })();
  assert.equal(first.r.phase, "done", first.r.message);
  assert.deepEqual(saved.map((l) => [l.kind, l.topic, l.text, l.pack, l.at]), [
    ["taste", "Which devices must it work on?", 'onplan suggested "Any terminal."; they chose "A phone held sideways, and desktop.".', "app", "2027-01-02"],
    ["cover", "Empty, loading and error states", "No wording for a failed save.", "app", "2027-01-02"],
  ]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(first.dir, "final", "LESSONS.json"), "utf8")).length, 2);

  // The next plan reads them: the intent suggests what they chose, and the draft and the plan checker cover the gap from the start.
  const calls: CallRequest[] = [];
  const { r } = await plan(brain(calls, () => []), { lessons: async () => saved, onLessons: async () => {} });
  assert.equal(r.phase, "done", r.message);
  const intent = calls.find((c) => c.system.startsWith("[onplan:intent]"))!.user;
  assert.match(intent, /## What this person chose on their earlier plans\n[\s\S]*- Which devices must it work on\? onplan suggested "Any terminal\."; they chose "A phone held sideways, and desktop\."/);
  assert.match(calls.find((c) => c.system.startsWith("[onplan:draft]"))!.user, /## What this person's earlier plans missed at first\n[\s\S]*- \*\*Empty, loading and error states:\*\* No wording for a failed save\./);
  assert.match(calls.find((c) => c.system.startsWith("[onplan:plancheck]"))!.user, /No wording for a failed save\./);
});
