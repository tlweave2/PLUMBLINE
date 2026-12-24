import { ItemId, Text } from "../../../../components/text";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { budgetUsd, isMember, isOwner, latestJob, listMembers, loadLockedDecisions, parseDecisions, spentThisMonth } from "@onplan/server";
import { codexToml, mcpConfigs } from "@onplan/core";
import { baseUrl, getHub } from "../../../../lib/hub";
import { currentUser } from "../../../../lib/auth";
import { readOnce, shownUrl } from "../../../../lib/flash";
import { appConfigured, getLlm, githubFor } from "../../../../lib/services";
import { JobStatus, Notice } from "../../../../components/notice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Project settings · onplan" };

const SECTIONS: [string, string][] = [["people", "People"], ["digest", "Daily digest"], ["github", "GitHub"], ["deploy", "Deploy source"], ["plan", "BUILD.md"], ["decisions", "Decisions"], ["review", "Missing from the plan"], ["advanced", "Advanced"], ["danger", "Danger zone"]];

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
  const [token, invite, coolifyHook] = [readOnce("token", id, jar), readOnce("invite", id, jar), readOnce("hook", id, jar)];
  const serverAi = !!getLlm();
  const owner = await isOwner(hub, user.id, id);
  const members = await listMembers(hub, id);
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
      <nav aria-label="Settings sections"><p>{SECTIONS.filter(([k]) => (k !== "danger" || owner) && (k !== "review" || serverAi)).map(([k, name], i) => <span key={k}>{i > 0 && " · "}<a href={`#${k}`}>{name}</a></span>)}</p></nav>
      {serverAi && <p className="mute">AI spend this month: {`$${(await spentThisMonth(hub, id)).toFixed(2)} of $${budgetUsd().toFixed(2)}`}</p>}

      <Head id="people" about="Who can see and change this project. Invite someone when they start working on it with you." />
      <div className="card">
        <ul>{members.map((m) => (
          <li key={m.userId}>{m.email} <span className="tag">{m.role}</span>{owner && m.role !== "owner" && <form method="post" action={act("remove-member")} style={{ display: "inline" }}><input type="hidden" name="user" value={m.userId} /> <button className="ghost" disabled={busy}>Remove</button></form>}</li>
        ))}</ul>
        {!owner ? <p className="mute">Only the owner can invite people.</p>
          : invite ? <><p className="done" data-shown={shownUrl("invite", id)}>Send this link to your teammate (works once, expires in 7 days):</p><pre>{`${base}/invite/${invite}`}</pre></>
          : <form method="post" action={act("invite")}><button className="ghost" disabled={busy}>Invite a teammate</button></form>}
        <p className="mute">Anyone with the link can read the <a href={`/t/${team.slug}`}>public read-only page</a> and the <a href={`/t/${team.slug}/feed.xml`}>activity feed</a> (Atom).</p>
      </div>

      <Head id="digest" about="A short note of what moved, what drifted and who is waiting. Turn it on if people don't look here every day." />
      <form method="post" action={act("digest-setting")} className="card">
        <p><label>Slack incoming-webhook URL<br /><input name="slack" placeholder={team.digestSlack ? "Set. Paste a new URL to change it" : "https://hooks.slack.com/services/…"} style={{ width: "100%" }} /></label> {team.digestSlack && <label><input type="checkbox" name="clear_slack" value="1" /> remove it</label>}</p>
        <p><label><input type="checkbox" name="email" value="1" defaultChecked={team.digestEmail} /> Email it to everyone on the project {process.env.RESEND_API_KEY && process.env.DIGEST_FROM ? "" : "(this server has no email sender set up, so this does nothing yet)"}</label></p>
        <p><button className="ghost" disabled={busy}>Save digest</button></p>
      </form>
      {(team.digestSlack || team.digestEmail) && <form method="post" action={act("digest-test")}><p><button className="ghost" disabled={busy}>Send one now to test</button> <span className="mute">{team.lastDigestAt ? `Last sent ${team.lastDigestAt}.` : "Not sent yet."}</span></p></form>}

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

      <Head id="deploy" about="Where the project runs, so Mission control can show which commit is live. Set it once the project is deployed." />
      <form method="post" action={act("deploy-setting")} className="card">
        <p><label>Deploy source<br /><select name="kind" defaultValue={team.deployKind}><option value="none">none</option><option value="coolify">Coolify</option><option value="github">GitHub Deployments</option></select></label></p>
        <p><label>Coolify URL<br /><input name="coolify_url" defaultValue={team.coolifyUrl ?? ""} placeholder="https://coolify.example.com" /></label></p>
        <p><label>Coolify API token<br /><input name="coolify_token" type="password" placeholder={team.coolifyTokenEnc ? "token set (leave empty to keep)" : "read token"} /></label></p>
        <p><label>Coolify application UUID<br /><input name="coolify_app_uuid" defaultValue={team.coolifyAppUuid ?? ""} /></label></p>
        <p><button className="ghost" disabled={busy}>Save deploy settings</button></p>
        {coolifyHook && <p className="done" data-shown={shownUrl("hook", id)}>Coolify notification URL (shown once): <code>{`${base}/api/coolify/${coolifyHook}`}</code></p>}
      </form>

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

      {serverAi && (
        <>
          <Head id="review" about="The AI looks for milestones, decisions and questions the plan lacks. Use it before a big push, or when the plan feels thin." />
          <form method="post" action={act("review")}><p><button className="ghost" disabled={busy || !team.planMd.trim()}>Ask AI what the plan is missing</button> <span className="mute">What it finds shows on the project page. You decide what to apply.</span></p></form>
        </>
      )}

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
          <Head id="danger" about="Deleting removes the plan, log, claims, members and connector access for good. Your GitHub repo is not touched." />
          <form method="post" action={act("delete")} className="card flag">
            <p><label>Type “{team.name}” to confirm<br /><input name="confirm" style={{ width: "60%" }} /></label> <button className="ghost" disabled={busy}>Delete project</button></p>
          </form>
        </>
      )}
    </>
  );
}
