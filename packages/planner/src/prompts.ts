import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { promptsDir, templatesDir } from "./paths.js";

export interface Prompt {
  name: string;
  file: string;
  text: string;
  sha256: string;
}

/** Prompts live in packages/planner/prompts as <name>.v<N>.md; the highest version wins unless one is pinned. */
export function loadPrompt(name: string, pinnedFile?: string, dir = promptsDir): Prompt {
  let file = pinnedFile;
  if (!file) {
    const versions = fs
      .readdirSync(dir)
      .map((f) => /^(.+)\.v(\d+)\.md$/.exec(f))
      .filter((m): m is RegExpExecArray => !!m && m[1] === name)
      .sort((a, b) => Number(b[2]) - Number(a[2]));
    if (!versions.length) throw new Error(`No prompt file for "${name}" in ${dir}`);
    file = versions[0][0];
  }
  const text = fs.readFileSync(path.join(dir, file), "utf8");
  return { name, file, text, sha256: crypto.createHash("sha256").update(text).digest("hex") };
}

/** Text of a template file from templates/agent-files/files (package code, not run data). */
export function loadTemplateFile(name: string): string {
  return fs.readFileSync(path.join(templatesDir, "files", name), "utf8");
}
