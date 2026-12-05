import { redirect } from "next/navigation";
import { projectsFor } from "@plumbline/server";
import { parsePlan, progress } from "@plumbline/core";
import { getHub } from "../../lib/hub";
import { currentUser } from "../../lib/auth";
import { getLlm } from "../../lib/services";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ err?: string; msg?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard");
  const q = await searchParams;
  const projects = await projectsFor(await getHub(), user.id);
  const ai = !!getLlm();
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Your projects</h1>
        <form method="post" action="/api/auth/logout"><span className="mute">{user.email} </span><button className="ghost">Log out</button></form>
      </div>
      {q.err && <p style={{ color: "var(--warn)" }}>{q.err}</p>}
      {q.msg && <p className="done">{q.msg}</p>}
      {projects.map((p) => {
        const pr = p.planMd.trim() ? progress(parsePlan(p.planMd)) : undefined;
        return (
          <a key={p.id} href={`/dashboard/${p.id}`} style={{ textDecoration: "none", color: "inherit" }}>
            <div className="card">
              <b>{p.name}</b> {p.repo && <span className="tag">{p.repo}</span>}
              <div className="mute">{pr ? `${pr.done} of ${pr.total} milestones done` : "No plan yet"}</div>
            </div>
          </a>
        );
      })}
      <h2>New project</h2>
      <form method="post" action="/api/projects" className="card">
        <p><input name="name" placeholder="Project name" required maxLength={80} style={{ width: "100%" }} /></p>
        <p><input name="repo" placeholder="GitHub repo, e.g. acme/app (optional)" style={{ width: "100%" }} /></p>
        <p><textarea name="description" placeholder="What are you building, and for whom? (the AI uses this to draft your plan)" rows={4} style={{ width: "100%" }} /></p>
        <p>
          <label><input type="checkbox" name="generate" value="1" defaultChecked={ai} /> Have AI write the plan {ai ? "" : "(needs ANTHROPIC_API_KEY on this server)"}</label><br />
          <label><input type="checkbox" name="from_repo" value="1" /> …and read the repo above to ground it (public repos, or where the GitHub App is installed)</label>
        </p>
        <button>Create project</button>
      </form>
    </>
  );
}
