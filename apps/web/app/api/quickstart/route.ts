import { createProject, enqueueJob, githubToken, githubWithToken, parseRepoInput } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { redirect, sameOrigin, sessionSecret, userFromRequest } from "../../../lib/auth";
import { appConfigured, connectApp, getLlm, githubFor } from "../../../lib/services";
import { repoTaken } from "../../../lib/repos";
import { rateLimit } from "../../../lib/ratelimit";
import { formRoute, userMessage, withError, SIGNED_OUT } from "../../../lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The fast path: pick a repo, get a project, an AI-written plan and a first drift report in one step. */
export const POST = formRoute(async (req: Request) => {
  const user = await userFromRequest(req);
  if (!user) return redirect(withError("/login?next=/dashboard", SIGNED_OUT), req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const fail = (m: string) => redirect("/dashboard?err=" + encodeURIComponent(m), req);
  if (!rateLimit(`quick:${user.id}`, 10, 3_600_000)) return fail("Too many projects created. Try later.");
  const f = new URLSearchParams(await req.text());
  const repo = parseRepoInput(f.get("repo") || f.get("repo_pick"));
  if (!repo) return fail("Enter a repo like owner/name, or paste its GitHub link.");
  const llm = getLlm();
  if (!llm) return fail("The quick start needs ANTHROPIC_API_KEY on this server. You can still create a project and write the plan yourself.");
  const hub = await getHub();
  const taken = await repoTaken(hub, user.id, repo);
  if (taken) return redirect(taken, req);
  // Find a wrong or private repo now, before a project exists that can never get a plan.
  const ut = await githubToken(hub, user.id, sessionSecret());
  const gh = ut ? githubWithToken({ token: ut, apiUrl: process.env.GITHUB_API_URL }) : githubFor();
  const problem = await gh.getRepo?.(repo).then(() => "", (e: unknown) => (e instanceof Error ? e.message : String(e)));
  if (problem) console.error(`[quickstart] ${repo}: ${problem}`);
  if (problem && / 404$/.test(problem)) return fail(`Couldn't find ${repo} on GitHub. Check the spelling. If it's private, ${appConfigured() ? "install the GitHub App on it first." : "this server can't read it, because the GitHub App is not set up here yet."}`);
  let created;
  try {
    created = await createProject(hub, user.id, repo.split("/")[1], repo);
  } catch (e: any) {
    return fail(userMessage(e));
  }
  const { team, token } = created;
  await connectApp(hub, user.id, team.id, repo);
  const go = `/dashboard/${team.id}?msg=`;
  const flash = { "set-cookie": `plm_flash=${encodeURIComponent(token)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120` };
  try {
    await enqueueJob(hub, team.id, "generate-plan", { quickstart: true, userId: user.id, repo });
  } catch (e: any) {
    return redirect(go + encodeURIComponent(`Project created, but the AI plan failed: ${userMessage(e)}`), req, flash);
  }
  return redirect(go + encodeURIComponent("Working: writing the plan. This page refreshes by itself."), req, flash);
});
