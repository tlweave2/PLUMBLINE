import test from "node:test";
import assert from "node:assert/strict";
import { draftPlan, importPlan, findChoices, revisePlan, strangerRead, outlineBuild, outlineDiff, writeAcceptance, generatePlan, draftDesign, completeDesignPlan, type Llm } from "../src/index.js";

async function maxTokensOf(run: (llm: Llm) => Promise<unknown>): Promise<number | undefined> {
  let seen: number | undefined;
  const llm: Llm = async (_s, _u, o) => {
    seen = o?.maxTokens;
    return "{}";
  };
  try {
    await run(llm);
  } catch {
    /* invalid fake answers are fine; only the call's maxTokens matters */
  }
  return seen;
}

test("planflow calls pass the expected maxTokens", async () => {
  const answers = [{ id: "purpose", question: "Purpose?", group: "basics" }];
  assert.equal(await maxTokensOf((llm) => draftPlan({ idea: "x", answers, buildTypes: [], templates: {} }, llm)), 32000);
  assert.equal(await maxTokensOf((llm) => importPlan({ planFiles: {}, templates: {} }, llm)), 32000);
  assert.equal(await maxTokensOf((llm) => findChoices({ planFiles: {}, tree: [], existingChoices: [] }, llm)), 16000);
  assert.equal(await maxTokensOf((llm) => revisePlan({ specMd: "", buildStepsMd: "", agentsMd: "", decisionsMd: "" }, llm)), 32000);
  assert.equal(await maxTokensOf((llm) => strangerRead({ planFiles: {}, repoFiles: {} }, llm)), 8000);
  assert.equal(await maxTokensOf((llm) => outlineBuild({ planFiles: {} }, llm)), 16000);
  assert.equal(await maxTokensOf((llm) => outlineDiff({ model: "a", couldBuild: true, steps: [], missing: [] }, { model: "b", couldBuild: true, steps: [], missing: [] }, llm)), 8000);
  assert.equal(await maxTokensOf((llm) => writeAcceptance({ planFiles: {}, step: 1 }, llm)), 8000);
});

test("generate and design calls pass the larger maxTokens", async () => {
  assert.equal(await maxTokensOf((llm) => generatePlan(llm, { description: "x", today: "2026-12-22" })), 8000);
  assert.equal(await maxTokensOf((llm) => draftDesign(llm, { description: "x", today: "2026-12-22" })), 6000);
  assert.equal(await maxTokensOf((llm) => completeDesignPlan(llm, { description: "x", today: "2026-12-22" }, [{ id: "S1", number: 1, text: "Shows a todo list screen." }])), 8000);
});
