import { timingSafeEqual } from "node:crypto";
import { notFound } from "next/navigation";
import { listCatalogAdditions } from "@onplan/server";
import { readEnv } from "@onplan/core";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** Admin-only: proposed catalog questions from finished runs. Never merges them; a person copies the text into a PR. */
export default async function AdminCatalogPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const admin = readEnv("ADMIN_TOKEN");
  const got = Buffer.from(token);
  const want = Buffer.from(admin ?? "");
  if (!admin || got.length !== want.length || !timingSafeEqual(got, want)) {
    if (!token) {
      return (
        <>
          <h1>Catalog additions (admin)</h1>
          <form method="get" className="card">
            <p><label>Admin token<br /><input type="password" name="token" style={{ width: "100%" }} /></label></p>
            <button>Open</button>
          </form>
        </>
      );
    }
    notFound();
  }
  const rows = await listCatalogAdditions(await getHub());
  return (
    <>
      <h1>Catalog additions (admin)</h1>
      <p className="mute">Proposed questions from finished plan runs. Nothing is merged automatically; copy the text into a catalog PR and review it.</p>
      {!rows.length && <p className="card">No run has proposed catalog additions yet.</p>}
      {rows.map((r) => {
        const json = JSON.stringify(r.additions, null, 2);
        const prText = `Add ${r.additions.length} question${r.additions.length === 1 ? "" : "s"} to templates/agent-files/gap-catalog.json from ${r.teamName} (${r.runId}).\n\n${json}\n`;
        return (
          <div key={`${r.teamId}-${r.runId}`} className="card">
            <h2>{r.teamName} <span className="tag">{r.runId}</span></h2>
            <p className="mute">{r.createdAt}</p>
            <ul>{r.additions.map((a, i) => <li key={i}><b>{a.type}/{a.id}</b>: {a.question} <span className="mute">— {a.why} ({a.source})</span></li>)}</ul>
            <details>
              <summary>Copy as catalog PR text</summary>
              <textarea readOnly rows={Math.min(20, json.split("\n").length + 3)} style={{ width: "100%" }} value={prText} />
            </details>
          </div>
        );
      })}
    </>
  );
}
