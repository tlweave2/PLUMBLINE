import { createProject, generateProjectPlan } from "@plumbline/server";
import { getHub } from "../../../lib/hub";
import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { getLlm, githubFor } from "../../../lib/services";
import { rateLimit } from "../../../lib/ratelimit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return redirect("/login?next=/dashboard", req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  if (!rateLimit(`proj:${user.id}`, 20, 3_600_000)) return redirect("/dashboard?err=" + encodeURIComponent("Too many projects created. Try later."), req);
  const f = new URLSearchParams(await req.text());
  const repo = (f.get("repo") ?? "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "");
  if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) return redirect("/dashboard?err=" + encodeURIComponent("Repo must look like owner/name"), req);
  const hub = await getHub();
  let created;
  try {
    created = await createProject(hub, user.id, f.get("name") ?? "", repo || undefined);
  } catch (e: any) {
    return redirect("/dashboard?err=" + encodeURIComponent(e.message), req);
  }
  const { team, token } = created;
  let note = "";
  const description = (f.get("description") ?? "").trim();
  if (f.get("generate") === "1" && (description || repo)) {
    const llm = getLlm();
    if (!llm) note = "Project created. AI plan generation needs ANTHROPIC_API_KEY on the server, so write the plan yourself below.";
    else
      try {
        const r = await generateProjectPlan(hub, team, llm, { description, fromRepo: !!repo && f.get("from_repo") === "1", github: githubFor(team) });
        note = `Plan written by AI${r.gaps.length ? ` (${r.gaps.length} gap${r.gaps.length === 1 ? "" : "s"} to fill in)` : ""}. Review it before you rely on it.`;
      } catch (e: any) {
        note = `Project created, but the AI plan failed: ${e.message}`;
      }
  }
  return redirect(`/dashboard/${team.id}?msg=${encodeURIComponent(note || "Project created.")}`, req, {
    "set-cookie": `plm_flash=${encodeURIComponent(token)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120`,
  });
}
