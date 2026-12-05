import CreateTeam from "./create-team";

export default function Home() {
  return (
    <>
      <h1>Plumbline</h1>
      <p>One shared build plan for your team and everyone's coding agents. Agents read <code>BUILD.md</code> at the start of a session and log back at the end; a check on every pull request flags work that drifts from it; and this page shows anyone, teacher or client included, where the build stands.</p>
      <p>Free, open source, and it only ever asks to read repo contents and comment on pull requests.</p>
      <h2>Start a team</h2>
      <CreateTeam />
      <h2>How it works</h2>
      <ol>
        <li>Create a team here. You get a read-only page link and one agent token.</li>
        <li>Run <code>plumbline-mcp init</code> in your repo, then <code>plumbline-mcp push</code>.</li>
        <li>Add the MCP server to each teammate's agent (the command is shown after you create the team).</li>
      </ol>
      <p className="mute"><a href="https://github.com/tlweave2/PLUMBLINE">Source on GitHub</a></p>
    </>
  );
}
