import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PlanRun } from "../src/engine.js";
import { DEFAULT_CONFIG, PlanConfig } from "../src/config.js";
import { CallRequest, NeedsManualAnswer, fakeClient, ModelClient } from "../src/models.js";
import { readSource } from "../src/source.js";
import { AGENTS, DECISIONS, REPO_SPEC, REPO_STEPS, SPEC, STEPS, fence, outline } from "./fixtures.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "onplan-"));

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
};

/** What each fake model answers, by the prompt's tag line and the round in the call id. */
function brain(id: string, calls: CallRequest[]) {
  return (req: CallRequest): string => {
    calls.push(req);
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    const round = Number(/^r(\d+)/.exec(req.callId)?.[1]);
    if (tag === "intent") {
      const flow = "Count the words in a file";
      // A repo plan plays back what the person wants next; with an empty idea box onplan asks them instead.
      const next = /## REPO_MAP\.md/.test(req.user) ? (/in their words\n\n(.+)/.exec(req.user)?.[1] ? [/in their words\n\n(.+)/.exec(req.user)![1]] : []) : undefined;
      return fence({ playback: { for_whom: "Writers", problem: "Knowing a file's length", flows: [flow], out_of_scope: ["Counting lines"], assumptions: ["Words are split on whitespace", "Output goes to stdout", "Files are UTF-8"], ...(next ? { next } : {}) }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow, kind: n === 3 ? "error" : "normal", given: `file ${n}`, then: `words: ${n}` })) });
    }
    if (tag === "preview") return fence({ previews: [1, 2, 3].map((n) => ({ example: `E${n}`, output: `words: ${n}` })) });
    if (tag === "draft") {
      const ids = [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
      return fence({ spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, decisions_md: DECISIONS, catalog: ids.map((q) => (q === "versions" ? { id: q, status: "open", where: "the idea names no versions" } : { id: q, status: "answered", answer: "x", where: "idea" })) });
    }
    if (tag === "sort") {
      const items = [...req.user.matchAll(/^- (I\d+) \[/gm)].map((m) => m[1]);
      return fence({ choices: [{ item_ids: items, question: "Which TypeScript version?", steps: [1], kind: "person", options: [{ label: "5.7.2", decision: "Pin typescript 5.7.2.", changes: "Newest." }, { label: "5.6.3", decision: "Pin typescript 5.6.3.", changes: "Older." }], recommended: 0, reason: "Newest stable." }] });
    }
    if (tag === "revise") return fence({ spec_md: SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"), agents_md: AGENTS, changes: [] });
    if (tag === "outline") {
      const o: any = round === 1 && id === "a" ? outline(id, [{ what: "Exit code when the file is missing", assumed: "1" }]) : outline(id);
      o.examples = [1, 2, 3].map((n) => ({ id: `E${n}`, satisfied: true, output: `words: ${n}` }));
      return fence(o);
    }
    if (tag === "generalize") return fence({ additions: [{ type: "cli", id: "cli_missing_input_code", question: "Which exit code does a missing input file give?", why: "Asked in an outline round." }] });
    throw new Error(`unexpected prompt ${tag}`);
  };
}

function clients(calls: CallRequest[]): Record<string, ModelClient> {
  return { a: fakeClient(config.models[0], brain("a", calls)), b: fakeClient(config.models[1], brain("b", calls)) };
}

function answer(file: string, value: string) {
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^Answer:[ \t]*$/gm, `Answer: ${value}`));
}

/** Confirm the playback and every example, as the person would after reading them. */
async function passIntent(run: PlanRun, dir: string) {
  const r = await run.run();
  assert.equal(r.phase, "intent_answer");
  answer(path.join(dir, "run", "intent", "answers.md"), "ok");
  return run.apply();
}

test("idea to agreed plan: draft, choices, apply, outlines, apply, outlines agree", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const source = await readSource(idea);
  assert.deepEqual(source.buildTypes, ["cli"]);
  const run = PlanRun.start(path.join(dir, "run"), source, { config, clients: clients(calls), today: () => "2026-12-19" });

  let r = await passIntent(run, dir);
  assert.ok(fs.existsSync(path.join(dir, "run", "plan", "EXAMPLES.md")));
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "INTENT.md"), "utf8"), /S1: A command-line tool/);
  assert.equal(r.phase, "answer");
  const answers0 = path.join(dir, "run", "rounds", "00", "answers.md");
  assert.match(fs.readFileSync(answers0, "utf8"), /\[person\] Which TypeScript version\?/);
  await assert.rejects(() => run.apply(), /no answer yet/);

  answer(answers0, "1");
  r = await run.apply();
  assert.equal(r.phase, "answer", "round 1 outline found a guess, so it stops for the person again");
  const dec = fs.readFileSync(path.join(dir, "run", "plan", "DECISIONS.md"), "utf8");
  assert.match(dec, /\*\*DEC-01\*\* Pin typescript 5\.7\.2\. Why: The person picked "5\.7\.2" \(the recommended option\)/);
  assert.match(fs.readFileSync(path.join(dir, "run", "rounds", "01", "answers.md"), "utf8"), /Exit code when the file is missing/);

  answer(path.join(dir, "run", "rounds", "01", "answers.md"), "2");
  r = await run.apply();
  assert.equal(r.phase, "preview_answer", r.message);
  assert.match(fs.readFileSync(path.join(dir, "run", "preview", "answers.md"), "utf8"), /words: 2/);
  answer(path.join(dir, "run", "preview", "answers.md"), "ok");
  r = await run.apply();
  assert.equal(r.phase, "done", r.message);
  assert.ok(fs.existsSync(path.join(dir, "run", "final", "EXAMPLES.md")));
  for (const f of ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md", "CLAUDE.md", "PROGRESS.md", "onplan-record.json"]) assert.ok(fs.existsSync(path.join(dir, "run", "final", f)), f);
  const record = JSON.parse(fs.readFileSync(path.join(dir, "run", "final", "onplan-record.json"), "utf8"));
  assert.match(record.prompts.outline.file, /^outline\.v\d+\.md$/);
  assert.equal(typeof record.catalogVersion, "number");
  const log = fs.readFileSync(path.join(dir, "run", "run-log.md"), "utf8");
  assert.match(log, /\| 2 \| 0 \|/);
  assert.match(log, /Known total: \$/);
  assert.ok(fs.existsSync(path.join(dir, "run", "catalog-additions.json")));
  // The model never decided: every DEC came from an answers file.
  assert.ok(calls.every((c) => !/\[onplan:(sort|draft)\]/.test(c.system) || !/Answer:/.test(c.user)));
});

test("calls are saved and reused, so a continued run repeats nothing", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: clients(calls) });
  await passIntent(run, dir);
  const n = calls.length;
  const again = PlanRun.open(path.join(dir, "run"), { config, clients: clients(calls) });
  const r = await again.run();
  assert.equal(r.phase, "answer");
  assert.equal(calls.length, n);
  assert.ok(fs.readdirSync(path.join(dir, "run", "calls")).some((f) => f.startsWith("r0-draft-a")));
});

test("manual mode writes a prompt file and reads the pasted answer back", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const manual: PlanConfig = { ...config, models: [{ id: "a", api: "manual" }, { id: "b", api: "manual" }] };
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config: manual });
  const r = await run.run();
  assert.equal(r.phase, "intent");
  assert.equal(r.files.length, 1);
  const prompt = fs.readFileSync(r.files[0], "utf8");
  assert.match(prompt, /\[onplan:intent\]/);
  const answerFile = r.files[0].replace(".prompt.md", ".answer.md");
  const calls: CallRequest[] = [];
  fs.writeFileSync(answerFile, `Here you go:\n${brain("a", calls)({ callId: "r0-intent-a", system: "[onplan:intent]", user: prompt })}`);
  const r2 = await PlanRun.open(path.join(dir, "run"), {}).run();
  assert.equal(r2.phase, "intent_answer");
  answer(path.join(dir, "run", "intent", "answers.md"), "ok");
  const r3 = await PlanRun.open(path.join(dir, "run"), {}).apply();
  assert.equal(r3.phase, "draft");
  assert.match(r3.files[0], /r0-draft-a\.prompt\.md$/);
  assert.match(fs.readFileSync(r3.files[0], "utf8"), /EXAMPLES\.md \(confirmed by the person\)/);
});

test("a draft with an empty slot is refused after one retry", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool.");
  const bad = (req: CallRequest) => {
    const ids = [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
    return fence({ spec_md: SPEC, build_steps_md: STEPS.replace(/- \*\*Files:\*\*.*\n/, ""), agents_md: AGENTS, decisions_md: DECISIONS, catalog: ids.map((q) => ({ id: q, status: "answered", answer: "x", where: "idea" })) });
  };
  const calls: CallRequest[] = [];
  const pick = (req: CallRequest) => (/^\[onplan:intent\]/.test(req.system) ? brain("a", calls)(req) : bad(req));
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: { a: fakeClient(config.models[0], pick), b: fakeClient(config.models[1], pick) } });
  await run.run();
  answer(path.join(dir, "run", "intent", "answers.md"), "ok");
  await assert.rejects(() => run.apply(), /still invalid after a retry[\s\S]*Files line/);
});

test("the round limit hands the leftovers to the person, then ends", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const always = (id: string) => (req: CallRequest) => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "outline") return fence(outline(id, [{ what: `Guess ${req.callId}`, assumed: "x" }]));
    return brain(id, calls)(req);
  };
  const cfg = { ...config, maxRounds: 1 };
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config: cfg, clients: { a: fakeClient(cfg.models[0], always("a")), b: fakeClient(cfg.models[1], always("b")) } });
  await passIntent(run, dir);
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  let r = await run.apply();
  assert.equal(r.phase, "answer");
  assert.match(r.message, /last round/);
  answer(path.join(dir, "run", "rounds", "01", "answers.md"), "1");
  r = await run.apply();
  assert.equal(r.phase, "stopped");
  assert.ok(fs.existsSync(path.join(dir, "run", "final", "SPEC.md")));
  assert.match(r.message, /item\(s\) are left for you/);
  const left = fs.readFileSync(path.join(dir, "run", "final", "LEFTOVERS.md"), "utf8");
  assert.match(left, /Reached maxRounds \(1\)/);
  assert.match(left, /\[guess.*\] Guess r1-outline-/);
  assert.equal(run.state.exit?.leftovers.length, 2, "both models' guesses are listed");
  assert.match(fs.readFileSync(path.join(dir, "run", "run-log.md"), "utf8"), /## Exit[\s\S]*Reached maxRounds/);
});

test("the loop stops when an outline round finds no guesses, even with other items left, and lists them", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const missingBrain = (id: string) => (req: CallRequest) => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    const round = Number(/^r(\d+)/.exec(req.callId)?.[1]);
    if (tag === "outline") {
      const o: any = round === 1 && id === "a" ? outline(id, [{ what: "Exit code when the file is missing", assumed: "1" }]) : outline(id);
      o.examples = [1, 2, 3].map((n) => ({ id: `E${n}`, satisfied: true, output: `words: ${n}` }));
      if (round === 2) o.missing = [{ where: "SPEC.md: Edge cases", question: "What happens on a binary file?" }];
      return fence(o);
    }
    return brain(id, calls)(req);
  };
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: { a: fakeClient(config.models[0], missingBrain("a")), b: fakeClient(config.models[1], missingBrain("b")) }, today: () => "2026-12-19" });
  await passIntent(run, dir);
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  let r = await run.apply();
  assert.equal(r.phase, "answer");
  answer(path.join(dir, "run", "rounds", "01", "answers.md"), "1");
  r = await run.apply();
  assert.equal(r.phase, "preview_answer", r.message);
  answer(path.join(dir, "run", "preview", "answers.md"), "ok");
  r = await run.apply();
  assert.equal(r.phase, "done", r.message);
  assert.match(r.message, /no guesses a user or a test would notice/);
  assert.match(r.message, /1 item\(s\) are left for you/);
  assert.ok(r.files.some((f) => f.endsWith("LEFTOVERS.md")));
  const left = fs.readFileSync(path.join(dir, "run", "final", "LEFTOVERS.md"), "utf8");
  assert.match(left, /Stopped: The outline round found no guesses a user or a test would notice\./);
  assert.match(left, /- \[missing\] SPEC\.md: Edge cases: What happens on a binary file\?/);
  assert.equal(run.state.exit?.leftovers.length, 1);
  assert.match(fs.readFileSync(path.join(dir, "run", "run-log.md"), "utf8"), /## Exit[\s\S]*What happens on a binary file\?/);
});

test("the budget stops the run before the next API call", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const cfg: PlanConfig = { ...config, budgetUsd: 0, models: [{ id: "a", api: "anthropic", pricePerMTok: { input: 1000, output: 1000 } }, { id: "b", api: "fake" }] };
  const a = fakeClient(cfg.models[0], brain("a", calls));
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config: cfg, clients: { a, b: fakeClient(cfg.models[1], brain("b", calls)) } });
  const r = await run.run();
  assert.match(r.message, /reaches budgetUsd/);
  assert.equal(calls.length, 0);
});

test("revise applies section patches instead of whole files, and retries a patch that doesn't fit", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  let reviseCalls = 0;
  const patchBrain = (id: string) => (req: CallRequest) => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "revise") {
      calls.push(req);
      reviseCalls++;
      if (reviseCalls === 1) {
        return fence({ patches: [{ file: "SPEC.md", find: "text that is not in the spec", replace: "x" }], changes: [] });
      }
      return fence({
        patches: [
          { file: "SPEC.md", section: "Exact strings", replace: '- Output: "words: N" followed by a newline.\n- Pinned: "typescript 5.7.2" (DEC-01).' },
          { file: "BUILD_STEPS.md", find: "- **Decisions:** none", replace: "- **Decisions:** DEC-01" },
        ],
        changes: [{ where: "SPEC.md: Exact strings", decision: "DEC-01", what: "Pinned the version." }],
      });
    }
    return brain(id, calls)(req);
  };
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: { a: fakeClient(config.models[0], patchBrain("a")), b: fakeClient(config.models[1], patchBrain("b")) }, today: () => "2026-12-19" });
  await passIntent(run, dir);
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  const r = await run.apply();
  assert.equal(r.phase, "answer", r.message);
  assert.equal(reviseCalls, 2, "the bad patch was retried once");
  assert.ok(calls.some((c) => /Your previous answer had these problems/.test(c.user) && /does not occur in SPEC\.md/.test(c.user)));
  const spec = fs.readFileSync(path.join(dir, "run", "plan", "SPEC.md"), "utf8");
  assert.match(spec, /Pinned: "typescript 5\.7\.2" \(DEC-01\)/);
  assert.match(spec, /## Data shapes/, "other sections are untouched");
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "BUILD_STEPS.md"), "utf8"), /- \*\*Decisions:\*\* DEC-01/);
  const rec = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "revise-patches.json"), "utf8"));
  assert.equal(rec.kind, "patches");
  assert.equal(rec.applied, 2);
  assert.equal(rec.patches.length, 2);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "revise-changes.json"), "utf8")).length, 1);
});

test("a manual preview answer resumes at the preview without re-running the outline round", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  let previewReady = false;
  const flaky = (id: string) => (req: CallRequest) => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "preview" && !previewReady) throw new NeedsManualAnswer(path.join(dir, "p.prompt.md"), path.join(dir, "p.answer.md"));
    return brain(id, calls)(req);
  };
  const mkClients = () => ({ a: fakeClient(config.models[0], flaky("a")), b: fakeClient(config.models[1], flaky("b")) });
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: mkClients(), today: () => "2026-12-19" });
  await passIntent(run, dir);
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  let r = await run.apply();
  assert.equal(r.phase, "answer");
  answer(path.join(dir, "run", "rounds", "01", "answers.md"), "1");
  r = await run.apply();
  assert.equal(r.phase, "preview", "stops for the manual preview answer");
  assert.match(r.files[0], /p\.prompt\.md$/);
  const roundsBefore = run.state.rounds.length;
  previewReady = true;
  const again = PlanRun.open(path.join(dir, "run"), { config, clients: mkClients() });
  r = await again.run();
  assert.equal(r.phase, "preview_answer", r.message);
  assert.equal(again.state.rounds.length, roundsBefore, "the outline round was not repeated");
  answer(path.join(dir, "run", "preview", "answers.md"), "ok");
  r = await again.apply();
  assert.equal(r.phase, "done", r.message);
});

test("a manual generalize answer resumes the finalize step instead of being skipped", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  let genReady = false;
  const flaky = (id: string) => (req: CallRequest) => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "generalize" && !genReady) throw new NeedsManualAnswer(path.join(dir, "g.prompt.md"), path.join(dir, "g.answer.md"));
    return brain(id, calls)(req);
  };
  const mkClients = () => ({ a: fakeClient(config.models[0], flaky("a")), b: fakeClient(config.models[1], flaky("b")) });
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: mkClients(), today: () => "2026-12-19" });
  await passIntent(run, dir);
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  let r = await run.apply();
  assert.equal(r.phase, "answer");
  answer(path.join(dir, "run", "rounds", "01", "answers.md"), "1");
  r = await run.apply();
  assert.equal(r.phase, "preview_answer");
  answer(path.join(dir, "run", "preview", "answers.md"), "ok");
  r = await run.apply();
  assert.equal(r.phase, "finalize", "stops for the manual generalize answer");
  assert.equal(run.state.phase, "finalize");
  assert.ok(!fs.existsSync(path.join(dir, "run", "catalog-additions.json")));
  genReady = true;
  const again = PlanRun.open(path.join(dir, "run"), { config, clients: mkClients() });
  r = await again.run();
  assert.equal(r.phase, "done", r.message);
  assert.ok(fs.existsSync(path.join(dir, "run", "catalog-additions.json")), "generalize ran after the manual answer");
  assert.match(r.message, /catalog-additions\.json/);
});

test("a pasted revise answer finishes the apply on the next run without writing decisions twice", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const cfg: PlanConfig = { ...config, reviser: "m", models: [...config.models, { id: "m", api: "manual" }] };
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config: cfg, clients: { ...clients(calls), m: (await import("../src/models.js")).manualClient(cfg.models[2], path.join(dir, "run", "manual")) } });
  await passIntent(run, dir);
  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  const r = await run.apply();
  assert.match(r.files[0], /r0-revise-m\.prompt\.md$/);
  fs.writeFileSync(r.files[0].replace(".prompt.md", ".answer.md"), brain("m", calls)({ callId: "r0-revise-m", system: "[onplan:revise]", user: "" }));
  const again = PlanRun.open(path.join(dir, "run"), { config: cfg, clients: clients(calls) });
  (again as any).clients.m = (await import("../src/models.js")).manualClient(cfg.models[2], path.join(dir, "run", "manual"));
  const r2 = await again.run();
  assert.equal(r2.phase, "answer");
  const dec = fs.readFileSync(path.join(dir, "run", "plan", "DECISIONS.md"), "utf8");
  assert.equal(dec.match(/\*\*DEC-01\*\*/g)?.length, 1);
  assert.equal(again.state.round, 1);
});

/** A small repo on disk: a word counter with one test. */
function repoDir(dir: string): string {
  const repo = path.join(dir, "repo");
  const files: Record<string, string> = {
    "README.md": "# wc\n\nCounts words.\n\n```\nnpm ci\nnpm test\n```\n",
    "package.json": JSON.stringify({ name: "wc", bin: { wc: "src/cli.js" }, scripts: { test: "node --test" } }),
    "src/cli.js": "console.log('words');\n",
    "src/count.js": "export const count = (t) => t.split(/\\s+/).filter(Boolean).length;\n",
    "test/count.test.js": "import { test } from 'node:test';\n",
  };
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), text);
  }
  return repo;
}

const repoMapAnswer = (evidence = "src/count.js") => ({
  summary: "A command-line word counter.",
  stack: [{ name: "Node", evidence: "package.json" }],
  commands: { install: { command: "npm ci", evidence: "package.json" }, run: null, build: null, test: { command: "npm test", evidence: "package.json" }, lint: null, typecheck: null },
  areas: [{ name: "Counter", paths: ["src"], what: "The counter and the CLI" }],
  features: [{ id: "F1", text: "Counts the words in text", evidence: [evidence], tests: ["test/count.test.js"], status: "works" }],
  conventions: [],
  gaps: [],
  unknowns: [],
});

test("a repo source is surveyed first: REPO_MAP.md is checked, rendered, then intent runs", async () => {
  const dir = tmp();
  const source = await readSource(repoDir(dir));
  assert.equal(source.kind, "repo");
  const calls: CallRequest[] = [];
  let surveys = 0;
  const repoBrain = (id: string) => (req: CallRequest) => {
    if (/^\[onplan:survey\]/.test(req.system)) {
      calls.push(req);
      surveys += 1;
      // The first answer cites a file that doesn't exist; the retry fixes it.
      return fence(repoMapAnswer(surveys === 1 ? "src/words.js" : "src/count.js"));
    }
    return brain(id, calls)(req);
  };
  const run = PlanRun.start(path.join(dir, "run"), source, { config, clients: { a: fakeClient(config.models[0], repoBrain("a")), b: fakeClient(config.models[1], repoBrain("b")) } });
  assert.equal(run.state.phase, "survey");
  const r = await run.run();
  assert.equal(r.phase, "intent_answer", r.message);
  assert.equal(surveys, 2);
  assert.match(calls[1].user, /"src\/words\.js" is not in the repo/);
  const first = calls[0].user;
  assert.match(first, /===== REPO FILE: README\.md =====/);
  assert.match(first, /===== REPO FILE: src\/cli\.js =====/, "the bin entry is read");
  assert.match(first, /## Test files \(names only\)\ntest\/count\.test\.js/);
  assert.doesNotMatch(first, /===== REPO FILE: test\/count\.test\.js/);
  const md = fs.readFileSync(path.join(dir, "run", "plan", "REPO_MAP.md"), "utf8");
  assert.match(md, /\*\*F1\*\* \[works\] Counts the words in text/);
  assert.doesNotMatch(md, /Not checked against GitHub/);
  assert.deepEqual(run.state.survey, { verified: true, features: 1 });
  const picked = JSON.parse(fs.readFileSync(path.join(dir, "run", "input", "survey-files.json"), "utf8"));
  assert.ok(picked.files.includes("package.json"));
  assert.ok(calls.some((c) => /^\[onplan:intent\]/.test(c.system)), "intent runs after the survey");
});

/** A model for a repo plan: the survey's map, and the repo versions of the draft and revise answers. */
function repoPlanBrain(id: string, calls: CallRequest[]) {
  const base = brain(id, calls);
  return (req: CallRequest): string => {
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "survey") {
      calls.push(req);
      return fence(repoMapAnswer());
    }
    if (tag === "draft") {
      calls.push(req);
      const ids = [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
      return fence({ spec_md: REPO_SPEC, build_steps_md: REPO_STEPS, agents_md: AGENTS, decisions_md: DECISIONS, catalog: ids.map((q) => (q === "versions" ? { id: q, status: "open", where: "the repo pins no versions" } : q === "test_command" ? { id: q, status: "answered_by_repo", answer: "npm test", where: "REPO_MAP.md: package.json" } : { id: q, status: "answered", answer: "x", where: "repo" })) });
    }
    if (tag === "revise") {
      calls.push(req);
      return fence({ spec_md: REPO_SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: REPO_STEPS.replace("- **Covers:** R1\n- **Decisions:** none", "- **Covers:** R1\n- **Decisions:** DEC-01"), agents_md: AGENTS, changes: [] });
    }
    return base(req);
  };
}

test("a repo plan plays back what's there now, takes corrections, and plans only new work after a baseline step", async () => {
  const dir = tmp();
  const source = { ...(await readSource(repoDir(dir))), want: "Count lines too." };
  const calls: CallRequest[] = [];
  const cl = { a: fakeClient(config.models[0], repoPlanBrain("a", calls)), b: fakeClient(config.models[1], repoPlanBrain("b", calls)) };
  const run = PlanRun.start(path.join(dir, "run"), source, { config, clients: cl, today: () => "2026-12-31" });
  let r = await run.run();
  assert.equal(r.phase, "intent_answer", r.message);
  const intentCall = calls.find((c) => /^\[onplan:intent\]/.test(c.system))!;
  assert.match(intentCall.user, /## REPO_MAP\.md/);
  assert.match(intentCall.user, /in their words\n\nCount lines too\./);
  assert.doesNotMatch(intentCall.user, /REPO SNAPSHOT|## The idea, sentence by sentence/, "the raw snapshot is replaced by the repo map");
  const answersFile = path.join(dir, "run", "intent", "answers.md");
  const answers = fs.readFileSync(answersFile, "utf8");
  assert.match(answers, /## F1 What's there now: Counts the words in text/);
  assert.match(answers, /\*\*What you want next:\*\*\n- Count lines too\./);
  assert.doesNotMatch(answers, /## N1/, "the person said what they want, so nothing more is asked");
  // The person says F1 isn't right; everything else is ok.
  fs.writeFileSync(answersFile, answers.replace(/(## F1[\s\S]*?)^Answer:[ \t]*$/m, "$1Answer: it miscounts tabs").replace(/^Answer:[ \t]*$/gm, "Answer: ok"));
  r = await run.apply();
  assert.equal(r.phase, "answer", r.message);
  const intent = fs.readFileSync(path.join(dir, "run", "plan", "INTENT.md"), "utf8");
  assert.match(intent, /## What's there now[\s\S]*- F1: Counts the words in text \(the person says this is not right: it miscounts tabs\)/);
  assert.match(intent, /## What you want next\n\n- Count lines too\./);
  const map = JSON.parse(fs.readFileSync(path.join(dir, "run", "plan", "REPO_MAP.json"), "utf8"));
  assert.equal(map.features[0].status, "unknown", "a line the person says is wrong is no longer known to work");
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "REPO_MAP.md"), "utf8"), /\*\*F1\*\* \[unknown\] .*The person says this is not right: it miscounts tabs\./);
  const draftCall = calls.find((c) => /^\[onplan:draft\]/.test(c.system))!;
  assert.match(draftCall.system, /REPO_MAP\.md/, "the draft prompt has the repo rules");
  assert.match(draftCall.user, /## REPO_MAP\.md[\s\S]*## This plan is for an existing repo/);
  assert.match(draftCall.user, /"Baseline: the existing tests pass"\. Its Files line is `PROGRESS\.md` only, and its Check is `npm test`/);
  const draftCatalog = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "draft-catalog.json"), "utf8"));
  const byRepo = draftCatalog.find((c: any) => c.status === "answered_by_repo");
  assert.equal(byRepo?.where, "REPO_MAP.md: package.json");
  const items = JSON.parse(fs.readFileSync(path.join(dir, "run", "rounds", "00", "items.json"), "utf8"));
  assert.ok(!items.some((i: any) => i.text.startsWith(byRepo.question ?? byRepo.id) || /Baseline|What exists|already has it/.test(i.text)), "an answer from the repo asks nothing, and the plan passes the repo rules: " + items.map((i: any) => i.text).join(" | "));

  answer(path.join(dir, "run", "rounds", "00", "answers.md"), "1");
  r = await run.apply();
  assert.equal(r.phase, "answer", r.message);
  const outlineCall = calls.find((c) => /^\[onplan:outline\]/.test(c.system))!;
  assert.match(outlineCall.system, /REPO_MAP\.md marks works/);
  assert.match(outlineCall.user, /===== FILE: REPO_MAP\.md =====/, "every reader sees the repo map");
  answer(path.join(dir, "run", "rounds", "01", "answers.md"), "2");
  r = await run.apply();
  assert.equal(r.phase, "preview_answer", r.message);
  answer(path.join(dir, "run", "preview", "answers.md"), "ok");
  r = await run.apply();
  assert.equal(r.phase, "done", r.message);
  assert.match(fs.readFileSync(path.join(dir, "run", "final", "REPO_MAP.md"), "utf8"), /# Repo map/);
  const progress = fs.readFileSync(path.join(dir, "run", "final", "PROGRESS.md"), "utf8");
  assert.match(progress, /\| 1 \| Baseline: the existing tests pass \| not started \|/);
  assert.match(progress, /## Already built\n\nRead from the repo before planning \(REPO_MAP\.md\)\.\n\n- F1: Counts the words in text \(unknown\)/);
});

test("a repo plan with an empty idea box asks what should change first, and won't go on without an answer", async () => {
  const dir = tmp();
  const calls: CallRequest[] = [];
  const cl = { a: fakeClient(config.models[0], repoPlanBrain("a", calls)), b: fakeClient(config.models[1], repoPlanBrain("b", calls)) };
  const run = PlanRun.start(path.join(dir, "run"), await readSource(repoDir(dir)), { config, clients: cl });
  const r = await run.run();
  assert.equal(r.phase, "intent_answer", r.message);
  assert.match(calls.find((c) => /^\[onplan:intent\]/.test(c.system))!.user, /They left this empty/);
  const file = path.join(dir, "run", "intent", "answers.md");
  const text = fs.readFileSync(file, "utf8");
  assert.match(text, /## N1 What should change first\?/);
  assert.match(text, /- Not said yet; answer N1 below\./);
  fs.writeFileSync(file, text.replace(/(## N1[\s\S]*?)^Answer:[ \t]*$/m, "$1Answer:").replace(/^Answer:[ \t]*$/gm, (m, off) => (text.indexOf("## N1") < off && off < text.indexOf("## F1") ? m : "Answer: ok")));
  await assert.rejects(() => run.apply(), /What should change first\? has no answer yet/);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/(## N1[\s\S]*?)^Answer:[ \t]*$/m, "$1Answer: Show line counts"));
  assert.equal((await run.apply()).phase, "answer");
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "INTENT.md"), "utf8"), /## What you want next\n\n- What should change first\? Show line counts/);
});

test("with no file list, the survey uses the tree the agent sends and marks the map unverified", async () => {
  const dir = tmp();
  const repo = repoDir(dir);
  const source = { ...(await readSource(repo)), tree: [] as string[] };
  const tree = ["README.md", "package.json", "src/cli.js", "src/count.js", "test/count.test.js"];
  const b = (id: string) => (req: CallRequest) => (/^\[onplan:survey\]/.test(req.system) ? fence({ ...repoMapAnswer(), tree }) : brain(id, [])(req));
  const run = PlanRun.start(path.join(dir, "run"), source, { config, clients: { a: fakeClient(config.models[0], b("a")), b: fakeClient(config.models[1], b("b")) } });
  const r = await run.run();
  assert.equal(r.phase, "intent_answer", r.message);
  assert.deepEqual(run.state.survey, { verified: false, features: 1 });
  assert.deepEqual(run.state.source.tree, tree);
  assert.match(fs.readFileSync(path.join(dir, "run", "plan", "REPO_MAP.md"), "utf8"), /Not checked against GitHub/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, "run", "plan", "REPO_MAP.json"), "utf8"), /"tree"/);
});

test("an idea skips the survey, and an older repo run with no survey phase resumes at intent", async () => {
  const dir = tmp();
  const idea = path.join(dir, "demo.md");
  fs.writeFileSync(idea, "A command-line tool that counts words in a file.");
  const calls: CallRequest[] = [];
  const run = PlanRun.start(path.join(dir, "run"), await readSource(idea), { config, clients: clients(calls) });
  assert.equal(run.state.phase, "intent");
  await run.run();
  assert.ok(!calls.some((c) => /^\[onplan:survey\]/.test(c.system)));

  const old = path.join(dir, "old");
  const repoRun = PlanRun.start(old, await readSource(repoDir(dir)), { config, clients: clients([]) });
  repoRun.state.phase = "intent";
  repoRun.save();
  const calls2: CallRequest[] = [];
  const again = PlanRun.open(old, { config, clients: clients(calls2) });
  const r = await again.run();
  assert.equal(r.phase, "intent_answer");
  assert.ok(!calls2.some((c) => /^\[onplan:survey\]/.test(c.system)));
  assert.ok(!fs.existsSync(path.join(old, "plan", "REPO_MAP.md")));
});
