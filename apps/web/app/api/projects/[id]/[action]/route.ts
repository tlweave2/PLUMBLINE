import { generateProjectPlan, rotateToken, writebackPlan } from "@plumbline/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { getLlm, githubFor } from "../../../../../lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const { team } = m;
  const hub = await getHub();
  const f = new URLSearchParams(await req.text());
  const back = (msg: string, err = false, headers: Record<string, string> = {}) => redirect(`/dashboard/${id}?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req, headers);

  try {
    switch (action) {
      case "plan": {
        const r = await hub.pushPlan(team, f.get("plan") ?? "");
        return back(`Plan saved (${r.imported.log} log entries and ${r.imported.questions} questions imported from it).`);
      }
      case "generate": {
        const llm = getLlm();
        if (!llm) return back("AI plan generation needs ANTHROPIC_API_KEY on the server.", true);
        const r = await generateProjectPlan(hub, team, llm, {
          description: (f.get("description") ?? "").trim(),
          fromRepo: f.get("from_repo") === "1",
          github: githubFor(team),
          overwrite: f.get("overwrite") === "1",
        });
        return back(`Plan written by AI${r.gaps.length ? ` (${r.gaps.length} gap${r.gaps.length === 1 ? "" : "s"} to fill in)` : ""}. Review it before you rely on it.`);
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
