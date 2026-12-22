import { enqueueJob, jobLabel, buildPlanAnswers, lockPlanRun } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { githubFor } from "../../../../../lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PHASE: Record<string, string> = { "intent-answer": "intent_answer", answer: "answer", "preview-answer": "preview_answer" };

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const { team } = m;
  const hub = await getHub();
  const f = new URLSearchParams(await req.text());
  const step = f.get("step") ?? "";
  const back = (msg: string, err = false) => redirect(`/dashboard/${id}/plan?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req);
  try {
    if (step === "start") {
      if (!process.env.ANTHROPIC_API_KEY) return back("AI plan generation needs ANTHROPIC_API_KEY on the server.", true);
      const idea = (f.get("idea") ?? "").trim();
      const useRepo = f.get("use_repo") === "1";
      if (!idea && !useRepo) return back("Write the idea first.", true);
      if (useRepo && !team.repo) return back("Link a GitHub repo first.", true);
      const job = await enqueueJob(hub, id, "plan-run", { start: true, idea, useRepo });
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
    }
    if (step === "intent-answer" || step === "answer" || step === "preview-answer") {
      const phase = PHASE[step];
      const values: Record<string, string> = {};
      if (step === "intent-answer") {
        const ids = new Set<string>();
        for (const k of f.keys()) {
          const mm = /^intent_([A-Za-z0-9]+)_(ok|text)$/.exec(k);
          if (mm) ids.add(mm[1]);
        }
        for (const id of ids) {
          const ok = f.get(`intent_${id}_ok`) === "1";
          const text = (f.get(`intent_${id}_text`) ?? "").trim();
          values[id] = ok ? "ok" : text;
        }
      } else if (step === "preview-answer") {
        for (const [k, v] of f.entries()) {
          if (k.startsWith("preview_")) values[k.slice(8)] = v.trim();
        }
      } else {
        const ids = new Set<string>();
        for (const k of f.keys()) {
          if (k.startsWith("dismiss_")) ids.add(k.slice(8));
          else if (k.startsWith("answer_")) ids.add(k.slice(7).replace(/_text$/, ""));
        }
        for (const cid of ids) {
          if (f.get(`dismiss_${cid}`) === "1") values[cid] = "dismiss";
          else {
            const text = (f.get(`answer_${cid}_text`) ?? "").trim();
            const direct = (f.get(`answer_${cid}`) ?? "").trim();
            values[cid] = text || direct;
          }
        }
      }
      const built = await buildPlanAnswers(hub, id, phase, values);
      if (built.errors.length) return back(`The answers file isn't finished: ${built.errors.join("; ")}`, true);
      const job = await enqueueJob(hub, id, "plan-apply", { phase, text: built.text });
      return back(`Working: ${jobLabel(job)}. This page refreshes by itself.`);
    }
    if (step === "lock") {
      const r = await lockPlanRun(hub, id, githubFor(team));
      return back(r.message);
    }
    return back("This plan used the old workflow. Start a new run.", true);
  } catch (e: any) {
    return back(e?.message ?? String(e), true);
  }
}
