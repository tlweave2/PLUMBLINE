export const metadata = { title: "How onplan works" };

const STEPS: [string, string][] = [
  ["Idea", "Describe what you're building in a sentence or two."],
  ["Check", "onplan plays it back. Fix anything it got wrong."],
  ["Choices", "onplan picked an answer for every open question. Change only what you disagree with."],
  ["Look", "See rough sketches. Say ok, or what's off."],
  ["Repo", "Get a private GitHub repo, or use one you have. An empty repo, new or one you pick, gets the plan straight away as its first commits. A repo with commits gets one pull request, and merging it locks the plan."],
  ["Build", "Give your agent one command. It builds one milestone at a time, and each has a check that must pass."],
];

export default function Help() {
  return (
    <>
      <h1>How it works</h1>
      <p>onplan turns your idea into a build plan that coding agents follow, and checks that they do.</p>
      <ol>{STEPS.map(([name, text]) => <li key={name}><b>{name}.</b> {text}</li>)}</ol>
      <p><a href="/new"><button type="button">Start a project</button></a></p>

      <h2>Questions</h2>
      <h3>What is BUILD.md?</h3>
      <p>The plan, as one plain text file in your repo. It lists the goal, the milestones, the decisions, and what's out of scope. Your agent reads it before it works.</p>
      <h3>What is a milestone check?</h3>
      <p>A command, such as <code>npm test</code>, or a web address that proves the milestone works. The milestone is done when its check passes.</p>
      <h3>What is the Stop hook?</h3>
      <p>A small script in your repo. Your agent can't say it's done while the check fails.</p>
      <h3>What can onplan see in my GitHub?</h3>
      <p>Only the repos you install the onplan GitHub App on, plus anything public. Changes to a repo that already has commits go out as a pull request.</p>
      <h3>What does it cost?</h3>
      <p>onplan is free. The planner uses AI, and every step shows what has been spent. Each project has a monthly cap on this server.</p>
      <h3>How do I change a decision later?</h3>
      <p>Open the project's Settings, find the decision, and write the new one with a reason. onplan updates the plan and opens a pull request for you to merge.</p>
    </>
  );
}
