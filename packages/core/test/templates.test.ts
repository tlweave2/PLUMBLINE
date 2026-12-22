import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEMPLATES } from "../src/templates.js";

test("templates.ts matches templates/agent-files/files/*.tmpl (DEC-38)", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const dir = path.join(root, "templates", "agent-files", "files");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".tmpl") || f === "onplan-stop.mjs").sort();
  assert.deepEqual(Object.keys(TEMPLATES).sort(), files);
  for (const f of files) assert.equal(TEMPLATES[f], fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n"), f);
});
