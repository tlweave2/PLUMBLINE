import { ItemId, Text } from "../../../components/text";
import { NEXT_MILESTONE, buildStarted, latestAgentReports, latestJob, type Team } from "@onplan/server";
import { checkCommand, designProgress, nextWork, progress } from "@onplan/core";
import { baseUrl, getHub } from "../../../lib/hub";
import { appConfigured } from "../../../lib/services";
import { JobStatus, Notice } from "../../../components/notice";
import { Hint } from "../../../components/hint";

const WEB = () => process.env.GITHUB_WEB_URL ?? "https://github.com";

/** The project once its plan is locked: what to hand the agent, what's next, and what came back. */
export async function Build({ team, q }: { team: Team; q: { msg?: string; err?: string } }) {
  const hub = await getHub();
  const id = team.id;
  const view = (await hub.teamView(team.slug))!;
  const plan = view.plan;
  const base = baseUrl();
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
  const todo: [string, boolean][] = [
    [team.repo ? `Open ${team.repo} in any coding agent.` : "Open the project's repo in any coding agent.", started.connected],
    [`Say: ${NEXT_MILESTONE}`, started.connected],
    ["Merge its pull request when you're happy with it.", started.merged],
    ["Wait for GitHub to run the check. The milestone ticks here by itself when the check passes and PROGRESS.md shows its step as done.", false],
  ];

  return (
    <>
      <h1>{team.name}</h1>
      <Notice msg={q.msg} err={q.err} />
      <JobStatus job={job} active={active} quiet={!!q.err || !!q.msg || job?.kind.startsWith("plan-")} />
      <p className="mute">{p && `${p.done} of ${p.total} milestones done · `}{team.repo && <><a href={`${WEB()}/${team.repo}`}>{team.repo}</a> · </>}<a href={`/p/${id}/settings`}>Settings</a></p>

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
        <p>Open the repo in any agent and say:</p>
        <pre id="agent-say">{NEXT_MILESTONE}</pre>
        <p><button type="button" data-copy="agent-say">Copy what to say</button></p>
        {team.repo && <><p className="mute">Not on your computer yet?</p><pre>{`git clone ${WEB()}/${team.repo}.git`}</pre></>}
        <p className="mute">The plan is in the repo, so there's nothing to connect. {team.installationId && appConfigured() ? "Progress comes here from the checks GitHub runs on the repo." : <>Progress needs onplan's GitHub App on the repo. See <a href={`/p/${id}/settings#github`}>Settings</a>.</>}</p>
        <details><summary>Let your agent talk to onplan too</summary><p>Add this address as a custom connector or MCP server. You log in here and choose this project. Your agent can then read the plan, log what it did, report its checks and raise questions.</p><pre>{base}/mcp</pre></details>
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

      <h2>Plan check</h2>
      <div className="card">
        {planCheck ? (
          <>
            <p><b>{planCheck.repo}@{planCheck.commit.slice(0, 7)}</b></p>
            <p className="mute">{planCheck.summary}</p>
            {planCheck.findings.length > 0 && <ul>{planCheck.findings.slice(0, 10).map((f: any, i: number) => <li key={i}><code>{f.check}</code> {f.where}: {f.text}</li>)}</ul>}
          </>
        ) : <p className="mute">No plan check yet. It runs on every pull request.</p>}
      </div>
    </>
  );
}
