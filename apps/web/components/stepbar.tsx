export const STEPS = ["Idea", "Check", "Choices", "Look", "Repo", "Build"] as const;
export type Step = (typeof STEPS)[number];

/** Where a planner phase sits on the bar. No run yet means the idea is still to be written. */
export function stepFor(phase: string | undefined, locked = false): Step {
  if (locked) return "Build";
  switch (phase) {
    case undefined: return "Idea";
    case "survey": case "intent": case "intent_answer": return "Check";
    case "preview": case "preview_answer": return "Look";
    case "finalize": case "done": case "stopped": return "Repo";
    default: return "Choices"; // draft, sort, answer, outline
  }
}

export function StepBar({ current }: { current: Step }) {
  const at = STEPS.indexOf(current);
  return (
    <ol className="steps" aria-label="Steps">
      {STEPS.map((s, i) => (
        <li key={s} className={i < at ? "past" : i === at ? "now" : undefined} aria-current={i === at ? "step" : undefined}>
          {s}{i < at && <span className="sr"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
