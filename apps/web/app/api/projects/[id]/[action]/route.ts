import { deleteProject, rotateToken, shareAgentToken, parseRepoInput, writebackPlan, savePlan, runUrlChecks } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { appConfigured, connectApp, githubFor } from "../../../../../lib/services";
import { showOnce } from "../../../../../lib/flash";
import { formRoute, userMessage } from "../../../../../lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUILD_ACTIONS = new Set(["url-checks"]);

export const POST = formRoute(async (req: Request, { params }: { params: Promise<{ id: string; action: string }> }) => {
  const { id, action } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const { team, user } = m;
  const hub = await getHub();
  const f = new URLSearchParams(await req.text());
  // Forms on the Build view go back there; the rest are on Settings.
  const page = BUILD_ACTIONS.has(action) ? `/p/${id}` : `/p/${id}/settings`;
  const back = (msg: string, err = false, headers: Record<string, string> = {}, to = page) => redirect(`${to}?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req, headers);

  try {
    switch (action) {
      case "plan": {
        const r = await savePlan(hub, team, f.get("plan") ?? "", githubFor(team));
        return back(r.message);
      }
      case "source-setting": {
        const source = f.get("source") === "repo" ? "repo" : "hosted";
        await hub.setSourceOfTruth(id, source);
        return back(`Source of truth: ${source === "repo" ? "the repo" : "the hosted copy"}.`);
      }
      case "rotate": {
        const shared = team.secretSetAt ? await shareAgentToken(hub, id, githubFor(team)) : undefined;
        const token = shared?.token ?? (await rotateToken(hub, id));
        if (team.secretSetAt && !shared?.stored) await hub.setSecretSet(id, false);
        return back(`New agent token created. The old one no longer works.${team.secretSetAt ? (shared?.stored ? ` The ONPLAN_TOKEN secret in ${team.repo} is updated too.` : ` Update the ONPLAN_TOKEN secret in ${team.repo} by hand: GitHub refused the change.`) : ""}`, false, showOnce("token", id, token));
      }
      case "repo": {
        const repo = parseRepoInput(f.get("repo"));
        if (!repo) return back("Repo must look like owner/name, or be a GitHub link", true);
        await hub.setRepo(id, repo);
        await connectApp(hub, user.id, id, repo);
        return back("Repo linked.");
      }
      case "delete": {
        if (f.get("confirm") !== team.name) return back(`Type the project name exactly (${team.name}) to delete it.`, true);
        await deleteProject(hub, user.id, id);
        return redirect("/dashboard?msg=" + encodeURIComponent(`${team.name} was deleted.`), req);
      }
      case "writeback-setting":
        await hub.setWriteback(id, f.get("on") === "1");
        return back(f.get("on") === "1" ? "Write-back on. It needs the GitHub App to have Contents: write." : "Write-back off.");
      case "writeback": {
        if (!team.installationId || !appConfigured()) return back("This needs the onplan GitHub App installed on the repo, with Contents: write.", true);
        const url = await writebackPlan(hub, team, githubFor(team));
        return back(`Opened a pull request: ${url}`);
      }
      case "url-checks": {
        const results = await runUrlChecks(hub, id, team.repo && team.installationId && appConfigured() ? { github: githubFor(team) } : {});
        if (!results.length) return back("No URL checks to run for steps that PROGRESS.md shows as done.");
        return back(`Ran ${results.length} URL check${results.length === 1 ? "" : "s"}: ${results.filter((r) => r.passed).length} passed, ${results.filter((r) => !r.passed).length} failed.`);
      }
    }
  } catch (e: any) {
    return back(userMessage(e), true);
  }
  return new Response("Not found", { status: 404 });
});
