import { agentLint, applyFixes, isFixable, type AgentFinding, type AgentLintInput } from "@plumbline/core";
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

/** Read the DEC-12 agent files at a commit for agentLint / fixers. */
export async function readAgentInput(gh: GithubApi, repo: string, sha: string): Promise<AgentLintInput> {
  if (!gh.getTree) return { files: {}, tree: [] };
  const tree = await gh.getTree(repo, sha);
  const files: Record<string, string> = {};
  for (const p of tree) {
    if (!isAgentFile(p)) continue;
    const text = await gh.getFile(repo, p, sha);
    if (text !== undefined) files[p] = text;
  }
  return { files, tree };
}

/** Run the deterministic agent-file checks against a commit in GitHub. */
export async function runAgentCheck(gh: GithubApi, repo: string, ref: string, sha: string): Promise<AgentCheckResult> {
  const input = await readAgentInput(gh, repo, sha);
  return { repo, ref, commitSha: sha, findings: agentLint(input) };
}

/** Open one PR with the automatic agent-file fixes; unfixable findings go in the body (DEC-37/39). */
export async function proposeAgentFix(gh: GithubApi, repo: string, base: string, input: AgentLintInput, findings: AgentFinding[]): Promise<string> {
  const fixes = applyFixes(input, findings);
  if (!Object.keys(fixes).length) throw new Error("Nothing to fix automatically");
  if (!gh.proposeFilesPr) throw new Error("Needs Contents: write on the GitHub App");
  const fixed = findings.filter(isFixable);
  const rest = findings.filter((f) => !isFixable(f) && f.level !== "info");
  const body = [
    "onplan proposes these agent-file fixes. Review them like any other change; nothing is applied until you merge.",
    "",
    "Fixed:",
    ...(fixed.length ? fixed.map((f) => `- ${f.code} ${f.message}`) : ["- (none)"]),
    "",
    "Still needs a person:",
    ...(rest.length ? rest.map((f) => `- ${f.code} ${f.message}`) : ["- (none)"]),
  ].join("\n");
  return gh.proposeFilesPr(repo, base, fixes, "Fix agent files (onplan)", body);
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
