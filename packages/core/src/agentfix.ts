import { TEMPLATES } from "./templates.js";
import { chooseSource, renderAgentFiles, isClaudeImport } from "./agentfiles.js";
import type { AgentFinding, AgentLintInput } from "./agentlint.js";

export const FIXABLE_CODES = new Set(["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F9", "C4"]);

export const isFixable = (f: AgentFinding) => FIXABLE_CODES.has(f.code);

function envNames(files: Record<string, string>): string[] {
  const names = new Set<string>();
  for (const [p, t] of Object.entries(files)) {
    if (/\.(ts|tsx|js|mjs)$/.test(p) && !/\.test\./.test(p)) {
      for (const m of t.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) names.add(m[1]);
      for (const m of t.matchAll(/process\.env\[["']([A-Z][A-Z0-9_]*)["']\]/g)) names.add(m[1]);
    }
  }
  return [...names].sort();
}

/** Return the files to write for the fixable findings (DEC-37). Other findings are left for a person. */
export function applyFixes(input: AgentLintInput, findings: AgentFinding[]): Record<string, string> {
  const cur: Record<string, string> = { ...input.files };
  const codes = new Set(findings.filter(isFixable).map((f) => f.code));
  if (codes.has("F1") && !cur["AGENTS.md"]) cur["AGENTS.md"] = TEMPLATES["AGENTS.md.tmpl"];
  if (codes.has("F2") || codes.has("F3")) {
    if (cur["CLAUDE.md"] === undefined) cur["CLAUDE.md"] = "@AGENTS.md\n";
    else if (!isClaudeImport(cur["CLAUDE.md"])) cur["CLAUDE.md"] = `@AGENTS.md\n\n${cur["CLAUDE.md"]}`;
  }
  if (codes.has("F4") && cur["SPEC.md"] === undefined) cur["SPEC.md"] = TEMPLATES["SPEC.md.tmpl"];
  if (codes.has("F5") && cur["BUILD_STEPS.md"] === undefined) cur["BUILD_STEPS.md"] = TEMPLATES["BUILD_STEPS.md.tmpl"];
  if (codes.has("F6") && cur["PROGRESS.md"] === undefined) cur["PROGRESS.md"] = TEMPLATES["PROGRESS.md.tmpl"];
  if (codes.has("F7")) {
    const names = envNames(cur);
    if (cur[".env.example"] === undefined) cur[".env.example"] = names.length ? names.map((n) => `${n}=\n`).join("") : TEMPLATES["env.example.tmpl"];
    else {
      const missing = names.filter((n) => !new RegExp(`^${n}=`, "m").test(cur[".env.example"]));
      if (missing.length) cur[".env.example"] = cur[".env.example"].replace(/\n*$/, "\n") + missing.map((n) => `${n}=\n`).join("");
    }
  }
  if (codes.has("F9")) {
    const gi = cur[".gitignore"] ?? "";
    if (!/^\s*CLAUDE\.local\.md\s*$/m.test(gi)) cur[".gitignore"] = (gi ? gi.replace(/\n*$/, "\n") : "") + "CLAUDE.local.md\n";
  }
  if (codes.has("C4")) {
    const choice = chooseSource({ "CLAUDE.md": cur["CLAUDE.md"], "AGENTS.md": cur["AGENTS.md"] });
    if (choice.source && cur[choice.source] !== undefined) {
      const importClaude = choice.source === "AGENTS.md" && isClaudeImport(cur["CLAUDE.md"]);
      for (const [rel, text] of Object.entries(renderAgentFiles(choice.source, cur[choice.source]!))) {
        if (rel === "CLAUDE.md" && importClaude) continue;
        cur[rel] = text;
      }
    }
  }
  const changed: Record<string, string> = {};
  for (const [p, text] of Object.entries(cur)) if (input.files[p] !== text) changed[p] = text;
  return changed;
}
