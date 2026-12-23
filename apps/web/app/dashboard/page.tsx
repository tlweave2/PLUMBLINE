import { redirect } from "next/navigation";
import { projectsFor } from "@onplan/server";
import { parsePlan, progress } from "@onplan/core";
import { getHub } from "../../lib/hub";
import { currentUser } from "../../lib/auth";
import { Notice } from "../../components/notice";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ err?: string; msg?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard");
  const q = await searchParams;
  const projects = await projectsFor(await getHub(), user.id);
  return (
    <>
      <h1>Your projects</h1>
      <p><a className="btn" href="/new">New project</a></p>
      <p><a href="/mission">Mission control</a> <span className="mute">shows every repo, its open PRs and what is live.</span></p>
      <Notice msg={q.msg} err={q.err} />
      {projects.map((p) => {
        const pr = p.planMd.trim() ? progress(parsePlan(p.planMd)) : undefined;
        return (
          <a key={p.id} href={`/p/${p.id}`} style={{ textDecoration: "none", color: "inherit" }}>
            <div className="card">
              <b>{p.name}</b> {p.repo && <span className="tag">{p.repo}</span>}
              <div className="mute">{pr ? `${pr.done} of ${pr.total} milestones done` : "No plan yet"}</div>
            </div>
          </a>
        );
      })}
      {projects.length === 0 && <p className="card">No projects yet. Press New project and say what you're building.</p>}
    </>
  );
}
