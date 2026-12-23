import { cookies } from "next/headers";
import { githubLogin, githubToken, planLockState, projectsFor, repoNameFrom, userRepos, type Team, type User } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { sessionSecret } from "../../../lib/auth";
import { appDeps, connectApp, ghAuth } from "../../../lib/services";
import { Hint } from "../../../components/hint";

const WEB = () => process.env.GITHUB_WEB_URL ?? "https://github.com";

/** Coming back to this tab from GitHub shows the new state without a click. */
const RefreshOnReturn = () => <script dangerouslySetInnerHTML={{ __html: `document.addEventListener("visibilitychange",function(){if(!document.hidden)location.replace(location.pathname)})` }} />;

/** Where the code lives: make a repo or pick one, give onplan access, save the plan in it. */
export async function RepoStep({ action, team: given, user, runCreatedAt, refusedName }: { action: string; team: Team; user: User; runCreatedAt?: string; refusedName?: string }) {
  const hub = await getHub();
  const app = !!appDeps();
  // Coming back from GitHub's install page: connect the App now instead of waiting for a webhook.
  if (app && given.repo && !given.installationId) await connectApp(hub, user.id, given.id, given.repo);
  const team = (await hub.teamById(given.id))!;
  const lock = await planLockState(hub, team.id, runCreatedAt);
  const cfg = ghAuth();
  const login = await githubLogin(hub, user.id);
  const token = login ? await githubToken(hub, user.id, sessionSecret()) : undefined;
  const signIn = cfg ? `/api/auth/github?next=/p/${team.id}` : undefined;

  if (lock.state === "locked") {
    const flash = (await cookies()).get("plm_flash")?.value;
    return (
      <div className="card">
        <p className="done">The plan is saved in {team.repo} and locked.</p>
        {flash && <><p><b>Agent token</b> (shown once, any earlier one no longer works):</p><pre>{decodeURIComponent(flash)}</pre></>}
        {!team.secretSetAt && <p>One step by hand: add the agent token to the repo as an Actions secret named <code>ONPLAN_TOKEN</code>, so its checks report here. <a href={`${WEB()}/${team.repo}/settings/secrets/actions/new`} target="_blank" rel="noreferrer">Add the secret on GitHub</a></p>}
        <p><a href={`/dashboard/${team.id}`}>Get the command for your agent</a></p>
      </div>
    );
  }
  if (lock.state === "pr")
    return (
      <>
        <h2 className="step">Merge the plan</h2>
        <div className="card">
          <p><a href={lock.url} target="_blank" rel="noreferrer"><b>Merge the plan PR on GitHub</b></a></p>
          <p>onplan put the plan in one pull request on {team.repo}. The plan is locked when you merge it, and this page moves on to Build.</p>
          <RefreshOnReturn />
          <form method="post" action={action}><input type="hidden" name="step" value="lock" /><input type="hidden" name="stop_hook" value="1" /><p className="mute">Closed it by mistake? <button className="ghost">Open a new pull request</button></p></form>
        </div>
      </>
    );

  const taken = new Set((await projectsFor(hub, user.id)).map((p) => p.repo));
  let listError = "";
  const mine = !team.repo && cfg && token ? (await userRepos(cfg, token).catch((e) => { listError = e instanceof Error ? e.message : String(e); console.error(`[repo] list: ${listError}`); return [] as string[]; })).filter((r) => !taken.has(r)) : [];
  const name = refusedName ?? repoNameFrom(team.name);
  const useRepo = (
    <form method="post" action={action}>
      <input type="hidden" name="step" value="use-repo" />
      {mine.length > 0 && <p><label>Your repos<br /><select name="repo_pick" defaultValue=""><option value="">Choose one…</option>{mine.map((r) => <option key={r} value={r}>{r}</option>)}</select></label></p>}
      {listError && <p style={{ color: "var(--warn)" }}>Couldn't list your repos: {listError}. Type the name instead.</p>}
      <p><label>{mine.length ? "Or type its name or GitHub link" : "Its name or GitHub link"}<br /><input name="repo" placeholder="acme/app" style={{ width: "100%" }} /></label></p>
      <p><button className={token ? "ghost" : undefined}>Use this repo</button></p>
    </form>
  );
  const hook = <p><label><input type="checkbox" name="stop_hook" value="1" defaultChecked /> Block the agent from finishing while the check fails</label></p>;
  const noApp = <p className="card flag">The GitHub App is not set up on this server yet, so onplan can't write to a repo. Your plan is kept here until it is.</p>;

  if (!team.repo)
    return (
      <>
        <h2 className="step">Where should the code live?</h2>
        <Hint step="repo" />
        {!app && noApp}
        {app && token && login && (
          <form method="post" action={action} className="card">
            <h3>A new repo</h3>
            <input type="hidden" name="step" value="create-repo" />
            <p><label>Name<br />{login}/<input id="repo-name" name="name" defaultValue={name} required pattern="[A-Za-z0-9._\-]+" title="Letters, digits, dots, dashes and underscores" /></label></p>
            {hook}
            <p><button id="create-repo">{`Create private repo ${login}/${name}`}</button></p>
            <script dangerouslySetInnerHTML={{ __html: `(function(){var i=document.getElementById("repo-name"),b=document.getElementById("create-repo"),o=${JSON.stringify(login).replace(/</g, "\\u003c")};i.addEventListener("input",function(){b.textContent="Create private repo "+o+"/"+i.value})})()` }} />
          </form>
        )}
        {refusedName && <p className="card"><a href={`${WEB()}/new?name=${encodeURIComponent(refusedName)}&visibility=private`} target="_blank" rel="noreferrer">Create it on GitHub</a>, then pick it here. Leave it empty: no README.</p>}
        {app && !token && signIn && <p className="card"><a href={signIn}>Sign in with GitHub</a> to have onplan create the repo, or to pick from your repos.</p>}
        <div className="card"><h3>A repo you already have</h3>{useRepo}</div>
      </>
    );

  const other = <details className="card"><summary>Use a different repo</summary>{useRepo}</details>;
  if (!app) return <><h2 className="step">Save the plan in {team.repo}</h2>{noApp}{other}</>;
  if (!team.installationId) {
    const slug = process.env.GITHUB_APP_SLUG;
    return (
      <>
        <h2 className="step">Give onplan access to {team.repo}</h2>
        <Hint step="access" />
        <div className="card">
          {!token && signIn ? (
            <p>onplan first checks that the repo is yours. <a href={signIn}>Sign in with GitHub</a>.</p>
          ) : (
            <>
              <p>{slug ? <a href={`${WEB()}/apps/${slug}/installations/new`} target="_blank" rel="noreferrer"><b>Give onplan access on GitHub</b></a> : "Install the onplan GitHub App on the repo."} Choose {team.repo}, or all your repos, and save.</p>
              <p><a href={`/p/${team.id}`}>I've done it, check again</a></p>
              <RefreshOnReturn />
              <p className="mute">Already done? You need write access to the repo with the GitHub account you signed in with{login ? ` (${login})` : ""}.</p>
            </>
          )}
        </div>
        {other}
      </>
    );
  }
  return (
    <>
      <h2 className="step">Save the plan in {team.repo}</h2>
      <Hint step="save" />
      <form method="post" action={action} className="card">
        <input type="hidden" name="step" value="lock" />
        <p>An empty repo gets the plan as its first commit. Any other repo gets one pull request, and the plan is locked when you merge it.</p>
        {hook}
        <p><button>Lock the plan</button></p>
      </form>
      {other}
    </>
  );
}
