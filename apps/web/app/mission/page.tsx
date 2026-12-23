import { redirect } from "next/navigation";
import { buildMissionRows, type MissionRow } from "@onplan/server";
import { getHub } from "../../lib/hub";
import { currentUser, sessionSecret } from "../../lib/auth";
import { appConfigured, githubFor } from "../../lib/services";
import { Notice } from "../../components/notice";

export const dynamic = "force-dynamic";

function status(r: MissionRow) {
  if (!r.repo) return <><a href={`/dashboard/${r.id}`}>No repo linked</a></>;
  const slug = process.env.GITHUB_APP_SLUG;
  const app = !appConfigured() ? "The GitHub App is not set up on this server, so private repos can't be read." : !r.installed ? "The onplan App is not installed on this repo." : "";
  return (
    <>
      {r.error ? <div style={{ color: "var(--warn)" }}>{`GitHub error: ${r.error}.`}{r.read ? ` Showing what was read ${r.updated}.` : ""}</div> : <div>Read {r.updated}</div>}
      {app && <div className="mute">{app} {appConfigured() && slug && <a href={`https://github.com/apps/${slug}/installations/new`}>Install it</a>}</div>}
    </>
  );
}

export default async function Mission({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/mission");
  const q = await searchParams;
  const rows = await buildMissionRows(user.id, { hub: await getHub(), githubFor, secret: sessionSecret() });
  return (
    <>
      <p className="mute"><a href="/dashboard">← Back</a></p>
      <h1>Mission control</h1>
      <Notice msg={q.msg} err={q.err} />
      <p className="mute">A read-only view of every project's repo. Make and change projects on <a href="/dashboard">Your projects</a>.</p>
      {rows.length === 0 ? <p className="card">No projects yet. Create one on the projects page and it shows up here.</p> : (<>
      <form method="post" action="/api/mission/refresh"><button className="ghost">Refresh</button></form>
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12 }}>
        <thead>
          <tr>
            <th align="left">Project</th>
            <th align="left">Default branch</th>
            <th align="left">Open PRs</th>
            <th align="left">Live</th>
            <th align="left">Agent files</th>
            <th align="left">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} style={{ borderTop: "1px solid var(--line)" }}>
              <td><a href={`/dashboard/${r.id}`}>{r.project}</a></td>
              <td>{r.defaultBranch}</td>
              <td>{!r.read ? "—" : `${r.openPrs} open${(r.stale ?? 0) + (r.unmergeable ?? 0) + (r.failingCi ?? 0) + (r.drift ?? 0) > 0 ? ` (${r.stale ?? 0} stale, ${r.unmergeable ?? 0} unmergeable, ${r.failingCi ?? 0} failing CI, ${r.drift ?? 0} drift)` : ""}`}</td>
              <td>{r.live.length ? r.live.map((d, i) => <div key={i}>{d.environment}: {d.commit.slice(0, 7)} · {d.status} · behind by {d.behindBy}</div>) : "—"}</td>
              <td>{r.agentFilesChecked ? r.agentFiles : "not checked yet"}</td>
              <td>{status(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </>)}
    </>
  );
}
