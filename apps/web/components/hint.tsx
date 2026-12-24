/** What to do on each step, and what onplan does next. The only copy of these lines. */
const HINTS = {
  check: ["Read the summary and the examples. Press Looks right, or change what's wrong.", "onplan finds the open questions and picks an answer for each."],
  choices: ["Every answer is already picked. Confirm the few at the top, change anything you disagree with.", "onplan checks the plan again. If new questions come up, you'll see only those."],
  look: ["These are rough layouts, not the final style. Change anything that's in the wrong place.", "The plan is finished and you pick where the code lives."],
  repo: ["Pick where the code lives. A new repo is private and only you can see it.", "onplan saves the plan in the repo, ready for your agent."],
  access: ["Let onplan's GitHub App into the repo. GitHub asks you to confirm.", "Come back here and onplan saves the plan in the repo."],
  save: ["Press Lock the plan.", "You open the repo in your agent and it builds."],
  build: ["Open the repo in any agent and say the line below.", "The agent builds one milestone at a time. Each one is done when its check passes."],
  task: ["Give this step to your AI and paste its answer back, or connect your AI once and let it do every step.", "onplan checks the answer. If something is missing, it says exactly what."],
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
