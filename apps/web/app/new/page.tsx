import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { githubLogin, githubToken, introSeen, projectsFor, userRepos } from "@onplan/server";
import { getHub } from "../../lib/hub";
import { currentUser, sessionSecret } from "../../lib/auth";
import { ghAuth } from "../../lib/services";
import { IDEA_COOKIE, decodeIdea } from "../../lib/idea";
import { Notice } from "../../components/notice";
import { StepBar } from "../../components/stepbar";
import { IntakeFields } from "../../components/intake";

export const dynamic = "force-dynamic";
export const metadata = { title: "New project · onplan" };

export default async function NewProject({ searchParams }: { searchParams: Promise<{ err?: string; msg?: string; repo?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/new");
  const q = await searchParams;
  const hub = await getHub();
  const idea = decodeIdea((await cookies()).get(IDEA_COOKIE)?.value);
  const cfg = ghAuth();
  const login = await githubLogin(hub, user.id);
  const token = login ? await githubToken(hub, user.id, sessionSecret()) : undefined;
  let repoError = "";
  const mine = cfg && token ? await userRepos(cfg, token).catch((e) => { repoError = e instanceof Error ? e.message : String(e); console.error(`[new] repos: ${repoError}`); return [] as string[]; }) : [];
  const taken = new Set((await projectsFor(hub, user.id)).map((p) => p.repo));
  const pick = mine.filter((r) => !taken.has(r));
  const app = process.env.GITHUB_APP_SLUG;
  const ai = !!process.env.ANTHROPIC_API_KEY;
  return (
    <>
      <StepBar current="Idea" />
      <h1>New project</h1>
      <Notice msg={q.msg} err={q.err} />
      {!(await introSeen(hub, user.id)) && (
        <section aria-label="How this goes">
          <div className="cards">
            <div className="card"><b>1. Describe it</b><p>Say what you're building in a sentence or two.</p></div>
            <div className="card"><b>2. Confirm the picks</b><p>onplan answers the open questions. Change what you disagree with.</p></div>
            <div className="card"><b>3. Hand it to your agent</b><p>Copy one command. Your agent builds from the plan.</p></div>
          </div>
          <p><button form="new-project" formAction="/api/intro" formNoValidate className="ghost" data-keep="1">Got it</button></p>
        </section>
      )}
      <form id="new-project" method="post" action="/api/new" encType="multipart/form-data" className="card">
        <p><label htmlFor="idea"><b>What are you building, and for whom?</b></label></p>
        <p><textarea id="idea" name="idea" rows={5} defaultValue={idea} style={{ width: "100%" }} placeholder="A to-do app for students who forget homework." /></p>
        <details open={!!q.repo}>
          <summary>Start from an existing repo instead</summary>
          <p>onplan reads the repo and plans from what's there. You can add what you want next in the box above.</p>
          {pick.length > 0 && <p><label>Your repos<br /><select name="repo_pick" defaultValue="" style={{ width: "100%" }}><option value="">Choose one…</option>{pick.map((r) => <option key={r} value={r}>{r}</option>)}</select></label></p>}
          {repoError && <p style={{ color: "var(--warn)" }}>Couldn't list your repos: {repoError}. Type the name below.</p>}
          <p><label>{pick.length ? "Or type its name or GitHub link" : "Name or GitHub link"}<br /><input name="repo" defaultValue={q.repo ?? ""} placeholder="acme/app" style={{ width: "100%" }} /></label></p>
          <p className="mute">
            {login ? `Signed in with GitHub as ${login}. ` : cfg ? <><a href="/api/auth/github?next=/new">Sign in with GitHub</a> to pick from your repos. </> : ""}
            {app ? <>Private repo? <a href={`https://github.com/apps/${app}/installations/new`}>Install the GitHub App</a> on it first.</> : "Only public repos work here, because the GitHub App is not set up on this server."}
          </p>
        </details>
        <details>
          <summary>More options</summary>
          <IntakeFields />
        </details>
        <p><button>Start</button> <span className="mute">{ai ? "Takes about a minute." : "AI is not set up on this server, so you'll write the plan yourself."}</span></p>
      </form>
    </>
  );
}
