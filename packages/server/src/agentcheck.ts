import { agentLint, type AgentFinding } from "@plumbline/core";
import type { GithubApi } from "./github.js";

export interface AgentCheckResult {
  repo: string;
  ref: string;
  commitSha: string;
  findings: AgentFinding[];
}

/** DEC-12 agent-file set. */
export function isAgentFile(path: string): boolean {
  const p = path.replace(/^\.\//, "");
  if (
    ["AGENTS.md", "CLAUDE.md", ".claude/CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md", "BUILD.md", ".env.example", ".claude/settings.json", ".github/copilot-instructions.md"].includes(p)
  ) return true;
  if (/^\.cursor\/rules\/[^/]+\.mdc$/.test(p)) return true;
  if (p.includes("/") && (p.endsWith("/AGENTS.md") || p.endsWith("/CLAUDE.md"))) return true;
  return false;
}

export function changedAgentFiles(files: string[]): string[] {
  return files.filter(isAgentFile);
}

/** Run the deterministic agent-file checks against a commit in GitHub. */
export async function runAgentCheck(gh: GithubApi, repo: string, ref: string, sha: string): Promise<AgentCheckResult> {
  if (!gh.getTree) return { repo, ref, commitSha: sha, findings: [] };
  const tree = await gh.getTree(repo, sha);
  const files: Record<string, string> = {};
  for (const p of tree) {
    if (!isAgentFile(p)) continue;
    const text = await gh.getFile(repo, p, sha);
    if (text !== undefined) files[p] = text;
  }
  return { repo, ref, commitSha: sha, findings: agentLint({ files, tree }) };
}

/** Block findings in head that the base does not already have (same code and path). */
export function newBlockFindings(base: AgentFinding[], head: AgentFinding[]): AgentFinding[] {
  const key = (f: AgentFinding) => `${f.code}|${f.path ?? ""}`;
  const before = new Set(base.filter((f) => f.level === "block").map(key));
  return head.filter((f) => f.level === "block" && !before.has(key(f)));
}

export function renderAgentSection(findings: AgentFinding[]): string {
  const lines = findings.map((f) => `- \`${f.code}\` ${f.message}`);
  return `### Agent files\n\nThis pull request adds ${findings.length} blocking agent-file problem${findings.length === 1 ? "" : "s"}:\n\n${lines.join("\n")}`;
}
