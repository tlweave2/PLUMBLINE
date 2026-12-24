import { ItemId, Text } from "../../../components/text";
import { cookies } from "next/headers";
import { buildStarted, latestAgentReports, latestJob, type Team } from "@onplan/server";
import { checkCommand, designProgress, isFixable, nextWork, progress } from "@onplan/core";
import { baseUrl, getHub } from "../../../lib/hub";
import { readOnce, shownUrl } from "../../../lib/flash";
import { appConfigured } from "../../../lib/services";
import { JobStatus, Notice } from "../../../components/notice";
import { Hint } from "../../../components/hint";

const KIND: Record<string, string> = { complete_milestone: "Mark milestone done", add_decision: "Record a decision", raise_question: "Raise a question", add_milestone: "Add a milestone" };
const WEB = () => process.env.GITHUB_WEB_URL ?? "https://github.com";

/** The project once its plan is locked: what to hand the agent, what's next, and what came back. */
export async function Build({ team, q }: { team: Team; q: { msg?: string; err?: string } }) {
  const hub = await getHub();
  const id = team.id;
  const view = (await hub.teamView(team.slug))!;
  const plan = view.plan;
  const base = baseUrl();
  const token = readOnce("token", id, await cookies());
  const job = await latestJob(hub, id);
  const active = job && (job.status === "queued" || job.status === "running") ? job : undefined;
  const busy = !!active;
  const p = plan ? progress(plan) : undefined;
  const work = plan ? nextWork(plan) : undefined;
  const design = plan ? designProgress(plan) : [];
  const reports = await latestAgentReports(hub, id);
  const started = await buildStarted(hub, id);
  const anyPassed = !!plan?.milestones.some((m) => m.done || m.checkPassed);
  const planCheck = await hub.latestPlanCheck(id);
  const agentChecked = !!(await hub.latestAgentCheck(id));
  const agent = await hub.agentFilesSummary(id);
  const findings = [...agent.findings.filter((f) => f.level === "block"), ...agent.findings.filter((f) => f.level === "warn")];
  const blocks = agent.findings.filter((f) => f.level === "block").length;
  const races = await hub.recentRaceResults(id);
  const steps = [...new Set(races.map((r) => String(r.step)))];
  const folder = team.repo?.split("/")[1];
  const command = [
    ...(team.repo ? [`git clone ${WEB()}/${team.repo}.git`, `cd ${folder}`] : []),
    `claude mcp add --transport http onplan ${base}/mcp --header "Authorization: Bearer ${token ?? "<agent token>"}"`,
    "claude",
  ].join("\n");
  const todo: [string, boolean][] = [
    ["Copy the command.", started.connected],
    ["Run it in a terminal in an empty folder.", started.connected],
    ["Tell the agent: Get the plan and build the next milestone.", started.claimed],
    ["Wait for the check to pass; the milestone ticks here by itself.", false],
  ];

  return (
    <>
      <h1>{team.name}</h1>
      <Notice msg={q.msg} err={q.err} />
      <JobStatus job={job} active={active} quiet={!!q.err || !!q.msg || job?.kind.startsWith("plan-")} />
      <p className="mute">{p && `${p.done} of ${p.total} milestones done · `}{team.repo && <><a href={`${WEB()}/${team.repo}`}>{team.repo}</a> · </>}<a href={`/t/${team.slug}`}>public read-only page</a> · <a href={`/p/${id}/settings`}>Settings</a></p>

      {!anyPassed && (
        <section className="card" aria-label="Your first build">
          <h2 style={{ marginTop: 0 }}>Your first build</h2>
          <ol>{todo.map(([text, done]) => <li key={text} className={done ? "done" : undefined}>{text}{done && " ✓"}{done && <span className="sr"> (done)</span>}</li>)}</ol>
          {started.reported && <p className="mute">The first check result is in, and it didn't pass yet. See Milestones below.</p>}
        </section>
      )}
      <Hint step="build" />

      <h2>Hand it to your agent</h2>
      <div className="card">
        <p><b>Claude Code</b></p>
        <pre id="agent-command">{command}</pre>
        <p><button type="button" data-copy="agent-command">Copy the command</button></p>
        {token
          ? <p className="done" data-shown={shownUrl("token", id)}>Copy this now. The agent token in it is shown once.</p>
          : <form method="post" action={`/api/projects/${id}/rotate`}><input type="hidden" name="to" value="build" /><p className="mute">Put your agent token in place of <code>&lt;agent token&gt;</code>. It was shown once, when it was made. Lost it? <button className="ghost" disabled={busy}>Create a new agent token</button> The old one stops working.</p></form>}
        {!team.secretSetAt && !planCheck && team.repo && <p>So the repo's checks report here, add the same token as an Actions secret named <code>ONPLAN_TOKEN</code>. <a href={`${WEB()}/${team.repo}/settings/secrets/actions/new`} target="_blank" rel="noreferrer">Add the secret on GitHub</a></p>}
        <p><b>claude.ai or Claude Desktop</b></p>
        <pre>{base}/mcp</pre>
        <p className="mute">Add it under Settings, Connectors, Add custom connector. You log in here and choose this project; no token needed. Other agents are in <a href={`/p/${id}/settings#agents`}>Settings</a>.</p>
      </div>

      <h2>Next milestone</h2>
      {work ? (
        <div className="card">
          <h3>{work.milestone.id} {work.milestone.title}</h3>
          {work.milestone.doneWhen && <p>Done when {work.milestone.doneWhen}</p>}
          <p>Check: {work.check ? <code>{work.check}</code> : "none set"}</p>
          {work.decisions.length > 0 && <><p>Decisions it depends on:</p><ul>{work.decisions.map((d) => <li key={d.id}><ItemId id={d.id} /><Text>{d.text}</Text></li>)}</ul></>}
        </div>
      ) : <p className="done">Every milestone is done.</p>}

      {plan && plan.milestones.length > 0 && (
        <>
          <h2>Milestones</h2>
          <div className="card">
            <ul>
              {plan.milestones.map((m) => {
                const said = reports[m.id];
                return (
                  <li key={m.id}>
                    <b>{m.id}</b> {m.title} <span className={m.done ? "done" : "mute"}>{m.done ? "done" : "open"}</span>
                    {m.check && <> · check: <code>{checkCommand(m.check)}</code></>}{" · "}
                    <span className="mute">{m.checkPassed === undefined ? "not run yet" : `last result: ${m.checkPassed ? "pass" : "fail"}${m.checkAt ? ` (${m.checkAt})` : ""}`}</span>
                    {said && <> · <span className="mute">{`agent says ${said.passed ? "pass" : "fail"} (${said.at.slice(0, 10)})`}</span></>}
                    {m.checkPassed === false && m.checkOutput && <pre>{m.checkOutput}</pre>}
                    {said?.passed === false && said.outputTail && <pre>{said.outputTail}</pre>}
                  </li>
                );
              })}
            </ul>
            <form method="post" action={`/api/projects/${id}/url-checks`}><button className="ghost" disabled={busy}>Run URL checks</button></form>
          </div>
        </>
      )}
      {design.length > 0 && <details className="card"><summary>Design: {design.filter((d) => d.built).length} of {design.length} items built</summary><ul>{design.map((d) => <li key={d.id}><ItemId id={d.id} /><Text>{d.text}</Text> <span className={d.built ? "done" : "mute"}>{d.built ? "built" : "not built"}</span></li>)}</ul></details>}
      {plan && design.length === 0 && <p style={{ color: "var(--warn)" }}>This plan has no Design section yet. Add a <code>## Design</code> section with numbered <code>S1</code>, <code>S2</code>... items in <a href={`/p/${id}/settings#plan`}>Settings</a> so checks can follow it.</p>}

      <h2>Drift</h2>
      <div className="card">
        {planCheck ? (
          <>
            <p><b>Plan check ({planCheck.repo}@{planCheck.commit.slice(0, 7)})</b></p>
            <p className="mute">{planCheck.summary}</p>
            {planCheck.findings.length > 0 && <ul>{planCheck.findings.slice(0, 10).map((f: any, i: number) => <li key={i}><code>{f.check}</code> {f.where}: {f.text}</li>)}</ul>}
          </>
        ) : <p className="mute">No plan check yet. It runs on every pull request and on main.</p>}
        <h3>Agent files</h3>
        {!agentChecked ? <p className="mute">Not checked yet. The check runs when the onplan GitHub App sees a push to the linked repo.</p> : blocks ? <p><b>Not ready: {blocks} blocking problem{blocks === 1 ? "" : "s"}</b></p> : <p className="done">Ready for agents</p>}
        {findings.length > 0 && <ul>{findings.slice(0, 20).map((f, i) => <li key={i} className={f.level === "block" ? undefined : "mute"}><code>{f.code}</code> {f.message}</li>)}</ul>}
        {findings.length > 20 && <p className="mute">and {findings.length - 20} more</p>}
        {findings.some(isFixable) && (team.installationId && appConfigured()
          ? <form method="post" action={`/api/projects/${id}/propose-fix`}><p><button disabled={busy}>Propose fix</button> <span className="mute">Opens one pull request with the automatic fixes.</span></p></form>
          : <p className="mute">Needs Contents: write on the GitHub App</p>)}
      </div>

      <h2>Proposed plan changes</h2>
      {view.proposals.length > 0 ? view.proposals.map((pr) => (
        <div className="card" key={pr.id}>
          <b>{KIND[pr.kind]}</b> <span className="tag">{pr.source}</span>
          <div>{pr.payload.milestone ?? pr.payload.text ?? pr.payload.title}</div>
          <div className="mute">{pr.reason}</div>
          <form method="post" action={`/api/projects/${id}/apply`} style={{ display: "inline" }}><input type="hidden" name="proposal" value={pr.id} /><button disabled={busy}>Apply</button></form>{" "}
          <form method="post" action={`/api/projects/${id}/dismiss`} style={{ display: "inline" }}><input type="hidden" name="proposal" value={pr.id} /><button className="ghost" disabled={busy}>Dismiss</button></form>
        </div>
      )) : <p className="mute">None. After a merge, onplan logs the pull request and suggests updates here. Nothing changes until you press Apply.</p>}

      <h2>Who has what</h2>
      {view.claims.length ? <ul>{view.claims.map((c) => <li key={c.milestone}><b>{c.milestone}</b>: {c.claimant} <span className="mute">since {c.claimedAt.slice(0, 16).replace("T", " ")}</span></li>)}</ul> : <p className="mute">No milestone is claimed right now.</p>}

      {races.length > 0 && (
        <details className="card">
          <summary>Scoreboard</summary>
          {steps.map((step) => (
            <div key={step}>
              <p className="mute">Step {step}</p>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>{["Agent", "Check", "Time", "Cost", "Files", "Lines"].map((h) => <th key={h} align="left">{h}</th>)}</tr></thead>
                  <tbody>
                    {races.filter((r) => String(r.step) === step).map((r, i) => (
                      <tr key={i}>
                        <td>{r.agent} <span className="mute">{r.branch}</span></td>
                        <td>{r.timedOut ? "timeout" : r.passed ? "pass" : "fail"}</td>
                        <td>{r.seconds}s</td>
                        <td>{r.costUsd !== null ? `$${r.costUsd.toFixed(4)}` : r.inputTokens !== null || r.outputTokens !== null ? `${r.inputTokens ?? 0}/${r.outputTokens ?? 0} tok` : "—"}</td>
                        <td>{r.files.length}</td>
                        <td>+{r.added}/-{r.removed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </details>
      )}
    </>
  );
}
