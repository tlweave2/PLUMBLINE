import { createProject, firstReport, generateProjectPlan, githubToken, githubWithToken } from "@plumbline/server";
import { getHub } from "../../../lib/hub";
import { redirect, sameOrigin, sessionSecret, userFromRequest } from "../../../lib/auth";
import { getLlm, githubFor } from "../../../lib/services";
import { rateLimit } from "../../../lib/ratelimit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The fast path: pick a repo, get a project, an AI-written plan and a first drift report in one step. */
export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return redirect("/login?next=/dashboard", req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const fail = (m: string) => redirect("/dashboard?err=" + encodeURIComponent(m), req);
  if (!rateLimit(`quick:${user.id}`, 10, 3_600_000)) return fail("Too many projects created. Try later.");
  const f = new URLSearchParams(await req.text());
  const repo = (f.get("repo") || f.get("repo_pick") || "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return fail("Enter a repo like owner/name");
  const llm = getLlm();
  if (!llm) return fail("The quick start needs ANTHROPIC_API_KEY on this server. You can still create a project and write the plan yourself.");
  const hub = await getHub();
  let created;
  try {
    created = await createProject(hub, user.id, repo.split("/")[1], repo);
  } catch (e: any) {
    return fail(e.message);
  }
  const { team, token } = created;
  // Read the repo as the signed-in user when they signed in with GitHub (so private repos they can access work), else as the App / public.
  const ut = await githubToken(hub, user.id, sessionSecret());
  const github = ut ? githubWithToken({ token: ut, apiUrl: process.env.GITHUB_API_URL }) : githubFor(team);
  const go = `/dashboard/${team.id}?msg=`;
  const flash = { "set-cookie": `plm_flash=${encodeURIComponent(token)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120` };
  try {
    await generateProjectPlan(hub, team, llm, { fromRepo: true, github });
  } catch (e: any) {
    return redirect(go + encodeURIComponent(`Project created, but the AI plan failed: ${e.message}`), req, flash);
  }
  const r = await firstReport(hub, team, llm, github, 3);
  const report = r.checked ? `First drift report: ${r.checked} recent pull request${r.checked === 1 ? "" : "s"} checked, ${r.flagged} possible drift.` : `First drift report: ${r.note ?? "nothing to check yet"}.`;
  return redirect(go + encodeURIComponent(`Plan written by AI from ${repo}. Review it before you rely on it. ${report}`), req, flash);
}
