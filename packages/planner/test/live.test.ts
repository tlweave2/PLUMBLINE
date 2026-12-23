import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PlanRun, costOf } from "../src/engine.js";
import { loadConfig } from "../src/config.js";
import { sourceFromIdea } from "../src/source.js";
import { lintPlanFiles } from "../src/lint.js";

const live = process.env.ONPLAN_LIVE_TEST === "1" && !!process.env.ANTHROPIC_API_KEY;

test("real default models: intent and draft on a tiny idea stay under $1 and fill every slot", { skip: live ? false : "set ONPLAN_LIVE_TEST=1 and ANTHROPIC_API_KEY to run the live test" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onplan-live-"));
  const config = loadConfig();
  const run = PlanRun.start(path.join(dir, "run"), sourceFromIdea("a command-line tool that counts words in a file"), { config, today: () => new Date().toISOString().slice(0, 10) });
  const r1 = await run.run();
  assert.equal(r1.phase, "intent_answer", r1.message);
  const intentFile = path.join(dir, "run", "intent", "answers.md");
  const draft = JSON.parse(fs.readFileSync(path.join(dir, "run", "intent", "intent-draft.json"), "utf8"));
  assert.ok(Array.isArray(draft.examples) && draft.examples.length > 0, "intent JSON validated");
  const ids = ["P1", ...draft.examples.map((e: { id: string }) => e.id)];
  let md = fs.readFileSync(intentFile, "utf8");
  for (const id of ids) {
    const re = new RegExp(`(^## ${id}\\b[\\s\\S]*?^Answer:)[ \\t]*$`, "m");
    md = md.replace(re, "$1 ok");
  }
  fs.writeFileSync(intentFile, md);
  const r2 = await run.apply();
  assert.ok(["answer", "preview_answer", "done", "stopped"].includes(r2.phase), `draft finished (${r2.phase}): ${r2.message}`);
  const files = run.planFiles();
  for (const n of ["SPEC.md", "BUILD_STEPS.md", "AGENTS.md", "DECISIONS.md"] as const) assert.ok(files[n].trim().length > 0, `${n} written`);
  const slots = lintPlanFiles(files).filter((f) => f.rule === "slot");
  assert.deepEqual(slots, [], "every required slot is filled");
  const cost = costOf(run.state, config);
  assert.ok(cost < 1, `run cost $${cost.toFixed(2)} should be under $1`);
  console.log(`live test cost: $${cost.toFixed(4)} (${JSON.stringify(run.state.usage)})`);
});
