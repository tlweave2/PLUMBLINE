import { redirect } from "next/navigation";
import { githubLogin, githubToken, projectsFor, userRepos } from "@onplan/server";
import { parsePlan, progress } from "@onplan/core";
import { getHub } from "../../lib/hub";
import { currentUser, sessionSecret } from "../../lib/auth";
import { Notice } from "../../components/notice";
import { getLlm, ghAuth } from "../../lib/services";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ err?: string; msg?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard");
  const q = await searchParams;
  const projects = await projectsFor(await getHub(), user.id);
  const ai = !!getLlm();
  const hub = await getHub();
  const cfg = ghAuth();
  const linked = await githubLogin(hub, user.id);
  const tok = linked ? await githubToken(hub, user.id, sessionSecret()) : undefined;
  const mine = cfg && tok ? await userRepos(cfg, tok).catch(() => [] as string[]) : [];
  const taken = new Set(projects.map((p) => p.repo));
  const pick = mine.filter((r) => !taken.has(r));
  const app = process.env.GITHUB_APP_SLUG;
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div><h1>Your projects</h1><p><a href="/mission"><b>Mission control</b></a> <span className="mute">— every repo, open PRs and what is live</span></p></div>
        <form method="post" action="/api/auth/logout"><span className="mute">{user.email} </span><button className="ghost">Log out</button></form>
      </div>
      <Notice msg={q.msg} err={q.err} />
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
      <h2>Quick start</h2>
      <form method="post" action="/api/quickstart" className="card">
        <p>Point onplan at a repo. It reads the repo, writes the plan, and checks your latest pull requests against it. This takes a minute or so.</p>
        <p>
          {pick.length > 0 && <select name="repo_pick" style={{ width: "100%" }} defaultValue=""><option value="">Choose one of your repos…</option>{pick.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
        </p>
        <p><input name="repo" placeholder={pick.length ? "…or type owner/name" : "GitHub repo, e.g. acme/app"} style={{ width: "100%" }} /></p>
        <p><button disabled={!ai}>Set it up</button> {!ai && <span className="mute">Needs ANTHROPIC_API_KEY on this server.</span>}</p>
        <p className="mute">
          {linked ? `Signed in with GitHub as ${linked}. ` : cfg ? <><a href="/api/auth/github?next=/dashboard">Sign in with GitHub</a> to pick from your repos. </> : ""}
          {app ? <>Private repo? <a href={`https://github.com/apps/${app}/installations/new`}>Install the GitHub App</a> on it first.</> : "Public repos work as they are; private repos can't be read here yet, because the GitHub App is not set up on this server."}
        </p>
      </form>

      <h2>New project</h2>
      <form method="post" action="/api/projects" className="card">
        <p><input name="name" aria-label="Project name" placeholder="Project name (optional: we can take it from your description)" maxLength={80} style={{ width: "100%" }} /></p>
        <p><input name="repo" aria-label="GitHub repo" placeholder="GitHub repo or link, e.g. acme/app (optional)" style={{ width: "100%" }} /></p>
        <p><textarea name="description" aria-label="What are you building" placeholder="What are you building, and for whom? (the AI uses this to draft your plan)" rows={4} style={{ width: "100%" }} /></p>
        <p>
          <label><input type="checkbox" name="generate" value="1" defaultChecked={ai} /> Have AI write the plan {ai ? "" : "(needs ANTHROPIC_API_KEY on this server)"}</label><br />
          <label><input type="checkbox" name="from_repo" value="1" /> …and read the repo above to ground it (public repos, or where the GitHub App is installed)</label>
        </p>
        <button>Create project</button>
      </form>
    </>
  );
}
