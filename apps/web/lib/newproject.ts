import { createProject, deleteProject, githubToken, githubWithToken, nameFromIdea, parseRepoInput, type User } from "@onplan/server";
import { getHub } from "./hub";
import { redirect, sessionSecret } from "./auth";
import { appConfigured, connectApp, githubFor } from "./services";
import { repoTaken } from "./repos";
import { rateLimit } from "./ratelimit";
import { userMessage, withError } from "./form";
import { showOnce } from "./flash";
import { dropIdea, ideaCookie, ideaFits } from "./idea";
import { startPlan } from "./startplan";

/** Make a project from an idea or a repo, start its plan and open it. Used by New project and by the home page's Start. */
export async function newProject(req: Request, user: User, f: URLSearchParams, files: File[] = []): Promise<Response> {
  const idea = (f.get("idea") ?? "").trim();
  // The New project page opens with what was typed, so nothing is lost.
  const fail = (m: string) => redirect(withError("/new", m), req, idea && ideaFits(idea) ? { "set-cookie": ideaCookie(idea, req) } : {});
  if (!rateLimit(`proj:${user.id}`, 20, 3_600_000)) return fail("Too many projects created. Try later.");
  const typed = (f.get("repo") || f.get("repo_pick") || "").trim();
  const repo = parseRepoInput(typed);
  if (typed && !repo) return fail("Project not created: the repo must look like owner/name or a GitHub link.");
  if (!idea && !repo) return fail("Project not created: say what you're building, or pick a repo to start from.");
  const hub = await getHub();
  if (repo) {
    const taken = await repoTaken(hub, user.id, repo);
    if (taken) return redirect(taken, req);
    // Find a wrong or private repo now, before a project exists that can never get a plan.
    const ut = await githubToken(hub, user.id, sessionSecret());
    const gh = ut ? githubWithToken({ token: ut, apiUrl: process.env.GITHUB_API_URL }) : githubFor();
    const problem = await gh.getRepo?.(repo).then(() => "", (e: unknown) => (e instanceof Error ? e.message : String(e)));
    if (problem) console.error(`[new] ${repo}: ${problem}`);
    if (problem && / 404$/.test(problem)) return fail(`Couldn't find ${repo} on GitHub. Check the spelling. If it's private, ${appConfigured() ? "install the GitHub App on it first." : "this server can't read it, because the GitHub App is not set up here yet."}`);
  }
  const created = await createProject(hub, user.id, nameFromIdea(idea) || repo?.split("/")[1] || "New project", repo);
  const flash = { "set-cookie": [showOnce("token", created.team.id, created.token)["set-cookie"], dropIdea(req)] };
  if (repo) await connectApp(hub, user.id, created.team.id, repo);
  if (!process.env.ANTHROPIC_API_KEY) return redirect(`/p/${created.team.id}/settings?msg=${encodeURIComponent("Project created. AI is not set up on this server, so write the plan yourself below.")}`, req, flash);
  try {
    await startPlan(hub, (await hub.teamById(created.team.id))!, { idea, useRepo: !!repo, f, files });
  } catch (e) {
    // Nothing was planned yet, so don't leave an empty project behind: the form keeps what was typed.
    await deleteProject(hub, user.id, created.team.id);
    return fail(`Project not created: ${userMessage(e)}`);
  }
  return redirect(`/p/${created.team.id}`, req, flash);
}
