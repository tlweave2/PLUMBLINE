import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PlanRun } from "../src/engine.js";
import { DEFAULT_CONFIG, PlanConfig } from "../src/config.js";
import { fakeClient, type CallRequest, type ModelClient } from "../src/models.js";
import { sourceFromIdea } from "../src/source.js";
import { normaliseIntake, renderIntake, parseIntake } from "../src/intake.js";
import { validateScreens, validateLayout, renderLayoutHtml, renderLayoutAscii } from "../src/layout.js";
import { renderAnswers, parseAnswers, validateChoices } from "../src/choices.js";
import { main, parseArgs } from "../src/cli.js";
import { AGENTS, DECISIONS, SPEC, STEPS, fence, outline, withTaste, fakePlanCheck } from "./fixtures.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "onplan-intake-"));
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

const config: PlanConfig = {
  ...structuredClone(DEFAULT_CONFIG),
  drafter: "a",
  sorter: "a",
  reviser: "a",
  generalizer: "a",
  outliners: ["a", "b"],
  models: [
    { id: "a", api: "fake", pricePerMTok: { input: 1, output: 1 } },
    { id: "b", api: "fake" },
  ],
  maxRounds: 4,
  whenKeyMissing: "error",
};

const SCREEN: any = { id: "SCR1", name: "Main", examples: ["E1"], layout: { type: "header", label: "Count", children: [{ type: "form", label: "Choose a file", children: [{ type: "button", label: "Count words" }] }] } };

function brain(calls: CallRequest[], opts: { screens?: boolean; sortMode?: "person" | "default" } = {}) {
  const id = "a";
  return (req: CallRequest): string => {
    calls.push(req);
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    const round = Number(/^r(\d+)/.exec(req.callId)?.[1]);
    if (tag === "look") return fence({ look_md: "# Look\n\n- Layout: one column\n- Colours: #112233 background, #fafafa text\n- [NOT PINNED: spacing]" });
    if (tag === "intent") {
      const flow = "Count the words in a file";
      return fence({ playback: { for_whom: "Writers", problem: "Knowing a file's length", flows: [flow], out_of_scope: ["Counting lines"], assumptions: ["Words split on whitespace", "Output goes to stdout", "Files are UTF-8"] }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow, kind: n === 3 ? "error" : "normal", given: `file ${n}`, then: `words: ${n}` })), ...withTaste(req.user) });
    }
    if (tag === "preview") return fence({ previews: [1, 2, 3].map((n) => ({ example: `E${n}`, output: `words: ${n}` })), ...(opts.screens === false ? {} : { screens: [SCREEN] }) });
    if (tag === "draft" || tag === "import") {
      const ids = [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
      const keep = [...req.user.matchAll(/^- \*\*DEC-\d+\*\*.*$/gm)].map((m) => m[0]);
      const decisions_md = keep.length ? `# Decisions\n\n## Stated by the person at intake (2026-12-22)\n\n${keep.join("\n")}\n` : DECISIONS;
      const ui = new Set(["pages", "design_source", "accessibility", "browsers", "styling", "device_features", "controls"]);
      return fence({
        spec_md: SPEC,
        build_steps_md: STEPS,
        agents_md: AGENTS,
        decisions_md,
        catalog: ids.map((q) => (q === "versions" ? { id: q, status: "open", where: "the idea names no versions" } : ui.has(q) ? { id: q, status: "answered", answer: "x", where: req.user.includes("LOOK.md") ? "LOOK.md" : "idea" } : { id: q, status: "answered", answer: "x", where: "idea" })),
      });
    }
    if (tag === "sort") {
      const items = [...req.user.matchAll(/^- (I\d+) \[([a-z]+)/gm)].map((m) => ({ id: m[1], source: m[2] }));
      const mode = opts.sortMode ?? "person";
      return fence({
        choices: items.map((it, i) => {
          const topic = it.source === "catalog" && req.user.includes("styling") ? "look" : "other";
          if (mode === "default") return { item_ids: [it.id], question: `Question ${i + 1}`, steps: [1], topic, kind: "default", proposed_decision: "Use the safe default.", reason: "Safe." };
          return { item_ids: [it.id], question: `Which version ${i + 1}?`, steps: [1], topic, kind: "person", options: [{ label: "5.7.2", decision: "Pin typescript 5.7.2.", changes: "Newest." }, { label: "5.6.3", decision: "Pin typescript 5.6.3.", changes: "Older." }], recommended: 0, reason: "Newest." };
        }),
      });
    }
    if (tag === "revise") return fence({ spec_md: SPEC, build_steps_md: STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"), agents_md: AGENTS, changes: [] });
    if (tag === "outline") {
      const o: any = outline(id);
      o.examples = [1, 2, 3].map((n) => ({ id: `E${n}`, satisfied: true, output: `words: ${n}` }));
      return fence(o);
    }
    if (tag === "generalize") return fence({ additions: [] });
    if (tag === "plancheck") return fence(fakePlanCheck(req.user));
    throw new Error(`unexpected ${tag} ${round}`);
  };
}

function clients(calls: CallRequest[], opts: { screens?: boolean; sortMode?: "person" | "default" } = {}): Record<string, ModelClient> {
  return { a: fakeClient(config.models[0], brain(calls, opts)), b: fakeClient(config.models[1], brain(calls, opts)) };
}

function answer(file: string, value: string) {
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^Answer:[ \t]*$/gm, `Answer: ${value}`));
}

test("renderIntake and parseIntake round-trip every field and image list", () => {
  const form = normaliseIntake({
    users: { who: "Writers", howMany: "about 20", technical: "not very" },
    mustHave: "Count words\nShow the count",
    mustNotHave: "Login",
    stack: { language: "TypeScript", framework: "you choose", database: "Postgres" },
    hosting: "Coolify",
    budget: { hostingPerMonth: "$5", aiPerMonth: "$0" },
    look: { references: "like Notion", images: ["a.png", "b.webp"] },
  });
  assert.deepEqual(parseIntake(renderIntake(form)), form);
  assert.deepEqual(parseIntake(renderIntake(normaliseIntake())), normaliseIntake());
});

test("stated intake answers become DECs before intent, images reach the model and only their sha256 is saved, and LOOK.md lands in final/", async () => {
  const dir = tmp();
  const png = path.join(dir, "sketch.png");
  fs.writeFileSync(png, PNG);
  const form = normaliseIntake({
    users: { who: "Writers", howMany: "20", technical: "low" },
    mustHave: "Count words",
    mustNotHave: "Login",
    stack: { language: "TypeScript", framework: "Next.js", database: "Postgres" },
    hosting: "Coolify",
    budget: { hostingPerMonth: "$5", aiPerMonth: "$0" },
    look: { references: "like Notion", images: [png] },
  });
  const calls: CallRequest[] = [];
  const run = PlanRun.start(path.join(dir, "run"), sourceFromIdea("A web app that counts words in a file.", form), { config, clients: clients(calls), today: () => "2026-12-22" });
  const decBefore = fs.readFileSync(path.join(dir, "run", "plan", "DECISIONS.md"), "utf8");
  assert.match(decBefore, /\*\*DEC-01\*\* Users: Writers; 20; low\. Why: stated by the person at intake\./);
  assert.match(decBefore, /\*\*DEC-04\*\* Stack: TypeScript; Next\.js\./);
  let r = await run.run();
  assert.equal(r.phase, "intent_answer");
  const lookCall = calls.find((c) => /^\[onplan:look\]/.test(c.system));
  assert.ok(lookCall?.images?.length === 1, "the look call got the image");
  assert.equal(lookCall!.images![0].sha256.length, 64);
  const record = JSON.parse(fs.readFileSync(path.join(dir, "run", "calls", "r0-look-a.json"), "utf8"));
  assert.equal(record.images[0].sha256, lookCall!.images![0].sha256);
  assert.ok(!JSON.stringify(record).includes(PNG.toString("base64")), "call record never stores image bytes");
  const intentCall = calls.find((c) => /^\[onplan:intent\]/.test(c.system));
  assert.match(intentCall!.user, /Decisions stated by the person at intake/);
  assert.match(intentCall!.user, /DEC-01/);
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "LOOK.md"), "utf8"), /#112233/);

  answer(path.join(dir, "run", "intent", "answers.md"), "ok");
  r = await run.apply();
  assert.equal(r.phase, "answer", r.message);
  const draftCall = calls.find((c) => /^\[onplan:draft\]/.test(c.system));
  assert.match(draftCall!.user, /LOOK\.md \(the look and feel/);
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "DECISIONS.md"), "utf8"), /stated by the person at intake/);
  const choices = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "choices.json"), "utf8"));
  for (const c of choices) {
    const id = path.join(dir, "run", "rounds", "00", "answers.md");
    answer(id, c.kind === "person" ? "1" : c.kind === "not_a_choice" ? "dismiss" : "accept");
  }
  r = await run.apply();
  assert.equal(r.phase, "preview_answer", r.message);
  const previewAnswers = path.join(dir, "run", "preview", "answers.md");
  assert.match(fs.readFileSync(previewAnswers, "utf8"), /## SCR1 Main/);
  for (const id of ["E1", "E2", "E3", "SCR1"]) {
    const text = fs.readFileSync(previewAnswers, "utf8").replace(new RegExp(`(^## ${id}\\b[\\s\\S]*?^Answer:)[ \\t]*$`, "m"), "$1 ok");
    fs.writeFileSync(previewAnswers, text);
  }
  r = await run.apply();
  assert.equal(r.phase, "done", r.message);
  assert.ok(fs.existsSync(path.join(dir, "run", "final", "LOOK.md")));
  assert.ok(fs.existsSync(path.join(dir, "run", "final", "INTAKE.md")));
  assert.match(fs.readFileSync(path.join(dir, "run", "final", "DECISIONS.md"), "utf8"), /stated by the person at intake/);
});

test("you choose fields are always person choices and a stated intake answer settles a choice as answered_by_plan", async () => {
  const dir = tmp();
  const form = normaliseIntake({
    users: { who: "Writers", howMany: "20", technical: "low" },
    mustHave: "Count words",
    mustNotHave: "Login",
    stack: { language: "you choose", framework: "you choose", database: "you choose" },
    hosting: "you choose",
    budget: { hostingPerMonth: "$0", aiPerMonth: "$0" },
    look: { references: "like Notion", images: [] },
  });
  const calls: CallRequest[] = [];
  const run = PlanRun.start(path.join(dir, "run"), sourceFromIdea("A web app that counts words in a file.", form), { config, clients: clients(calls, { sortMode: "default" }), today: () => "2026-12-22" });
  await run.run();
  answer(path.join(dir, "run", "intent", "answers.md"), "ok");
  const r = await run.apply();
  assert.equal(r.phase, "answer", r.message);
  const choices = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "choices.json"), "utf8"));
  const items = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "items.json"), "utf8"));
  const intakeItems = items.filter((i: any) => i.source === "intake");
  assert.ok(intakeItems.length >= 3, "stack, data and hosting left open became items");
  for (const it of intakeItems) {
    const c = choices.find((x: any) => x.item_ids.includes(it.id));
    assert.equal(c.kind, "person", `${it.text} is always a person choice`);
    assert.ok(c.options?.length >= 2);
  }
  const styling = items.find((i: any) => /Styling/i.test(i.text) || /styling/i.test(i.text));
  if (styling) {
    const c = choices.find((x: any) => x.item_ids.includes(styling.id));
    assert.equal(c.kind, "answered_by_plan");
    assert.match(c.proposed_decision, /Look and feel/);
  }
});

test("sensitive topic defaults stay unanswered until the person answers; old choices without a topic still parse", () => {
  const raw = {
    choices: [
      { item_ids: ["I1"], question: "Which stack?", steps: [1], topic: "stack", kind: "default", proposed_decision: "Use TypeScript.", reason: "Safe." },
      { item_ids: ["I2"], question: "Which colour?", steps: [1], topic: "other", kind: "default", proposed_decision: "Use blue.", reason: "Safe." },
      { item_ids: ["I3"], question: "What is the limit?", steps: [1], topic: "cost", kind: "find_out", proposed_decision: "The free tier limit.", find_out_where: "docs", reason: "Fact." },
    ],
  };
  const items = [{ id: "I1", source: "catalog" as const, models: [], text: "a" }, { id: "I2", source: "catalog" as const, models: [], text: "b" }, { id: "I3", source: "catalog" as const, models: [], text: "c" }];
  const { choices, errors } = validateChoices(raw, items);
  assert.deepEqual(errors, []);
  assert.equal(choices[0].topic, "stack");
  const md = renderAnswers(0, ".", choices, items);
  assert.match(md, /## C1 \[default\] Which stack\?[\s\S]*?Answer:\n/);
  assert.match(md, /## C2 \[default\] Which colour\?[\s\S]*?Answer: accept/);
  assert.match(md, /## C3 \[find_out\] What is the limit\?[\s\S]*?Answer:\n/);
  const parsed = parseAnswers(md, choices);
  assert.ok(parsed.errors.some((e) => /C1: no answer yet/.test(e)));
  assert.ok(parsed.errors.some((e) => /C3: no answer yet/.test(e)));
  assert.ok(!parsed.errors.some((e) => /C2/.test(e)));
  const old = validateChoices({ choices: [{ item_ids: ["I1"], question: "Old?", steps: [], kind: "default", proposed_decision: "Old default.", reason: "" }] }, [{ id: "I1", source: "catalog", models: [], text: "a" }]);
  assert.equal(old.choices[0].topic, "other");
  assert.match(renderAnswers(0, ".", old.choices, [{ id: "I1", source: "catalog", models: [], text: "a" }]), /Answer: accept/);
});

test("screen layouts validate, render escaped grey HTML and ASCII, and a wrong screen goes back into the loop as an item", async () => {
  assert.deepEqual(validateScreens([SCREEN]), []);
  assert.ok(validateLayout({ type: "nope" }).some((e) => /not one of/.test(e)));
  assert.ok(validateLayout({ type: "text", label: "x".repeat(81) }).some((e) => /80 characters/.test(e)));
  const many = { type: "list", children: Array.from({ length: 61 }, () => ({ type: "text", label: "x" })) };
  assert.ok(validateLayout(many).some((e) => /at most 60/.test(e)));
  const html = renderLayoutHtml({ type: "text", label: "<script>alert(1)</script>" });
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /background:#eee/);
  const ascii = renderLayoutAscii(SCREEN.layout);
  assert.match(ascii, /\+---/);
  assert.match(ascii, /header: Count/);

  const dir = tmp();
  const calls: CallRequest[] = [];
  const run = PlanRun.start(path.join(dir, "run"), sourceFromIdea("A web app that counts words in a file."), { config, clients: clients(calls), today: () => "2026-12-22" });
  await run.run();
  answer(path.join(dir, "run", "intent", "answers.md"), "ok");
  let r = await run.apply();
  assert.equal(r.phase, "answer", r.message);
  const choices0 = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "choices.json"), "utf8"));
  for (const c of choices0) answer(path.join(dir, "run", "rounds", "00", "answers.md"), c.kind === "person" ? "1" : "accept");
  r = await run.apply();
  assert.equal(r.phase, "preview_answer", r.message);
  const pvFile = path.join(dir, "run", "preview", "answers.md");
  let text = fs.readFileSync(pvFile, "utf8");
  for (const id of ["E1", "E2", "E3"]) text = text.replace(new RegExp(`(^## ${id}\\b[\\s\\S]*?^Answer:)[ \\t]*$`, "m"), "$1 ok");
  text = text.replace(/(^## SCR1\b[\s\S]*?^Answer:)[ \t]*$/m, "$1 The header should be a nav bar");
  fs.writeFileSync(pvFile, text);
  r = await run.apply();
  assert.equal(r.phase, "answer", "a wrong screen goes back into the loop");
  const items = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "02", "items.json"), "utf8"));
  assert.ok(items.some((i: any) => i.source === "preview" && /SCR1 screen layout is wrong: The header should be a nav bar/.test(i.text)), JSON.stringify(items));
});

test("changing a locked decision adds a replacing DEC, marks the old one replaced, and outlines only the steps it touches", async () => {
  const dir = tmp();
  const files = {
    "SPEC.md": SPEC,
    "BUILD_STEPS.md": STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"),
    "AGENTS.md": AGENTS,
    "DECISIONS.md": "# demo build decisions\n\n- **DEC-01** Pin typescript 5.7.2. Why: The person picked it.\n",
  };
  const calls: CallRequest[] = [];
  const change = { from: "DEC-01", to: "Use typescript 5.6.3", why: "An older toolchain is needed" };
  const item = { source: "change" as const, models: [], text: `The person changed DEC-01 from "Pin typescript 5.7.2. Why: The person picked it." to "Use typescript 5.6.3", because An older toolchain is needed` };
  const run = PlanRun.adopt(path.join(dir, "run"), "repo", files, [], [item], { config, clients: clients(calls), today: () => "2026-12-22", change });
  let r = await run.run();
  assert.equal(r.phase, "answer", r.message);
  const choices = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "choices.json"), "utf8"));
  assert.equal(choices[0].kind, "person");
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  r = await run.apply();
  assert.equal(r.phase, "done", r.message);
  const dec = fs.readFileSync(path.join(dir, "run", "plan", "DECISIONS.md"), "utf8");
  assert.match(dec, /\*\*DEC-01\*\* Pin typescript 5\.7\.2\. Why: The person picked it\. \(replaced by DEC-02\)/);
  assert.match(dec, /\*\*DEC-02\*\* Use typescript 5\.6\.3 \(replaces DEC-01\) Why: An older toolchain is needed \(the person changed DEC-01 after lock\)/);
  assert.deepEqual(run.state.onlySteps, [1]);
  const outlineCall = calls.find((c) => /^\[onplan:outline\]/.test(c.system));
  assert.match(outlineCall!.user, /Outline only these steps\nSteps 1\./);
});

test("CLI parses --intake and --change flags and runs both paths", async () => {
  const a = parseArgs(["idea.md", "--intake", "intake.md", "--dir", "plans/x"]);
  assert.equal(a.positional, "idea.md");
  assert.equal(a.intake, "intake.md");
  assert.equal(a.dir, "plans/x");
  const b = parseArgs(["--change", "DEC-12", "new decision", "--why", "reason", "--dir", "plans/x"]);
  assert.equal(b.change, "DEC-12");
  assert.equal(b.positional, "new decision");
  assert.equal(b.why, "reason");

  const dir = tmp();
  const cfgFile = path.join(dir, "plan.config.json");
  fs.writeFileSync(cfgFile, JSON.stringify({ drafter: "a", sorter: "a", reviser: "a", generalizer: "a", outliners: ["a", "b"], models: [{ id: "a", api: "manual" }, { id: "b", api: "manual" }], whenKeyMissing: "manual" }));
  const idea = path.join(dir, "idea.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const intake = path.join(dir, "intake.md");
  fs.writeFileSync(intake, renderIntake(normaliseIntake({ users: { who: "Writers", howMany: "10", technical: "low" }, mustHave: "Count", mustNotHave: "Login", stack: { language: "TypeScript", framework: "", database: "" }, hosting: "local", budget: { hostingPerMonth: "0", aiPerMonth: "0" }, look: { references: "", images: [] } })));
  const runDir = path.join(dir, "run");
  const code = await main([idea, "--intake", intake, "--dir", runDir, "--config", cfgFile]);
  assert.equal(code, 0);
  assert.ok(fs.existsSync(path.join(runDir, "input", "intake.md")));
  const prompt = fs.readFileSync(path.join(runDir, "manual", "r0-intent-a.prompt.md"), "utf8");
  assert.match(prompt, /Decisions stated by the person at intake/);
  assert.match(prompt, /DEC-01/);

  const repo = path.join(dir, "repo");
  fs.mkdirSync(repo);
  fs.writeFileSync(path.join(repo, "SPEC.md"), SPEC);
  fs.writeFileSync(path.join(repo, "BUILD_STEPS.md"), STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"));
  fs.writeFileSync(path.join(repo, "DECISIONS.md"), "# Decisions\n\n- **DEC-01** Pin typescript 5.7.2. Why: picked.\n");
  const prev = process.cwd();
  try {
    process.chdir(repo);
    const changeDir = path.join(dir, "change");
    const c2 = await main(["--change", "DEC-01", "Use typescript 5.6.3", "--why", "older toolchain", "--dir", changeDir, "--config", cfgFile]);
    assert.equal(c2, 0);
    const state = JSON.parse(fs.readFileSync(path.join(changeDir, "state.json"), "utf8"));
    assert.deepEqual(state.change, { from: "DEC-01", to: "Use typescript 5.6.3", why: "older toolchain" });
    const sortPrompt = fs.readFileSync(path.join(changeDir, "manual", "r0-sort-a.prompt.md"), "utf8");
    assert.match(sortPrompt, /The person changed DEC-01/);
  } finally {
    process.chdir(prev);
  }
});
