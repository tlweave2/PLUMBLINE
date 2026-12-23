import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isMember, isOwner, listMembers, loadDesignDraft, latestJob, jobLabel, spentThisMonth, budgetUsd, loadPlanSession, latestAgentReports } from "@onplan/server";
import { codexToml, designProgress, isFixable, mcpConfigs, progress } from "@onplan/core";
import { getHub, baseUrl } from "../../../lib/hub";
import { currentUser } from "../../../lib/auth";
import { appConfigured, getLlm } from "../../../lib/services";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { complete_milestone: "Mark milestone done", add_decision: "Record a decision", raise_question: "Raise a question", add_milestone: "Add a milestone" };

export default async function Manage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const q = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/dashboard/${id}`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const team = (await hub.teamById(id))!;
  const view = (await hub.teamView(team.slug))!;
  const base = baseUrl();
  const flash = (await cookies()).get("plm_flash")?.value;
  const token = flash ? decodeURIComponent(flash) : undefined;
  const inviteTok = (await cookies()).get("plm_invite")?.value;
  const coolifyHook = (await cookies()).get("plm_coolify_hook")?.value;
  const owner = await isOwner(hub, user.id, id);
  const members = await listMembers(hub, id);
  const slug = process.env.GITHUB_APP_SLUG;
  const plan = view.plan;
  const p = plan ? progress(plan) : undefined;
  const ai = !!getLlm();
  const warns = view.health.filter((f) => f.level === "warn");
  const agent = await hub.agentFilesSummary(team.id);
  const planCheck = await hub.latestPlanCheck(team.id);
  const planSession = await loadPlanSession(hub, team.id);
  const agentReports = await latestAgentReports(hub, team.id);
  const blockFindings = agent.findings.filter((f) => f.level === "block");
  const warnFindings = agent.findings.filter((f) => f.level === "warn");
  const moreFindings = Math.max(0, blockFindings.length - 10) + Math.max(0, warnFindings.length - 10);
  const fixable = agent.findings.some(isFixable);
  const races = await hub.recentRaceResults(team.id);
  const raceByStep = new Map<string, typeof races>();
  for (const r of races) raceByStep.set(String(r.step), [...(raceByStep.get(String(r.step)) ?? []), r]);
  const designDraft = await loadDesignDraft(hub, team.id);
  const design = plan ? designProgress(plan) : [];
  const job = await latestJob(hub, team.id);
  const active = job && (job.status === "queued" || job.status === "running") ? job : undefined;
  const busy = !!active;
  const spent = await spentThisMonth(hub, team.id);
  const budget = budgetUsd();

  return (
    <>
      <p className="mute"><a href="/dashboard">← Projects</a></p>
      <h1>{team.name}</h1>
      {active && <meta httpEquiv="refresh" content="5" />}
      {q.msg && <p className="done">{q.msg}</p>}
      {q.err && <p style={{ color: "var(--warn)" }}>{q.err}</p>}
      {active && <p className="card"><b>Working: {jobLabel(active)}. This page refreshes by itself.</b></p>}
      {job && !active && job.message && <p className={job.status === "failed" ? "card flag" : "done"}>{job.status === "failed" ? `Error: ${job.message}` : job.message}</p>}
      <p className="mute">AI spend this month: {"$" + spent.toFixed(2)} of {"$" + budget.toFixed(2)}</p>
      {p && <p className="mute">{p.done} of {p.total} milestones done · <a href={`/t/${team.slug}`}>public read-only page</a></p>}
      <p><a href={`/dashboard/${id}/plan`}><b>Plan with onplan</b></a> <span className="mute">— intake, AI draft, open choices, check and lock</span></p>

      <h2>1 · Connect Claude</h2>
      <div className="card">
        <p><b>Claude custom connector</b> (claude.ai or Claude Desktop → Settings → Connectors → Add custom connector):</p>
        <pre>{base}/mcp</pre>
        <p className="mute">Claude will ask you to log in here and choose this project. No token to paste. Full steps: docs/CONNECTOR.md.</p>
        <p><b>Claude Code or other agents</b> (token):</p>
        {token ? (
          <>
            <p className="done">Copy this now; it is shown once.</p>
            <pre>{`claude mcp add --transport http onplan ${base}/mcp --header "Authorization: Bearer ${token}"`}</pre>
            <pre>{`ONPLAN_URL=${base} ONPLAN_TOKEN=${token} onplan-mcp push`}</pre>
          </>
        ) : (
          <form method="post" action={`/api/projects/${id}/rotate`}><p className="mute">The agent token is shown once. Need a new one? (the old one stops working)</p><button className="ghost" disabled={busy}>Create a new agent token</button></form>
        )}
      </div>

      <details className="card">
        <summary><b>Cursor, GitHub Copilot, Codex and other agents</b></summary>
        <p className="mute">Any MCP client works. Put these in the repo (replace the placeholder with your agent token). Not tested against each tool's current release; if a setting moved, the URL and the Authorization header are what matter.</p>
        {mcpConfigs({ url: `${base}/mcp`, headers: { Authorization: "Bearer <agent token>" } }).filter((c) => c.agent !== "Claude Code").map((c) => (
          <div key={c.path}><p className="mute">{c.agent}: <code>{c.path}</code></p><pre>{c.content}</pre></div>
        ))}
        <p className="mute">Codex: <code>~/.codex/config.toml</code></p>
        <pre>{codexToml({ url: `${base}/mcp` })}</pre>
        <p>Then give every agent the same instructions under its own file name. In the repo run <code>onplan-mcp sync-agents</code>: whichever of <code>CLAUDE.md</code> or <code>AGENTS.md</code> you already have is the source, and the other, Copilot's <code>.github/copilot-instructions.md</code> and Cursor's <code>.cursor/rules/onplan.mdc</code> are generated from it.</p>
      </details>

      <h2>2 · The plan</h2>
      {warns.length > 0 && (
        <div className="card flag"><b>Plan health: {warns.length} gap{warns.length === 1 ? "" : "s"}</b><ul>{warns.map((f) => <li key={f.code}>{f.message}</li>)}</ul></div>
      )}
      {plan && warns.length === 0 && <p className="done">Plan health: no gaps found.</p>}
      <div className="card">
        <h3>Agent files</h3>
        {blockFindings.length ? <p><b>Not ready: {blockFindings.length} blocking problem{blockFindings.length === 1 ? "" : "s"}</b></p> : <p className="done">Ready for agents</p>}
        {blockFindings.slice(0, 10).map((f, i) => <div key={`b${i}`}>- <code>{f.code}</code> {f.message}</div>)}
        {warnFindings.slice(0, 10).map((f, i) => <div key={`w${i}`} className="mute">- <code>{f.code}</code> {f.message}</div>)}
        {moreFindings > 0 && <p className="mute">and {moreFindings} more</p>}
        {!planCheck && team.repo && (
          <div style={{ marginTop: 10 }}>
            <b>Add the ONPLAN_TOKEN secret to the repo</b>
            <p className="mute">In <a href={`${process.env.GITHUB_WEB_URL ?? "https://github.com"}/${team.repo}/settings/secrets/actions`} target="_blank" rel="noreferrer">{team.repo} → Settings → Secrets and variables → Actions</a>, add a repository secret named <code>ONPLAN_TOKEN</code> with this project's agent token. This step disappears once the first plan-check report arrives.</p>
          </div>
        )}
        {planCheck && (
          <div style={{ marginTop: 10 }}>
            <b>Plan check ({planCheck.repo}@{planCheck.commit.slice(0, 7)})</b>
            <p className="mute">{planCheck.summary}</p>
            {planCheck.findings.length > 0 && <ul>{planCheck.findings.slice(0, 10).map((f: any, i: number) => <li key={i}><code>{f.check}</code> {f.where}: {f.text}</li>)}</ul>}
          </div>
        )}
        {fixable && (team.installationId && appConfigured()
          ? <form method="post" action={`/api/projects/${id}/propose-fix`}><p><button disabled={busy}>Propose fix</button> <span className="mute">Opens one pull request with the automatic fixes.</span></p></form>
          : <p className="mute">Needs Contents: write on the GitHub App</p>)}
      </div>
      {plan && design.length > 0 && (
        <div className="card">
          <h3>Design</h3>
          <ul>{design.map((d) => <li key={d.id}><b>{d.id}</b> {d.text} <span className={d.built ? "done" : "mute"}>{d.built ? "built" : "not built"}</span></li>)}</ul>
        </div>
      )}
      {plan && design.length === 0 && <p className="mute" style={{ color: "var(--warn)" }}>This plan has no Design section yet. Add a <code>## Design</code> section with numbered <code>S1</code>, <code>S2</code>... items so checks can follow it.</p>}
      {plan && plan.milestones.length > 0 && (
        <div className="card">
          <h3>Milestones</h3>
          <ul>
            {plan.milestones.map((m) => (
              <li key={m.id}>
                <b>{m.id}</b> {m.title} <span className={m.done ? "done" : "mute"}>{m.done ? "done" : "open"}</span>
                {m.check && <> · check: <code>{m.check}</code></>}
                {" · "}
                <span className="mute">{m.checkPassed === undefined ? "not run yet" : `last result: ${m.checkPassed ? "pass" : "fail"}${m.checkAt ? ` (${m.checkAt})` : ""}`}</span>
                {agentReports[m.id] && <> · <span className="mute">{`agent says ${agentReports[m.id].passed ? "pass" : "fail"} (${agentReports[m.id].at.slice(0, 10)})`}</span></>}
                {m.checkPassed === false && m.checkOutput && <pre>{m.checkOutput}</pre>}
                {agentReports[m.id]?.passed === false && agentReports[m.id].outputTail && <pre>{agentReports[m.id].outputTail}</pre>}
              </li>
            ))}
          </ul>
          <form method="post" action={`/api/projects/${id}/url-checks`}><button className="ghost" disabled={busy}>Run URL checks</button></form>
        </div>
      )}
      {designDraft && designDraft.status !== "approved" && (
        <div className="card">
          <h3>Design draft</h3>
          <ol>{designDraft.design.map((d) => <li key={d.id}><b>{d.id}</b> {d.text}</li>)}</ol>
          {designDraft.questions.length > 0 && (
            <form method="post" action={`/api/projects/${id}/design-answer`}>
              <p><b>Unclear points to answer before milestones are made:</b></p>
              <ul>{designDraft.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
              <p><textarea name="answers" rows={4} placeholder="Answer each question here" style={{ width: "100%" }} /></p>
              <button disabled={busy}>Send answers</button>
            </form>
          )}
          {designDraft.status === "awaiting_approval" && (
            <form method="post" action={`/api/projects/${id}/design-approve`}>
              <p className="mute">Milestones are not written until you approve this Design.</p>
              <button disabled={busy}>Approve Design and write milestones</button>
            </form>
          )}
        </div>
      )}
      {planSession && !team.planMd.trim() ? (
        <div className="card">
          <b>Finish the plan workflow</b>
          <p className="mute">This project has a plan in progress. Finish the plan workflow and lock it to write BUILD.md.</p>
          <p><a href={`/dashboard/${id}/plan`}>Open the plan workflow</a></p>
        </div>
      ) : (
        <form method="post" action={`/api/projects/${id}/generate`} className="card">
          <p><b>{team.planMd.trim() ? "Redraft the Design with AI" : "Draft the Design with AI"}</b> {!ai && <span className="mute">(needs ANTHROPIC_API_KEY on this server)</span>}</p>
          <p><textarea name="description" rows={3} placeholder="What are you building, and for whom?" style={{ width: "100%" }} /></p>
          <p>
            <label><input type="checkbox" name="from_repo" value="1" defaultChecked={!!team.repo} /> Read the linked repo ({team.repo ?? "none linked"})</label>
            {team.planMd.trim() && <><br /><label><input type="checkbox" name="overwrite" value="1" /> Replace the existing plan</label></>}
          </p>
          <button disabled={busy || !ai}>Generate</button>
        </form>
      )}
      <form method="post" action={`/api/projects/${id}/plan`} className="card">
        <p><b>BUILD.md</b> <span className="mute">Edit freely. Agents see changes right away.</span></p>
        <textarea name="plan" rows={22} style={{ width: "100%", fontFamily: "ui-monospace,Menlo,monospace", fontSize: 13 }} defaultValue={team.planMd} />
        <p><button disabled={busy}>Save plan</button></p>
      </form>

      {races.length > 0 && (
        <div className="card">
          <h3>Scoreboard</h3>
          {[...raceByStep.entries()].map(([step, list]) => (
            <div key={step}>
              <p className="mute">Step {step}</p>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th align="left">Agent</th><th align="left">Check</th><th align="left">Time</th><th align="left">Cost</th><th align="left">Files</th><th align="left">Lines</th></tr></thead>
                <tbody>
                  {list.map((r, i) => (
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
          ))}
        </div>
      )}

      <h2>3 · Keeping up</h2>
      <form method="post" action={`/api/projects/${id}/review`}>
        <p><button className="ghost" disabled={busy || !ai || !team.planMd.trim()}>Ask AI what the plan is missing</button> <span className="mute">Proposes milestones, decisions and questions it thinks are missing. You decide what to apply.</span></p>
      </form>
      {view.proposals.length > 0 ? view.proposals.map((pr) => (
        <div className="card" key={pr.id}>
          <b>{KIND[pr.kind]}</b> <span className="tag">{pr.source}</span>
          <div>{pr.payload.milestone ?? pr.payload.text ?? pr.payload.title}</div>
          <div className="mute">{pr.reason}</div>
          <form method="post" action={`/api/projects/${id}/apply`} style={{ display: "inline" }}><input type="hidden" name="proposal" value={pr.id} /><button disabled={busy}>Apply</button></form>{" "}
          <form method="post" action={`/api/projects/${id}/dismiss`} style={{ display: "inline" }}><input type="hidden" name="proposal" value={pr.id} /><button className="ghost" disabled={busy}>Dismiss</button></form>
        </div>
      )) : <p className="mute">No proposed plan changes. After a merge, onplan logs the PR and suggests updates here; nothing changes until you click Apply.</p>}
      <p><b>Who has what</b></p>
      {view.claims.length ? <ul>{view.claims.map((c) => <li key={c.milestone}><b>{c.milestone}</b> — {c.claimant} <span className="mute">since {c.claimedAt.slice(0, 16).replace("T", " ")}</span></li>)}</ul> : <p className="mute">No milestone is claimed right now.</p>}

      <h2>4 · People</h2>
      <div className="card">
        <ul>{members.map((mem) => (
          <li key={mem.userId}>{mem.email} <span className="tag">{mem.role}</span>{owner && mem.role !== "owner" && (
            <form method="post" action={`/api/projects/${id}/remove-member`} style={{ display: "inline" }}><input type="hidden" name="user" value={mem.userId} /> <button className="ghost" disabled={busy}>Remove</button></form>
          )}</li>
        ))}</ul>
        {owner ? (
          inviteTok ? (
            <><p className="done">Send this link to your teammate (works once, expires in 7 days):</p><pre>{`${base}/invite/${decodeURIComponent(inviteTok)}`}</pre></>
          ) : (
            <form method="post" action={`/api/projects/${id}/invite`}><button className="ghost" disabled={busy}>Invite a teammate</button></form>
          )
        ) : <p className="mute">Only the owner can invite people.</p>}
        <p className="mute">Everyone sees the same plan, claims and agent log. Follow along without logging in: <a href={`/t/${team.slug}/feed.xml`}>activity feed</a> (Atom).</p>
      </div>

      <h2>5 · Daily digest</h2>
      <form method="post" action={`/api/projects/${id}/digest-setting`} className="card">
        <p className="mute">A short note of what moved, what drifted and who is waiting. Sent about once a day, only when there is something to say.</p>
        <p><input name="slack" placeholder={team.digestSlack ? "Slack webhook set (paste a new URL to change, or clear it)" : "Slack incoming-webhook URL (https://hooks.slack.com/services/…)"} style={{ width: "100%" }} /> {team.digestSlack && <label><input type="checkbox" name="clear_slack" value="1" /> remove it</label>}</p>
        <p><label><input type="checkbox" name="email" value="1" defaultChecked={team.digestEmail} /> Email it to everyone on the project {process.env.RESEND_API_KEY && process.env.DIGEST_FROM ? "" : "(this server has no email sender set up, so this does nothing yet)"}</label></p>
        <p><button className="ghost" disabled={busy}>Save</button></p>
      </form>
      {(team.digestSlack || team.digestEmail) && (
        <form method="post" action={`/api/projects/${id}/digest-test`}><p><button className="ghost" disabled={busy}>Send one now to test</button> <span className="mute">{team.lastDigestAt ? `Last sent ${team.lastDigestAt}.` : "Not sent yet."}</span></p></form>
      )}

      <h2>6 · GitHub</h2>
      <div className="card">
        <form method="post" action={`/api/projects/${id}/repo`}>
          <p><input name="repo" defaultValue={team.repo ?? ""} placeholder="owner/name" style={{ width: "60%" }} /> <button className="ghost" disabled={busy}>Link repo</button></p>
        </form>
        <p className="mute">
          PR check: {appConfigured() ? "the GitHub App is configured on this server." : "the GitHub App is not configured on this server yet (docs/DEPLOY.md)."}{" "}
          {team.installationId ? "App installed on this repo." : <>Install the App on the repo so PRs reach onplan{slug ? <> — <a href={`https://github.com/apps/${slug}/installations/new`}>install it</a></> : ""}.</>} {view.checked} PRs checked so far.
        </p>
        <form method="post" action={`/api/projects/${id}/source-setting`}>
          <p><b>Source of truth:</b>{" "}
            <label><input type="radio" name="source" value="hosted" defaultChecked={team.sourceOfTruth === "hosted"} /> the hosted copy</label>{" "}
            <label><input type="radio" name="source" value="repo" defaultChecked={team.sourceOfTruth === "repo"} /> the repo</label>{" "}
            <button className="ghost" disabled={busy}>Save</button>
          </p>
          <p className="mute">New projects default to the repo: PR checks read BUILD.md from the repo and saving the plan opens a pull request when the App has Contents: write.</p>
        </form>
        <form method="post" action={`/api/projects/${id}/writeback-setting`}>
          <input type="hidden" name="on" value={team.writeback ? "0" : "1"} />
          <p>Write the plan back to the repo as a pull request: <b>{team.writeback ? "on" : "off"}</b> <button className="ghost" disabled={busy}>{team.writeback ? "Turn off" : "Turn on"}</button></p>
          <p className="mute">Off by default. Needs the App to have Contents: write; onplan never pushes to your main branch, it opens a PR.</p>
        </form>
        {team.writeback && <form method="post" action={`/api/projects/${id}/writeback`}><button disabled={busy}>Open a plan-update PR now</button></form>}
        <form method="post" action={`/api/projects/${id}/deploy-setting`}>
          <p><b>Deploy source:</b>{" "}
            <select name="kind" defaultValue={team.deployKind}>
              <option value="none">none</option>
              <option value="coolify">Coolify</option>
              <option value="github">GitHub Deployments</option>
            </select>
          </p>
          <p><label>Coolify URL <input name="coolify_url" defaultValue={team.coolifyUrl ?? ""} placeholder="https://coolify.example.com" /></label></p>
          <p><label>Coolify API token <input name="coolify_token" type="password" placeholder={team.coolifyTokenEnc ? "token set (leave empty to keep)" : "read token"} /></label></p>
          <p><label>Coolify application UUID <input name="coolify_app_uuid" defaultValue={team.coolifyAppUuid ?? ""} /></label></p>
          <p><button className="ghost" disabled={busy}>Save deploy settings</button></p>
        </form>
        {coolifyHook && <p className="done">Coolify notification URL (shown once): <code>{`${base}/api/coolify/${decodeURIComponent(coolifyHook)}`}</code></p>}
      </div>

      {owner && (
        <>
          <h2>Danger zone</h2>
          <form method="post" action={`/api/projects/${id}/delete`} className="card flag">
            <p>Deleting removes the plan, log, claims, members and connector access for good.</p>
            <p><input name="confirm" placeholder={`Type “${team.name}” to confirm`} style={{ width: "60%" }} /> <button className="ghost" disabled={busy}>Delete project</button></p>
          </form>
        </>
      )}
    </>
  );
}