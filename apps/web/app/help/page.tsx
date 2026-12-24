import { serverAiOn } from "@onplan/server";
import { baseUrl } from "../../lib/hub";

export const dynamic = "force-dynamic";
export const metadata = { title: "How onplan works" };

const STEPS: [string, string][] = [
  ["Idea", "Describe what you're building in a sentence or two. Then plan it with the AI you already have."],
  ["Check", "Your AI plays it back. Fix anything it got wrong."],
  ["Choices", "Every open question already has an answer picked. Change only what you disagree with."],
  ["Look", "See rough sketches. Say ok, or what's off."],
  ["Repo", "Get a private GitHub repo, or use one you have. An empty repo, new or one you pick, gets the plan straight away as its first commits. A repo with commits gets one pull request, and merging it locks the plan."],
  ["Build", "Open the repo in any agent and say: Read AGENTS.md and build the next milestone. Each milestone has a check that must pass."],
];

export default function Help() {
  const serverAi = serverAiOn();
  return (
    <>
      <h1>How it works</h1>
      <p>onplan turns your idea into a build plan that coding agents follow, and checks that they do.</p>
      <ol>{STEPS.map(([name, text]) => <li key={name}><b>{name}.</b> {text}</li>)}</ol>
      <p><a href="/new"><button type="button">Start a project</button></a></p>

      <h2>Questions</h2>
      <h3>Which AI writes the plan?</h3>
      <p>Yours. onplan gives your AI one step at a time, checks each answer, and says exactly what to fix when something is missing. There are two ways, and you can switch between them at any step:</p>
      <ul>
        <li><b>Connect it once.</b> Add <code>{`${baseUrl()}/mcp`}</code> as a custom connector in Claude, or in any AI that takes MCP servers. Log in, then say: Plan with onplan. It stops when a question is yours.</li>
        <li><b>Copy and paste.</b> On the project page, copy the prompt into any AI chat and paste the answer back.</li>
      </ul>
      <h3>Do I need an API key or a token?</h3>
      <p>No. The connector uses your onplan login, and your agent builds from the files in the repo. Tokens for scripts are in the project's Settings, under Advanced.</p>
      <h3>What is BUILD.md?</h3>
      <p>The plan, as one plain text file in your repo. It lists the goal, the milestones, the decisions, and what's out of scope. Your agent reads it before it works.</p>
      <h3>What is a milestone check?</h3>
      <p>A command, such as <code>npm test</code>, or a web address that proves the milestone works. The milestone is done when its check passes.</p>
      <h3>What is the Stop hook?</h3>
      <p>A small script in your repo. Your agent can't say it's done while the check fails.</p>
      <h3>What can onplan see in my GitHub?</h3>
      <p>Only the repos you install the onplan GitHub App on, plus anything public. Changes to a repo that already has commits go out as a pull request.</p>
      <h3>What does it cost?</h3>
      <p>onplan is free. {serverAi ? "On this server onplan can plan with its own AI. Every step shows what that has cost, and each project has a monthly cap." : "It runs no AI of its own, so planning uses the AI plan you already have."}</p>
      <h3>How does onplan know what my agent did?</h3>
      <p>GitHub runs the checks on your repo, and the onplan GitHub App reads the results. Finished milestones tick by themselves, and the project page shows where the code has drifted from the plan.</p>
      <h3>How do I change a decision later?</h3>
      <p>Open the project's Settings, find the decision, and write the new one with a reason. onplan updates the plan and opens a pull request for you to merge.</p>
    </>
  );
}
