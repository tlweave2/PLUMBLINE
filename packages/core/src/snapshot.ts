import { parsePlan, isRunnableCheck } from "./plan.js";

export interface RepoSnapshot {
  tree: string[];
  files: Record<string, string>;
  commits: string[];
}

export const SNAPSHOT_CAP = 18_000;

/** One text format for a repo, whether read from disk or from GitHub. */
export function formatSnapshot(s: RepoSnapshot): string {
  const parts: string[] = [];
  parts.push(`FILE TREE (${s.tree.length} paths, may be truncated):\n${s.tree.slice(0, 250).join("\n")}`);
  for (const [name, text] of Object.entries(s.files)) parts.push(`FILE ${name}:\n${text.slice(0, 3500)}`);
  if (s.commits.length) parts.push(`RECENT COMMITS:\n${s.commits.slice(0, 40).map((c) => `- ${c}`).join("\n")}`);
  return parts.join("\n\n").slice(0, SNAPSHOT_CAP);
}

/** A BUILD.md must parse and meet a minimum bar: milestones with runnable checks, Design items, decisions and out-of-scope. */
export function validateGenerated(md: string): string[] {
  const p = parsePlan(md);
  const errs: string[] = [];
  if (p.title === "Untitled") errs.push("missing a `# Title` line");
  if (p.goal.trim().length < 20) errs.push("Goal is missing or too short");
  if (p.milestones.length < 2 || p.milestones.length > 8) errs.push("need 2 to 8 milestones in the exact `- [ ] **M1** Title — owner: x — done when: y` format");
  if (p.milestones.some((m, i) => m.id !== `M${i + 1}`)) errs.push("milestone ids must be M1, M2, M3 … in order");
  if (p.milestones.some((m) => !m.doneWhen)) errs.push("every milestone needs a `done when:` part");
  if (p.design.length < 1) errs.push("need a `## Design` section with numbered `- **S1** ...` items");
  if (p.design.some((d) => d.text.length < 12)) errs.push("every Design item must be a specific sentence a code change could break");
  for (const m of p.milestones) {
    if (!m.designItems?.length) errs.push(`${m.id} needs a delivers: S# part naming the Design items it builds`);
    else if (m.designItems.some((id) => !p.design.some((d) => d.id === id))) errs.push(`${m.id} delivers a Design item that does not exist`);
    if (!isRunnableCheck(m.check)) errs.push(`${m.id} needs a runnable check: a test command in backticks or an http(s) URL`);
  }
  if (!p.decisions.length) errs.push("need at least one decision in the exact `- **D1** (YYYY-MM-DD) text` format");
  if (p.outOfScope.length < 2) errs.push("need at least two out-of-scope bullets");
  if (!/^##\s+Agent log\s*$/m.test(md)) errs.push("missing the `## Agent log` heading");
  return errs;
}
