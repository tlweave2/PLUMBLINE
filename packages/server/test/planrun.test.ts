import test, { after } from "node:test";
import assert from "node:assert/strict";
import {
  openPglite,
  migrate,
  Hub,
  DbStore,
  createDbStore,
  activeRun,
  runPlanStartJob,
  runPlanApplyJob,
  buildPlanAnswers,
  lockPlanRun,
  buildPlanConfig,
  planModelInfo,
  markPlanLockMerged,
  planLockState,
  loadPlanSession,
  isOldWorkflowSession,
  listCatalogAdditions,
  saveRunMeta,
  planNow,
  enqueueJob,
  nameFromIdea,
  readRequirements,
  activeRunView,
  runSpend,
  type GithubApi,
  type PlanRunJobDeps,
} from "../src/index.js";
import { ModelCallError, fakeClient, loadPrompt, loadCatalog, loadTemplateFile, type CallRequest, type ModelClient, type PlanConfig } from "@onplan/planner";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const SPEC = `# demo spec

## Purpose
A command-line tool that counts words in a file.

## Requirements
- **R1** Prints the word count of a file — check: \`test/count.test.ts\`. (S1, E1)

## Interfaces
- \`countWords(text: string): number\` in \`src/count.ts\`.

## Exact strings
- Output: "words: N" followed by a newline.

## Data shapes
- \`Count\`: \`{ words: number }\`

## Edge cases and failure modes
- An empty file prints "words: 0".
`;
const STEPS = `# Build steps

## Step 1: Count words
- **Goal:** \`countWords\` exists and the CLI prints the count.
- **Covers:** R1
- **Decisions:** none
- **Files:** \`package.json\`, \`package-lock.json\`, \`.gitignore\`, \`tsconfig.json\`, \`src/count.ts\`, \`test/count.test.ts\`
- **Interfaces:** \`countWords(text: string): number\` in \`src/count.ts\`
- **Do:** write \`src/count.ts\` and its test.
- **Check:** \`npm test\` passes
- **Tests:** \`test/count.test.ts\` (E1, E2, E3)
- **Safe to repeat:** yes
- **Needs a person:** none
`;
const AGENTS = `# demo\n\n## Commands\n- Test: \`npm test\`\n`;
const DECISIONS = `# demo build decisions\n\n## Open questions (answer before the run)\n\nNone.\n`;
const fence = (x: unknown) => "```json\n" + JSON.stringify(x, null, 2) + "\n```";

const config: PlanConfig = {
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
  budgetUsd: 20,
};

function brain(id: string, calls: CallRequest[]) {
  return (req: CallRequest): string => {
    calls.push(req);
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    const round = Number(/^r(\d+)/.exec(req.callId)?.[1]);
    if (tag === "intent") {
      const flow = "Count the words in a file";
      return fence({ playback: { for_whom: "Writers", problem: "Knowing a file's length", flows: [flow], out_of_scope: ["Counting lines"], assumptions: ["Words are split on whitespace", "Output goes to stdout", "Files are UTF-8"] }, examples: [1, 2, 3].map((n) => ({ id: `E${n}`, flow, kind: n === 3 ? "error" : "normal", given: `file ${n}`, then: `words: ${n}` })) });
    }
    if (tag === "preview") return fence({ previews: [1, 2, 3].map((n) => ({ example: `E${n}`, output: `words: ${n}` })) });
    if (tag === "draft" || tag === "import") {
      const ids = [...req.user.matchAll(/^- ([a-z_.0-9]+): /gm)].map((m) => m[1]);
      return fence({ spec_md: SPEC, build_steps_md: STEPS, agents_md: AGENTS, decisions_md: DECISIONS, catalog: ids.map((q) => (q === "versions" ? { id: q, status: "open", where: "the idea names no versions" } : { id: q, status: "answered", answer: "x", where: "idea" })) });
    }
    if (tag === "sort") {
      const items = [...req.user.matchAll(/^- (I\d+) \[/gm)].map((m) => m[1]);
      return fence({ choices: [{ item_ids: items, question: "Which TypeScript version?", steps: [1], kind: "person", options: [{ label: "5.7.2", decision: "Pin typescript 5.7.2.", changes: "Newest." }, { label: "5.6.3", decision: "Pin typescript 5.6.3.", changes: "Older." }], recommended: 0, reason: "Newest stable." }] });
    }
    if (tag === "revise") return fence({ spec_md: SPEC.replace("## Interfaces", "Pinned: typescript 5.7.2 (DEC-01).\n\n## Interfaces"), build_steps_md: STEPS.replace("**Decisions:** none", "**Decisions:** DEC-01"), agents_md: AGENTS, changes: [] });
    if (tag === "outline") {
      const guesses = round === 1 && id === "a" ? [{ what: "Exit code when the file is missing", assumed: "1" }] : [];
      return fence({ model: id, could_build: true, steps: [{ step: 1, files: ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/count.ts", "test/count.test.ts"], libraries: [{ name: "typescript", version: "5.7.2" }], data: [], routes_or_commands: ["demo FILE"], interfaces: [{ name: "countWords", signature: "countWords(text: string): number" }], tests: [{ file: "test/count.test.ts", asserts: "counts" }], guesses }], missing: [], examples: [1, 2, 3].map((n) => ({ id: `E${n}`, satisfied: true, output: `words: ${n}` })) });
    }
    if (tag === "generalize") return fence({ additions: [{ type: "cli", id: "cli_missing_input_code", question: "Which exit code does a missing input file give?", why: "Asked in an outline round." }] });
    throw new Error(`unexpected prompt ${tag}`);
  };
}

function clients(calls: CallRequest[], cfg = config): Record<string, ModelClient> {
  return { a: fakeClient(cfg.models[0], brain("a", calls)), b: fakeClient(cfg.models[1], brain("b", calls)) };
}

async function hub(): Promise<Hub> {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  return new Hub(db);
}

test("DbStore round-trips files and a new run archives the old one", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Store", "acme/store");
  const store = await createDbStore(h.db, team.id);
  store.write("state.json", "{\"phase\":\"intent\"}");
  store.write("rounds/00/items.json", "[]");
  await store.flush();
  const again = await DbStore.open(h.db, team.id, store.runId);
  assert.equal(again.read("state.json"), "{\"phase\":\"intent\"}");
  assert.equal(again.exists("rounds/00/items.json"), true);
  assert.equal(again.exists("nope.json"), false);
  assert.deepEqual(again.list("rounds/"), ["rounds/00/items.json"]);
  again.write("state.json", "{\"phase\":\"answer\"}");
  await again.flush();
  const reopened = await DbStore.open(h.db, team.id, store.runId);
  assert.equal(reopened.read("state.json"), "{\"phase\":\"answer\"}");
  const second = await createDbStore(h.db, team.id);
  assert.notEqual(second.runId, store.runId);
  assert.equal((await activeRun(h.db, team.id))?.id, second.runId);
  const old = (await h.db.query(`select status from plan_runs where id = $1`, [store.runId]))[0];
  assert.equal(old.status, "archived");
});

test("one full website run through intent, draft, sort, answer, two outline rounds, preview and lock", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Web run", "acme/demo");
  const calls: CallRequest[] = [];
  const opts = { config, clients: clients(calls), today: () => "2026-12-19", env: {} };

  let r = await runPlanStartJob(h, team.id, { start: true, idea: "A command-line tool that counts words in a file." }, opts);
  assert.equal(r.phase, "intent_answer", r.message);
  assert.equal((await activeRun(h.db, team.id))?.phase, "intent_answer");
  const store0 = await DbStore.open(h.db, team.id, (await activeRun(h.db, team.id))!.id);
  assert.match(store0.read("intent/answers.md"), /## E1/);
  const missing = await buildPlanAnswers(h, team.id, "intent_answer", { P1: "ok", E1: "ok" });
  assert.ok(missing.errors.some((e) => /E2: no answer yet/.test(e)), missing.errors.join(";"));

  r = await runPlanApplyJob(h, team.id, { phase: "intent_answer", values: { P1: "ok", E1: "ok", E2: "ok", E3: "ok" } }, opts);
  assert.equal(r.phase, "answer", r.message);
  const choices0 = await buildPlanAnswers(h, team.id, "answer", { C1: "" });
  assert.ok(choices0.errors.some((e) => /C1: no answer yet/.test(e)), "a person choice left blank is a parser error");

  r = await runPlanApplyJob(h, team.id, { phase: "answer", values: { C1: "1" } }, opts);
  assert.equal(r.phase, "answer", "round 1 outline found a guess");
  const store1 = await DbStore.open(h.db, team.id, (await activeRun(h.db, team.id))!.id);
  assert.match(store1.read("rounds/01/answers.md"), /Exit code when the file is missing/);
  assert.match(store1.read("plan/DECISIONS.md"), /\*\*DEC-01\*\* Pin typescript 5\.7\.2/);

  r = await runPlanApplyJob(h, team.id, { phase: "answer", values: { C1: "1" } }, opts);
  assert.equal(r.phase, "preview_answer", r.message);
  const previewText = await buildPlanAnswers(h, team.id, "preview_answer", { E1: "ok", E2: "ok", E3: "ok" });
  assert.deepEqual(previewText.errors, []);
  assert.match(previewText.text, /words: 2/);

  r = await runPlanApplyJob(h, team.id, { phase: "preview_answer", values: { E1: "ok", E2: "ok", E3: "ok" } }, opts);
  assert.equal(r.phase, "done", r.message);
  const store2 = await DbStore.open(h.db, team.id, (await activeRun(h.db, team.id))!.id);
  for (const f of ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md", "INTENT.md", "EXAMPLES.md", "PREVIEW.md", "CLAUDE.md", "PROGRESS.md", "onplan-record.json"]) {
    assert.equal(store2.exists(`final/${f}`), true, `final/${f}`);
  }
  assert.equal(store2.exists("catalog-additions.json"), true);
  const additions = await listCatalogAdditions(h);
  assert.ok(additions.some((a) => a.teamId === team.id && a.additions[0]?.id === "cli_missing_input_code"));

  const writes: { title: string; files: Record<string, string | null> }[] = [];
  const gh = {
    async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>, title: string) {
      writes.push({ title, files });
      return "https://github.com/acme/demo/pull/1";
    },
  } as unknown as GithubApi;
  const locked = await lockPlanRun(h, team.id, gh);
  assert.match(locked.message, /stays unlocked until the pull request is merged/);
  assert.equal(writes[0].title, "Plan: lock");
  for (const f of ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md", "INTENT.md", "EXAMPLES.md", "PREVIEW.md", "CLAUDE.md", "PROGRESS.md", "onplan-record.json", ".github/workflows/onplan.yml"]) {
    assert.ok(writes[0].files[f], `lock PR has ${f}`);
  }
  assert.equal(await markPlanLockMerged(h, team.id, "https://github.com/acme/demo/pull/1"), true);
  assert.equal((await loadPlanSession(h, team.id))?.state, "locked");
  const mine = (await activeRun(h.db, team.id))!;
  assert.equal((await planLockState(h, team.id, mine)).state, "locked");
  assert.equal((await planLockState(h, team.id, { ...mine, id: "run_next" })).state, "none", "a run started in the same second as the lock still has to be saved");
});

test("models come from the website env and only one outliner runs when the second model is not set", () => {
  const env = { ANTHROPIC_API_KEY: "k", ONPLAN_PLAN_MODEL: "claude-sonnet-5-6", ONPLAN_MODEL: "claude-haiku-5-5", ONPLAN_PLAN_MAX_ROUNDS: "3", ONPLAN_PLAN_RUN_BUDGET_USD: "12" };
  const cfg = buildPlanConfig(env);
  assert.deepEqual(cfg.outliners, ["claude-outline"]);
  assert.equal(cfg.whenKeyMissing, "error");
  assert.equal(cfg.maxRounds, 3);
  assert.equal(cfg.budgetUsd, 12);
  assert.equal(cfg.models.some((m) => m.keyEnv), false, "website config never uses keyEnv");
  const info = planModelInfo(env);
  assert.equal(info.note, "Only one outline model is set, so the cross-company check is off.");
  const two = buildPlanConfig({ ...env, ONPLAN_SECOND_MODEL: "deepseek-chat", ONPLAN_SECOND_BASE_URL: "https://api.deepseek.com/anthropic", ONPLAN_SECOND_API_KEY: "d" });
  assert.deepEqual(two.outliners, ["claude-outline", "second"]);
  assert.equal(planModelInfo({ ...env, ONPLAN_SECOND_MODEL: "deepseek-chat", ONPLAN_SECOND_BASE_URL: "https://api.deepseek.com/anthropic", ONPLAN_SECOND_API_KEY: "d" }).note, undefined);
});

test("BudgetReached stops a job and its message is saved", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Budget", "acme/budget");
  const calls: CallRequest[] = [];
  const cfg: PlanConfig = { ...config, budgetUsd: 0, models: [{ id: "a", api: "anthropic", pricePerMTok: { input: 1000, output: 1000 } }, { id: "b", api: "fake" }] };
  const r = await runPlanStartJob(h, team.id, { start: true, idea: "A command-line tool that counts words in a file." }, { config: cfg, clients: clients(calls, cfg), env: {} });
  assert.match(r.message, /reaches budgetUsd/);
  assert.equal(calls.length, 0);
  assert.equal((await activeRun(h.db, team.id))?.phase, "intent");
});

test("a restarted job reuses saved calls instead of calling a model twice", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Restart", "acme/restart");
  const calls: CallRequest[] = [];
  const opts = { config, clients: clients(calls), today: () => "2026-12-19", env: {} };
  await runPlanStartJob(h, team.id, { start: true, idea: "A command-line tool that counts words in a file." }, opts);
  await runPlanApplyJob(h, team.id, { phase: "intent_answer", values: { P1: "ok", E1: "ok", E2: "ok", E3: "ok" } }, opts);
  const row = (await activeRun(h.db, team.id))!;
  const store = await DbStore.open(h.db, team.id, row.id);
  const state = JSON.parse(store.read("state.json"));
  state.phase = "draft";
  store.write("state.json", JSON.stringify(state, null, 2) + "\n");
  await store.flush();
  const before = calls.length;
  const r = await runPlanStartJob(h, team.id, {}, { config, clients: clients(calls), today: () => "2026-12-19", env: {} });
  assert.equal(r.phase, "answer");
  assert.equal(calls.length, before, "draft and sort were read from the saved call files");
});

test("old workflow sessions are recognised and keep their docs", async () => {
  assert.equal(isOldWorkflowSession(false, { state: "drafted", docs: { "SPEC.md": "# old" } }), true);
  assert.equal(isOldWorkflowSession(true, { state: "locked", docs: {} }), false);
  assert.equal(isOldWorkflowSession(false, undefined), false);
});

test("the built packages load the planner prompts, templates and catalog from disk", () => {
  assert.match(loadPrompt("intent").text, /\[onplan:intent\]/);
  assert.ok(loadCatalog().catalog.common.length > 0);
  assert.ok(loadTemplateFile("SPEC.md.tmpl").includes("## Purpose"));
});

test("a job that ends while the page loads never makes a finished plan look stopped partway", async () => {
  const h = await hub();
  // The job ends after the page's 1st, 2nd... read, so every gap between two reads is tried.
  for (let gap = 1; gap <= 8; gap++) {
    const { team } = await h.createTeam(`Race ${gap}`);
    const store = await createDbStore(h.db, team.id);
    const save = async (phase: string) => { store.write("state.json", JSON.stringify({ phase, round: 1, usage: {} })); await store.flush(); await saveRunMeta(h.db, team.id, store.runId, { phase, round: 1, spentUsd: 0 }); };
    await save("finalize");
    const job = await enqueueJob(h, team.id, "plan-apply", {});
    await h.db.query(`update jobs set status = 'running' where id = $1`, [job.id]);
    let reads = 0;
    const query: typeof h.db.query = async (sql, params) => {
      const rows = await h.db.query(sql, params);
      if (++reads === gap) { await save("done"); await h.db.query(`update jobs set status = 'done' where id = $1`, [job.id]); }
      return rows as any;
    };
    const now = await planNow(new Hub({ query, close: async () => {} }), team.id);
    assert.ok(now.job?.status === "running" || now.view?.state.phase === "done", `ended after read ${gap}: job ${now.job?.status}, plan at ${now.view?.state.phase}`);
  }
});

test("the requirements catalog reaches the drafter, names the project, and a missing catalog falls back to the file", async () => {
  const h = await hub();
  const idea = "A command-line tool that counts words in a file.";
  const slots = [
    { id: "product.name", node_type_id: "product", name: "Product name", question: "What is the product called?", applies_when: "always", catalog_version: "9.9", recommended: [{ draft: "a short name", reason: "Easy to change." }] },
    { id: "product.setup", node_type_id: "product", name: "Setup", question: "How is it installed?", applies_when: "always", catalog_version: "9.9", recommended: [{ when: "product.platforms has 'web'", value: "nothing", reason: "" }, { when: "product.platforms has 'cli'", value: "npm", reason: "It is a command." }, { value: "download", reason: "" }] },
  ];
  const fakeDb = { query: async (sql: string) => (/to_regclass/.test(sql) ? [{ slot: "onplan_catalog.slot" }] : slots) as any[] };
  const start = async (name: string, requirements?: PlanRunJobDeps["requirements"]) => {
    const { team } = await h.createTeam(name);
    const calls: CallRequest[] = [];
    const base = clients(calls);
    const named: Record<string, ModelClient> = { ...base, a: { ...base.a, call: async (req) => { const r = await base.a.call(req); return { ...r, text: r.text.replace(/("id": "product.name",\s+"status": "answered",\s+"answer": )"x"/, '$1"Wordy"') }; } } };
    const opts = { config, clients: named, today: () => "2026-12-19", env: {}, requirements };
    await runPlanStartJob(h, team.id, { start: true, idea }, opts);
    await runPlanApplyJob(h, team.id, { phase: "intent_answer", values: { P1: "ok", E1: "ok", E2: "ok", E3: "ok" } }, opts);
    const store = await DbStore.open(h.db, team.id, (await activeRun(h.db, team.id))!.id);
    return { draft: calls.find((c) => c.system.startsWith("[onplan:draft]"))!.user, record: JSON.parse(store.read("state.json")).record, name: (await h.teamById(team.id))!.name };
  };

  const auto = await start(nameFromIdea(idea), () => readRequirements(fakeDb));
  assert.match(auto.draft, /^- product\.name: What is the product called\? Write: a short name\.$/m);
  assert.match(auto.draft, /^- product\.setup: How is it installed\? Recommended: npm\.$/m);
  assert.equal(auto.record.catalogSource, "postgres");
  assert.equal(auto.record.requirementsVersion, "9.9");
  assert.equal(auto.name, "Wordy", "a name made from the idea becomes the drafted product name");

  assert.equal((await start("My own name", () => readRequirements(fakeDb))).name, "My own name", "a typed name stays");

  for (const requirements of [undefined, () => readRequirements({ query: async () => { throw new Error("database is away"); } })]) {
    const file = await start(nameFromIdea(idea), requirements);
    assert.doesNotMatch(file.draft, /Requirement questions/);
    assert.match(file.draft, /^- versions: /m);
    assert.equal(file.record.catalogSource, "file");
    assert.equal(file.name, nameFromIdea(idea));
  }
});

test("a failed second model becomes an event, the plan goes on, and the spend is there before the job ends", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Second fails", "acme/second");
  const calls: CallRequest[] = [];
  const spend: number[] = [];
  const ok = clients(calls);
  const opts = {
    config, today: () => "2026-12-24", env: {},
    clients: {
      a: { ...ok.a, call: async (req: CallRequest) => { const v = await activeRunView(h, team.id); if (v) spend.push(v.state.usage.a?.calls ?? 0); return ok.a.call(req); } },
      b: { ...ok.b, call: async () => { throw new ModelCallError("second ran out of output tokens", { input: 5, output: 8000 }); } },
    },
  };
  await runPlanStartJob(h, team.id, { start: true, idea: "A command-line tool that counts words in a file." }, opts);
  await runPlanApplyJob(h, team.id, { phase: "intent_answer", values: { P1: "ok", E1: "ok", E2: "ok", E3: "ok" } }, opts);
  const r = await runPlanApplyJob(h, team.id, { phase: "answer", values: { C1: "1" } }, opts);
  assert.equal(r.phase, "answer", r.message);
  const events = await h.db.query(`select meta from events where team_id = $1 and type = 'plan_model_failed'`, [team.id]);
  assert.equal(events.length, 1);
  assert.deepEqual({ ...JSON.parse(events[0].meta), runId: "" }, { runId: "", model: "b", round: 1, message: "second ran out of output tokens" });
  assert.deepEqual(spend.slice(0, 3), [0, 1, 2], "each call sees the cost of the ones before it");
  const view = (await activeRunView(h, team.id))!;
  const priced = { ...view, row: { ...view.row, spentUsd: 0 }, state: { ...view.state, usage: { claude: { calls: 1, input: 1_000_000, output: 100_000, estimated: 0 } } } };
  assert.equal(runSpend(priced, {}), 3, "Sonnet at $2 in and $10 out per million tokens");
});

test("the catalog's labels reach the planner as text", async () => {
  const rows = [{ id: "product.deployment_model", node_type_id: "product", name: "Who runs it", question: "Who?", applies_when: "always", catalog_version: "1", recommended: [{ value: "hosted_saas", reason: "r" }], labels: { hosted_saas: { label: "You host it", means: "You run the app for your users." } } }];
  const db = { query: async (sql: string) => (/to_regclass/.test(sql) ? [{ slot: "x" }] : rows) } as unknown as Parameters<typeof readRequirements>[0];
  assert.deepEqual((await readRequirements(db))?.questions[0].labels, { hosted_saas: "You host it" });
});
