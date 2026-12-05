import type { Plan } from "./plan.js";

export interface Finding {
  level: "warn" | "info";
  code: string;
  message: string;
}

const DAY = 86_400_000;

/**
 * Deterministic "is this plan complete and alive?" checks. No model needed, so
 * it is cheap enough to run on every get_plan and every page view.
 */
export function lintPlan(plan: Plan, now: Date = new Date()): Finding[] {
  const out: Finding[] = [];
  const warn = (code: string, message: string) => out.push({ level: "warn", code, message });

  if (plan.goal.trim().length < 20) warn("goal", "The goal is missing or too short to steer an agent. Say what this build is for in a sentence or two.");
  if (!plan.milestones.length) warn("milestones", "There are no milestones. Add at least one, e.g. `- [ ] **M1** Title — owner: name — done when: finish line`.");
  for (const m of plan.milestones) {
    if (!m.owner) warn(`owner:${m.id}`, `${m.id} has no owner.`);
    if (!m.doneWhen) warn(`done:${m.id}`, `${m.id} has no “done when” line, so nobody can tell when it is finished.`);
  }
  if (!plan.decisions.length) warn("decisions", "There are no decisions. Write down the choices agents must not re-litigate (stack, hosting, naming).");
  if (!plan.outOfScope.length) warn("scope", "There is no out-of-scope list. Without one, the PR check cannot flag scope creep.");

  for (const q of plan.questions) {
    if (q.status !== "open" || !q.date) continue;
    const age = (now.getTime() - Date.parse(q.date)) / DAY;
    if (age > 7) warn(`stale:${q.id}`, `${q.id} has been open for ${Math.floor(age)} days: “${q.text.slice(0, 80)}”.`);
  }
  const ids = new Set(plan.milestones.map((m) => m.id));
  for (const e of plan.log) if (e.milestone && !ids.has(e.milestone)) warn(`ghost:${e.milestone}`, `The log mentions ${e.milestone}, which is not in the milestones.`);

  const last = plan.log.map((e) => Date.parse(e.time)).filter((t) => !isNaN(t)).sort((a, b) => b - a)[0];
  const open = plan.milestones.some((m) => !m.done);
  if (open && last !== undefined && (now.getTime() - last) / DAY > 7) warn("quiet", `Nothing has been logged for ${Math.floor((now.getTime() - last) / DAY)} days.`);

  if (plan.milestones.length && plan.milestones.every((m) => m.done)) out.push({ level: "info", code: "all-done", message: "Every milestone is done. Add the next one or archive the plan." });
  return out;
}

export function healthText(findings: Finding[]): string {
  const w = findings.filter((f) => f.level === "warn");
  if (!w.length) return "Plan health: no gaps found.";
  return `Plan health: ${w.length} gap${w.length === 1 ? "" : "s"}.\n` + w.map((f) => `- ${f.message}`).join("\n");
}
