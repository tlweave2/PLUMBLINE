import { ItemId, Text } from "../../../../components/text";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isMember, isOwner, latestJob, loadLockedDecisions, parseDecisions } from "@onplan/server";
import { codexToml, mcpConfigs } from "@onplan/core";
import { baseUrl, getHub } from "../../../../lib/hub";
import { currentUser } from "../../../../lib/auth";
import { readOnce, shownUrl } from "../../../../lib/flash";
import { appConfigured, githubFor } from "../../../../lib/services";
import { JobStatus, Notice } from "../../../../components/notice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project settings · onplan" };

const SECTIONS: [string, string][] = [["github", "GitHub"], ["plan", "BUILD.md"], ["decisions", "Decisions"], ["advanced", "Advanced"], ["danger", "Danger zone"]];

function Head({ id, about }: { id: string; about: string }) {
  return <><h2 id={id}>{SECTIONS.find(([k]) => k === id)![1]}</h2><p className="mute">{about}</p></>;
}

export default async function Settings({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const q = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/p/${id}/settings`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const team = (await hub.teamById(id))!;
  const view = (await hub.teamView(team.slug))!;
  const base = baseUrl();
  const jar = await cookies();
  const token = readOnce("token", id, jar);
  const owner = await isOwner(hub, user.id, id);
  const job = await latestJob(hub, id);
  const active = job && (job.status === "queued" || job.status === "running") ? job : undefined;
  const busy = !!active;
  const slug = process.env.GITHUB_APP_SLUG;
  const warns = view.health.filter((f) => f.level === "warn");
  const act = (name: string) => `/api/projects/${id}/${name}`;
  let decisions: ReturnType<typeof parseDecisions> = [];
  let decisionsError = "";
  try {
    const md = await loadLockedDecisions(hub, team, githubFor(team));
    if (md) decisions = parseDecisions(md);
  } catch (e) {
    decisionsError = e instanceof Error ? e.message : String(e);
    console.error(`[settings] decisions for ${id}: ${decisionsError}`);
  }

  return (
    <>
      <p className="mute"><a href={`/p/${id}`}>← {team.name}</a></p>
      <h1>{team.name} settings</h1>
      <Notice msg={q.msg} err={q.err} />
      <JobStatus job={job} active={active} quiet={!!q.err || (!!q.msg && !q.msg.startsWith("Working:"))} />
      <nav aria-label="Settings sections"><p>{SECTIONS.filter(([k]) => k !== "danger" || owner).map(([k, name], i) => <span key={k}>{i > 0 && " · "}<a href={`#${k}`}>{name}</a></span>)}</p></nav>

      <Head id="github" about="Which repo this project follows, and which copy of the plan wins. Change it if the code moves." />
      <div className="card">
        <form method="post" action={act("repo")}><p><label>Linked repo<br /><input name="repo" defaultValue={team.repo ?? ""} placeholder="owner/name" style={{ width: "60%" }} /></label> <button className="ghost" disabled={busy}>Link repo</button></p></form>
        <p className="mute">
          PR check: {appConfigured() ? "the GitHub App is configured on this server." : "the GitHub App is not configured on this server yet (docs/DEPLOY.md)."}{" "}
          {team.installationId ? "App installed on this repo." : <>Install the App on the repo so pull requests reach onplan{slug && <>: <a href={`https://github.com/apps/${slug}/installations/new`}>install it</a></>}.</>} {view.checked} PRs checked so far.
        </p>
        <form method="post" action={act("source-setting")}>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend><b>Source of truth</b></legend>
            <label><input type="radio" name="source" value="hosted" defaultChecked={team.sourceOfTruth === "hosted"} /> the hosted copy</label>{" "}
            <label><input type="radio" name="source" value="repo" defaultChecked={team.sourceOfTruth === "repo"} /> the repo</label>{" "}
            <button className="ghost" disabled={busy}>Save source</button>
          </fieldset>
          <p className="mute">With the repo, checks read BUILD.md from the repo and saving the plan here opens a pull request.</p>
        </form>
        <form method="post" action={act("writeback-setting")}>
          <input type="hidden" name="on" value={team.writeback ? "0" : "1"} />
          <p>Send plan changes back to the repo as a pull request: <b>{team.writeback ? "on" : "off"}</b> <button className="ghost" disabled={busy}>{team.writeback ? "Turn off" : "Turn on"}</button></p>
        </form>
        {team.writeback && <form method="post" action={act("writeback")}><button disabled={busy}>Open a plan-update PR now</button></form>}
      </div>

      <Head id="plan" about="The plan as text. Edit it for small fixes; to change a decision, use the next section so the steps are checked again." />
      {warns.length > 0 && <div className="card flag"><b>Plan health: {warns.length} gap{warns.length === 1 ? "" : "s"}</b><ul>{warns.map((f) => <li key={f.code}>{f.message}</li>)}</ul></div>}
      {view.plan && warns.length === 0 && <p className="done">Plan health: no gaps found.</p>}
      {!team.planMd.trim() && <p>No plan yet. <a href={`/p/${id}`}>Make one with onplan</a>, or paste your own here.</p>}
      <form method="post" action={act("plan")} className="card">
        <p><label htmlFor="plan-md"><b>Edit BUILD.md by hand</b></label></p>
        <textarea id="plan-md" name="plan" rows={22} style={{ width: "100%", fontFamily: "ui-monospace,Menlo,monospace", fontSize: 13 }} defaultValue={team.planMd} />
        <p><button disabled={busy}>Save plan</button></p>
      </form>
      {team.planMd.trim() && <p><a href={`/p/${id}?plan=new`}>Plan this project again from an idea</a></p>}

      <Head id="decisions" about="What the plan settled, and why. Change one when it turned out wrong; onplan updates the plan and opens a pull request." />
      <div className="card">
        {decisionsError && <p style={{ color: "var(--warn)" }}>Couldn't read the decisions: {decisionsError}. Reload the page to try again.</p>}
        {!decisionsError && decisions.length === 0 && <p className="mute">No DECISIONS.md yet. It comes with a plan made here.</p>}
        {decisions.map((d) => (
          <details key={d.id}>
            <summary><ItemId id={d.id} /><Text>{d.text}</Text></summary>
            {owner ? (
              <form method="post" action={act("plan-step")}>
                <input type="hidden" name="step" value="change-decision" />
                <input type="hidden" name="decision_id" value={d.id} />
                <p><label>New decision<br /><textarea name="new_decision" rows={2} /></label></p>
                <p><label>Reason<br /><input name="why" style={{ width: "100%" }} /></label></p>
                <button disabled={busy}>Change this decision</button>
              </form>
            ) : <p className="mute">Only the project owner can change a decision.</p>}
          </details>
        ))}
      </div>

      <Head id="advanced" about="Most people never need this. Your agent works from the repo, and connectors sign you in." />
      <h3 id="token">Agent tokens</h3>
      <p className="mute">A key for scripts and tools that can't sign in, such as the onplan-mcp command line. Make a new one if you lost it or it leaked.</p>
      <div className="card">
        {token ? (
          <>
            <p className="done" data-shown={shownUrl("token", id)}>Copy this now; it is shown once.</p>
            <pre>{`claude mcp add --transport http onplan ${base}/mcp --header "Authorization: Bearer ${token}"`}</pre>
            <pre>{`ONPLAN_URL=${base} ONPLAN_TOKEN=${token} onplan-mcp push`}</pre>
          </>
        ) : <form method="post" action={act("rotate")}><button className="ghost" disabled={busy}>Create a new agent token</button> <span className="mute">The old one stops working.</span></form>}
      </div>

      <h3 id="agents">Setup files for Cursor, Copilot and Codex</h3>
      <p className="mute">Only for agents that should talk to onplan while they build and can't sign in to it.</p>
      <details className="card">
        <summary><b>Cursor, GitHub Copilot, Codex and other agents</b></summary>
        <p className="mute">Any MCP client works. Put these in the repo and replace the placeholder with your agent token. Not tested against each tool's current release; if a setting moved, the URL and the Authorization header are what matter.</p>
        {mcpConfigs({ url: `${base}/mcp`, headers: { Authorization: "Bearer <agent token>" } }).filter((c) => c.agent !== "Claude Code").map((c) => (
          <div key={c.path}><p className="mute">{c.agent}: <code>{c.path}</code></p><pre>{c.content}</pre></div>
        ))}
        <p className="mute">Codex: <code>~/.codex/config.toml</code></p>
        <pre>{codexToml({ url: `${base}/mcp` })}</pre>
        <p>To give every agent the same instructions, run <code>onplan-mcp sync-agents</code> in the repo. It makes the other agents' files from your <code>CLAUDE.md</code> or <code>AGENTS.md</code>.</p>
      </details>

      {owner && (
        <>
          <Head id="danger" about="Deleting removes the plan, log and connector access for good. Your GitHub repo is not touched." />
          <form method="post" action={act("delete")} className="card flag">
            <p><label>Type “{team.name}” to confirm<br /><input name="confirm" style={{ width: "60%" }} /></label> <button className="ghost" disabled={busy}>Delete project</button></p>
          </form>
        </>
      )}
    </>
  );
}
