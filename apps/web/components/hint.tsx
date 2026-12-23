/** What to do on each step, and what onplan does next. The only copy of these lines. */
const HINTS = {
  check: ["Read the summary and the examples. Press Looks right, or change what's wrong.", "onplan finds the open questions and picks an answer for each."],
  choices: ["Every answer is already picked. Confirm the few at the top, change anything you disagree with.", "onplan checks the plan again. If new questions come up, you'll see only those."],
  look: ["These are rough layouts, not the final style. Change anything that's in the wrong place.", "The plan is finished and you pick where the code lives."],
  waiting: ["Nothing to do. This page moves on by itself.", ""],
} as const;

export function Hint({ step, next }: { step: keyof typeof HINTS; next?: string }) {
  const [now, then] = HINTS[step];
  return (
    <div className="hint">
      <p><b>Now:</b> {now}</p>
      <p><b>Next:</b> {next ?? then} <a href="/help">How it works</a></p>
    </div>
  );
}
