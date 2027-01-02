import type { Plan } from "@onplan/core";

/** The pull request check onplan runs itself. It uses no AI: only what code can tell from the plan and the PR. */
export type Verdict = "ok" | "no_milestone" | "skipped";

export interface DriftResult {
  verdict: Verdict;
  reason: string;
  /** The PR edits the Design section itself; the change only counts after the owner approves. */
  designChange?: boolean;
  /** The milestone named by a PR title that starts with "MN:". */
  milestone?: string | null;
}

export interface PrFile {
  filename: string;
  status?: string;
  additions: number;
  deletions: number;
  patch?: string;
}

export interface PrInfo {
  title: string;
  body: string;
  files: PrFile[];
  author?: string;
  merged?: boolean;
}

export const LIMITS = { trivialLines: 5 };

const TRIVIAL_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|.*\.lock|.*\.(md|mdx|txt|png|jpe?g|gif|svg|ico|snap))$/i;

/** Skip diffs that cannot meaningfully drift: tiny, or only docs, lockfiles and images. */
export function isTrivial(files: PrFile[]): boolean {
  if (!files.length) return true;
  if (files.every((f) => TRIVIAL_FILE.test(f.filename))) return true;
  const lines = files.reduce((n, f) => n + f.additions + f.deletions, 0);
  return lines < LIMITS.trivialLines;
}

/** A PR title that starts with a milestone id ("M2: ...") names that milestone. */
export function milestoneFromTitle(title: string): string | undefined {
  const m = /^\s*(M\d+)\s*:/i.exec(title ?? "");
  return m ? m[1].toUpperCase() : undefined;
}

/** True when the PR edits the Design section of BUILD.md (DEC-83: design changes need the owner's approval). */
export function designSectionChanged(files: PrFile[]): boolean {
  for (const f of files) {
    if (!/(^|\/)BUILD\.md$/i.test(f.filename)) continue;
    const patch = f.patch ?? "";
    if (/^[+\-].*##\s+Design\b/m.test(patch) || /^[+\-].*\*\*S\d+\*\*/m.test(patch)) return true;
    if (/##\s+Design\b/.test(patch) && /^[+\-][^+\-]/m.test(patch)) return true;
  }
  return false;
}

/** Does the PR say which milestone it builds, and does it change the Design? The plan check in the PR compares the code with the plan. */
export function checkDrift(plan: Plan, pr: PrInfo): DriftResult {
  const designChange = designSectionChanged(pr.files);
  const extra = designChange ? { designChange: true } : {};
  if (isTrivial(pr.files)) return { verdict: "skipped", reason: "Trivial change (tiny, or only docs, lockfiles or images).", ...extra };
  const titleMilestone = milestoneFromTitle(pr.title);
  if (!titleMilestone || !plan.milestones.some((m) => m.id === titleMilestone)) {
    return { verdict: "no_milestone", reason: titleMilestone ? `The PR title names ${titleMilestone}, which is not in the plan.` : "The PR title does not start with a milestone id (for example M2: ...).", milestone: null, ...extra };
  }
  return { verdict: "ok", reason: `Serves ${titleMilestone}. The plan check in this pull request compares the code with the plan.`, milestone: titleMilestone, ...extra };
}

/** A PR that names no milestone, or that changes the Design, gets a comment. */
export const shouldComment = (r: DriftResult) => r.designChange === true || r.verdict === "no_milestone";

export const MARKER = "<!-- onplan-drift -->";
/** Marker used before the rename; matched so existing PR comments are updated instead of duplicated. */
export const LEGACY_MARKER = "<!-- plumbline-drift -->";

export function renderComment(r: DriftResult): string {
  const head = r.verdict === "no_milestone" ? "This change doesn’t seem to match any **milestone** in the plan" : `This change serves **${r.milestone}**`;
  const designNote = r.designChange ? "\n\n**Design change proposed:** this PR edits the Design section; it only counts after the project owner approves and merges it." : "";
  return `${MARKER}
**onplan** · ${head}

${r.reason}${designNote}

<sub>Advisory only. onplan never blocks a merge; if the plan is what’s wrong, update BUILD.md.</sub>`;
}
