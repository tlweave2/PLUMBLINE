import { sendDigest, validWebhook, createInvite, deleteProject, generateProjectPlan, removeMember, reviewProject, rotateToken, writebackPlan, readAgentInput, proposeAgentFix, savePlan, saveDeploySetting, startDesignDraft, answerDesignQuestions, approveDesign, repoDefaultBranch } from "@plumbline/server";
import { baseUrl, getHub } from "../../../../../lib/hub";
import { rateLimit } from "../../../../../lib/ratelimit";
import { memberOf, redirect, sessionSecret } from "../../../../../lib/auth";
import { appConfigured, digestDeps, getLlm, githubFor } from "../../../../../lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const { team, user } = m;
  const hub = await getHub();
  const f = new URLSearchParams(await req.text());
  const back = (msg: string, err = false, headers: Record<string, string> = {}) => redirect(`/dashboard/${id}?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req, headers);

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
      case "generate": {
        const llm = getLlm();
        if (!llm) return back("AI plan generation needs ANTHROPIC_API_KEY on the server.", true);
        const r = await startDesignDraft(hub, team, llm, {
          description: (f.get("description") ?? "").trim(),
          fromRepo: f.get("from_repo") === "1",
          github: githubFor(team),
          overwrite: f.get("overwrite") === "1",
        });
        return back(r.questions.length
          ? `Design drafted (${r.design.length} item${r.design.length === 1 ? "" : "s"}). Answer ${r.questions.length} question${r.questions.length === 1 ? "" : "s"} before milestones are made.`
          : `Design drafted (${r.design.length} item${r.design.length === 1 ? "" : "s"}). Review it, then approve the Design to write milestones.`);
      }
      case "design-answer": {
        const llm = getLlm();
        if (!llm) return back("AI plan generation needs ANTHROPIC_API_KEY on the server.", true);
        const r = await answerDesignQuestions(hub, team, llm, (f.get("answers") ?? "").trim());
        return back(r.questions.length
          ? `Design updated. ${r.questions.length} question${r.questions.length === 1 ? "" : "s"} still need an answer before milestones are made.`
          : "Design updated. Review it, then approve the Design to write milestones.");
      }
      case "design-approve": {
        const llm = getLlm();
        if (!llm) return back("AI plan generation needs ANTHROPIC_API_KEY on the server.", true);
        const r = await approveDesign(hub, team, llm);
        return back(`Design approved and plan written by AI${r.gaps.length ? ` (${r.gaps.length} gap${r.gaps.length === 1 ? "" : "s"} to fill in)` : ""}. Review it before you rely on it.`);
      }
      case "rotate": {
        const token = await rotateToken(hub, id);
        return back("New agent token created. The old one no longer works.", false, { "set-cookie": `plm_flash=${encodeURIComponent(token)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120` });
      }
      case "repo": {
        const repo = (f.get("repo") ?? "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "");
        if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return back("Repo must look like owner/name", true);
        await hub.setRepo(id, repo);
        return back("Repo linked.");
      }
      case "apply": {
        const summary = await hub.applyProposal(id, Number(f.get("proposal")));
        return back(`${summary}.`);
      }
      case "dismiss":
        await hub.dismissProposal(id, Number(f.get("proposal")));
        return back("Dismissed.");
      case "review": {
        const llm = getLlm();
        if (!llm) return back("The plan review needs ANTHROPIC_API_KEY on the server.", true);
        if (!team.planMd.trim()) return back("Write or generate a plan first.", true);
        const r = await reviewProject(hub, team, llm, githubFor(team));
        return back(r.proposed ? `The review found ${r.proposed} missing item${r.proposed === 1 ? "" : "s"}; see "Keeping up" below.` : "The review found nothing missing.");
      }
      case "invite": {
        const t = await createInvite(hub, user.id, id);
        return back("Invite link created. It works once and expires in 7 days.", false, { "set-cookie": `plm_invite=${encodeURIComponent(t)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120` });
      }
      case "remove-member":
        await removeMember(hub, user.id, id, f.get("user") ?? "");
        return back("Removed.");
      case "delete": {
        if (f.get("confirm") !== team.name) return back(`Type the project name exactly (${team.name}) to delete it.`, true);
        await deleteProject(hub, user.id, id);
        return redirect("/dashboard?msg=" + encodeURIComponent(`${team.name} was deleted.`), req);
      }
      case "digest-setting": {
        const url = (f.get("slack") ?? "").trim();
        const deps = digestDeps(baseUrl(req));
        if (url && !validWebhook(url, deps.extraWebhookPrefixes)) return back("That does not look like a Slack incoming-webhook URL (it should start with https://hooks.slack.com/services/).", true);
        const slack = f.get("clear_slack") === "1" ? null : url || team.digestSlack;
        await hub.setDigest(id, slack, f.get("email") === "1");
        return back("Digest settings saved.");
      }
      case "digest-test": {
        if (!rateLimit(`digest:${id}`, 5, 3_600_000)) return back("Too many test sends. Try again later.", true);
        const r = await sendDigest(hub, team, digestDeps(baseUrl(req)), true);
        return r.sent.length ? back(`Sent to ${r.sent.join(" and ")}.${r.errors.length ? " Problems: " + r.errors.join("; ") : ""}`) : back(r.errors.join("; ") || r.skipped || "Nothing was sent.", true);
      }
      case "propose-fix": {
        const check = await hub.latestAgentCheck(id);
        if (!check) return back("Run an agent-file check first.", true);
        if (!team.repo) return back("Link a GitHub repo first.", true);
        if (!team.installationId || !appConfigured()) return back("Needs Contents: write on the GitHub App", true);
        const gh = githubFor(team);
        const input = await readAgentInput(gh, check.repo, check.commitSha);
        const base = await repoDefaultBranch(gh, check.repo);
        const url = await proposeAgentFix(gh, check.repo, base, input, check.findings);
        return back(`Opened a pull request: ${url}`);
      }
      case "deploy-setting": {
        const kind = f.get("kind") === "coolify" ? "coolify" : f.get("kind") === "github" ? "github" : "none";
        const r = await saveDeploySetting(hub, id, {
          kind,
          url: f.get("coolify_url") ?? undefined,
          token: f.get("coolify_token") ?? undefined,
          appUuid: f.get("coolify_app_uuid") ?? undefined,
        }, sessionSecret());
        const headers: Record<string, string> = r.hookToken ? { "set-cookie": `plm_coolify_hook=${encodeURIComponent(r.hookToken)}; Path=/dashboard; HttpOnly; SameSite=Lax; Max-Age=120` } : {};
        return back(kind === "coolify" ? "Coolify deploy settings saved. Copy the notification URL now; it is shown once." : `Deploy source: ${kind}.`, false, headers);
      }
      case "writeback-setting":
        await hub.setWriteback(id, f.get("on") === "1");
        return back(f.get("on") === "1" ? "Write-back on. It needs the GitHub App to have Contents: write." : "Write-back off.");
      case "writeback": {
        const url = await writebackPlan(hub, team, githubFor(team));
        return back(`Opened a pull request: ${url}`);
      }
    }
  } catch (e: any) {
    return back(e.message, true);
  }
  return new Response("Not found", { status: 404 });
}
