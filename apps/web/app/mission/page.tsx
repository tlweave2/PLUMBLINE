import { redirect } from "next/navigation";
import { buildMissionRows } from "@plumbline/server";
import { getHub } from "../../lib/hub";
import { currentUser, sessionSecret } from "../../lib/auth";
import { githubFor } from "../../lib/services";

export const dynamic = "force-dynamic";

export default async function Mission({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/mission");
  const q = await searchParams;
  const rows = await buildMissionRows(user.id, { hub: await getHub(), githubFor, secret: sessionSecret() });
  return (
    <>
      <p className="mute"><a href="/dashboard">← Projects</a></p>
      <h1>Mission control</h1>
      {q.msg && <p className="done">{q.msg}</p>}
      <form method="post" action="/api/mission/refresh"><button className="ghost">Refresh</button></form>
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12 }}>
        <thead>
          <tr>
            <th align="left">Project</th>
            <th align="left">Default branch</th>
            <th align="left">Open PRs</th>
            <th align="left">Live</th>
            <th align="left">Agent files</th>
            <th align="left">Updated</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.project} style={{ borderTop: "1px solid var(--line)" }}>
              <td>{r.project}</td>
              <td>{r.defaultBranch}</td>
              <td>{`${r.openPrs} open${(r.stale ?? 0) + (r.unmergeable ?? 0) + (r.failingCi ?? 0) + (r.drift ?? 0) > 0 ? ` (${r.stale ?? 0} stale, ${r.unmergeable ?? 0} unmergeable, ${r.failingCi ?? 0} failing CI, ${r.drift ?? 0} drift)` : ""}`}</td>
              <td>{r.live.length ? r.live.map((d, i) => <div key={i}>{d.environment}: {d.commit.slice(0, 7)} · {d.status} · behind by {d.behindBy}</div>) : "—"}</td>
              <td>{r.agentFiles}</td>
              <td>{r.updated}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
