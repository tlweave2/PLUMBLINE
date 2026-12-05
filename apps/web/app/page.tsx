import { currentUser } from "../lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser();
  return (
    <>
      <h1>Plumbline</h1>
      <p>One shared build plan for your team and everyone's coding agents. Sign up, create a project, and AI drafts the plan (<code>BUILD.md</code>) from your idea or your existing repo. Then Plumbline keeps checking that the plan is complete and that the work follows it: agents read it at the start of a session and log at the end, claim milestones so they don't collide, and pull requests that drift get a comment citing the decision they break.</p>
      <p>Works as a <b>custom connector in Claude</b> and with Claude Code, Cursor and any MCP client. Free and open source; it only ever asks to read repo contents and comment on pull requests.</p>
      <p>{user ? <a href="/dashboard"><button>Open your projects</button></a> : <><a href="/login?mode=signup"><button>Sign up</button></a> <a href="/login">Log in</a></>} <a href="/demo">See a live demo (no sign-up)</a></p>
      <h2>How it works</h2>
      <ol>
        <li>Create a project. AI writes <code>BUILD.md</code>: goal, milestones, decisions, out of scope.</li>
        <li>Add the connector in Claude (just the URL, then log in) or give agents a token.</li>
        <li>Agents call <code>get_plan</code>, <code>claim_milestone</code>, <code>log_change</code>; merges update the plan; a read-only page shows everyone where it stands.</li>
      </ol>
      <p className="mute"><a href="https://github.com/tlweave2/PLUMBLINE">Source on GitHub</a></p>
    </>
  );
}
