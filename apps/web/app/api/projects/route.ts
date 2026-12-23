import { createProject, enqueueJob, nameFromIdea, parseRepoInput } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { connectApp, getLlm } from "../../../lib/services";
import { repoTaken } from "../../../lib/repos";
import { rateLimit } from "../../../lib/ratelimit";
import { formRoute, userMessage, withError, SIGNED_OUT } from "../../../lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = formRoute(async (req: Request) => {
  const user = await userFromRequest(req);
  if (!user) return redirect(withError("/login?next=/dashboard", SIGNED_OUT), req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  if (!rateLimit(`proj:${user.id}`, 20, 3_600_000)) return redirect("/dashboard?err=" + encodeURIComponent("Too many projects created. Try later."), req);
  const f = new URLSearchParams(await req.text());
  const fail = (m: string) => redirect(withError("/dashboard", m), req);
  const typedRepo = (f.get("repo") ?? "").trim();
  const repo = parseRepoInput(typedRepo) ?? "";
  if (typedRepo && !repo) return fail("Project not created: the repo must look like owner/name or a GitHub link.");
  const description = (f.get("description") ?? "").trim();
  const name = (f.get("name") ?? "").trim() || repo.split("/")[1] || nameFromIdea(description);
  if (!name) return fail("Project not created: write a project name, or a line about what you're building.");
  const hub = await getHub();
  const taken = repo ? await repoTaken(hub, user.id, repo) : undefined;
  if (taken) return redirect(taken, req);
  let created;
  try {
    created = await createProject(hub, user.id, name, repo || undefined);
  } catch (e: any) {
    return fail(userMessage(e));
  }
  const { team, token } = created;
  if (repo) await connectApp(hub, user.id, team.id, repo);
  let note = "";
  if (f.get("generate") === "1" && (description || repo)) {
    const llm = getLlm();
    if (!llm) note = "Project created. AI plan generation needs ANTHROPIC_API_KEY on the server, so write the plan yourself below.";
    else
      try {
        await enqueueJob(hub, team.id, "generate-plan", { description, fromRepo: !!repo && f.get("from_repo") === "1" });
        note = "Working: writing the plan. This page refreshes by itself.";
      } catch (e: any) {
        note = `Project created, but the AI plan failed: ${userMessage(e)}`;
      }
  }
  return redirect(`/dashboard/${team.id}?msg=${encodeURIComponent(note || "Project created.")}`, req, {
    "set-cookie": `plm_flash=${encodeURIComponent(token)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120`,
  });
});
