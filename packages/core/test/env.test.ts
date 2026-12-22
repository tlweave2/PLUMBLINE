import test from "node:test";
import assert from "node:assert/strict";
import { readEnv } from "../src/index.js";

test("readEnv reads ONPLAN_* first, falls back to PLUMBLINE_* and warns once per old name", () => {
  const warnings: string[] = [];
  const orig = console.warn;
  console.warn = (...a: unknown[]) => { warnings.push(a.join(" ")); };
  try {
    assert.equal(readEnv("ENV_TEST_ONE", { ONPLAN_ENV_TEST_ONE: "new" }), "new");
    assert.equal(readEnv("ENV_TEST_TWO", { PLUMBLINE_ENV_TEST_TWO: "old" }), "old");
    assert.equal(readEnv("ENV_TEST_TWO", { PLUMBLINE_ENV_TEST_TWO: "old" }), "old");
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /PLUMBLINE_ENV_TEST_TWO is deprecated; use ONPLAN_ENV_TEST_TWO instead\./);
    assert.equal(readEnv("ENV_TEST_THREE", { ONPLAN_ENV_TEST_THREE: "new", PLUMBLINE_ENV_TEST_THREE: "old" }), "new");
    assert.equal(readEnv("ENV_TEST_FOUR", { ONPLAN_ENV_TEST_FOUR: "", PLUMBLINE_ENV_TEST_FOUR: "old" }), "old");
    assert.equal(readEnv("ENV_TEST_FIVE", {}), undefined);
  } finally {
    console.warn = orig;
  }
});
