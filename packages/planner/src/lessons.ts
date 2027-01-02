/**
 * What onplan learns from one person's own runs, automatically (DEC-111). At the end of a game or app run it keeps
 * what the plan missed at first (the plan checker's first gaps), the taste calls the person answered differently
 * from onplan's suggestion, and their corrections to the playback. Their next plan of the same kind reads these: the
 * intent step suggests answers in line with their earlier picks, and the draft and the plan checker cover what earlier
 * plans missed from the start. Lessons stay in the person's own account; sharing them to improve onplan for everyone
 * is a later, opt-in step.
 */
import type { CoverageKind } from "./coverage.js";
import type { IntentAnswer, IntentDraft } from "./intent.js";
import type { PlanCheck } from "./plancheck.js";

export interface Lesson {
  kind: "cover" | "taste" | "correction";
  /** The checklist topic, the taste question, or "playback". */
  topic: string;
  text: string;
  /** The checklist the run used. */
  pack: CoverageKind;
  /** The day it was learned, YYYY-MM-DD. */
  at: string;
}

/** The most lessons a run reads, newest first, so the prompt stays short. */
export const LESSON_LIMIT = 40;

const clip = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function lessonsFromRun(input: { pack: CoverageKind; draft?: IntentDraft; answers?: IntentAnswer[]; firstCheck?: PlanCheck; today: string }): Lesson[] {
  const { pack, today } = input;
  const out: Lesson[] = [];
  for (const t of input.draft?.taste ?? []) {
    const a = input.answers?.find((x) => x.id === t.id);
    if (a?.action === "correct" && a.text?.trim()) out.push({ kind: "taste", topic: clip(t.question, 160), text: clip(`onplan suggested "${t.suggested}"; they chose "${a.text.trim()}".`), pack, at: today });
  }
  const p1 = input.answers?.find((x) => x.id === "P1");
  if (p1?.action === "correct" && p1.text?.trim()) out.push({ kind: "correction", topic: "playback", text: clip(`They corrected the summary of what they're building: "${p1.text.trim()}".`), pack, at: today });
  for (const t of input.firstCheck?.topics ?? []) {
    if (t.verdict !== "complete" && t.gap?.trim()) out.push({ kind: "cover", topic: t.heading, text: clip(t.gap.trim()), pack, at: today });
  }
  if (input.firstCheck && input.firstCheck.milestones.verdict !== "complete" && input.firstCheck.milestones.gap?.trim()) out.push({ kind: "cover", topic: "Milestones", text: clip(input.firstCheck.milestones.gap.trim()), pack, at: today });
  return out;
}

/** Newest first, one of each text, at most LESSON_LIMIT, of this run's kind. */
export function pickLessons(all: Lesson[], pack: CoverageKind): Lesson[] {
  const seen = new Set<string>();
  const out: Lesson[] = [];
  for (const l of [...all].sort((a, b) => b.at.localeCompare(a.at))) {
    const key = `${l.kind}|${l.topic}|${l.text}`.toLowerCase();
    if (l.pack !== pack || seen.has(key)) continue;
    seen.add(key);
    out.push(l);
    if (out.length >= LESSON_LIMIT) break;
  }
  return out;
}

/** For the intent step: this person's earlier picks, so the suggestions start where they ended up last time. */
export function renderTasteLessons(lessons: Lesson[]): string {
  const picks = lessons.filter((l) => l.kind === "taste" || l.kind === "correction");
  if (!picks.length) return "";
  return [
    "## What this person chose on their earlier plans",
    "",
    "Learned from their own earlier runs. Where a call here is like one of these, suggest what they chose before, unless this idea clearly asks for something else; say so in its why.",
    "",
    ...picks.map((l) => `- ${l.topic === "playback" ? "" : `${l.topic} `}${l.text}`),
  ].join("\n");
}

/** For the draft and the plan checker: what this person's earlier plans missed at first, to cover from the start. */
export function renderCoverLessons(lessons: Lesson[]): string {
  const gaps = lessons.filter((l) => l.kind === "cover");
  if (!gaps.length) return "";
  return [
    "## What this person's earlier plans missed at first",
    "",
    "Learned from their own earlier runs: the plan checker found these gaps before they were filled. Cover each one from the start where it applies to this plan.",
    "",
    ...gaps.map((l) => `- **${l.topic}:** ${l.text}`),
  ].join("\n");
}
