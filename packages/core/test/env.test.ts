import { test } from "node:test";
import assert from "node:assert/strict";
import { readEnv } from "../src/env.js";

test("readEnv reads ONPLAN_ first and falls back to PLUMBLINE_ with a one-line warning", () => {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => void warnings.push(args.join(" "));
  try {
    assert.equal(readEnv("SESSION_SECRET", { ONPLAN_SESSION_SECRET: "new" }), "new");
    assert.equal(readEnv("PUBLIC_URL", { PLUMBLINE_PUBLIC_URL: "https://old.example" }), "https://old.example");
    assert.equal(readEnv("PUBLIC_URL", { PLUMBLINE_PUBLIC_URL: "https://old.example" }), "https://old.example");
    assert.equal(readEnv("MODEL", { ONPLAN_MODEL: "new-model", PLUMBLINE_MODEL: "old-model" }), "new-model");
    assert.equal(readEnv("MISSING", {}), undefined);
    assert.deepEqual(warnings, ["onplan: PLUMBLINE_PUBLIC_URL is deprecated; use ONPLAN_PUBLIC_URL instead."]);
  } finally {
    console.warn = original;
  }
});
