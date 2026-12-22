import { runPlanStep } from "@plumbline/server";
import { getHub } from "../../../../../lib/hub";
import { memberOf, redirect } from "../../../../../lib/auth";
import { getPlanLlm, getSecondLlm, githubFor } from "../../../../../lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const { team } = m;
  const hub = await getHub();
  const f = new URLSearchParams(await req.text());
  const step = f.get("step") ?? "";
  const payload: Record<string, unknown> = {};
  const answers: Record<string, string> = {};
  const accept: Record<string, string> = {};
  for (const [k, v] of f.entries()) {
    if (k === "step") continue;
    if (k.startsWith("q_")) answers[k.slice(2)] = v;
    else if (k.startsWith("answer_text_")) answers[k.slice(12)] = v;
    else if (k.startsWith("answer_")) { if (!answers[k.slice(7)]) answers[k.slice(7)] = v; }
    else if (k.startsWith("accept_")) accept[k.slice(7)] = v;
    else payload[k] = v;
  }
  if (Object.keys(answers).length) payload.answers = answers;
  if (Object.keys(accept).length) payload.accept = accept;
  const back = (msg: string, err = false) => redirect(`/dashboard/${id}/plan?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`, req);
  try {
    const r = await runPlanStep(hub, id, step, payload, { github: githubFor(team), llm: getPlanLlm(), secondLlm: getSecondLlm() });
    return back(r.message);
  } catch (e: any) {
    return back(e?.message ?? String(e), true);
  }
}
