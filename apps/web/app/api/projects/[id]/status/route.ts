import { openTask, serverAiOn, isMember, jobLabel, jobMessage, planModelInfo, planNow, runSpend } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { userFromRequest } from "../../../../../lib/auth";
import { turnOf } from "../../../../p/[id]/task";

export const dynamic = "force-dynamic";

/** Where a project's plan is, for the page that waits on it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await userFromRequest(req);
  if (!user) return Response.json({ error: "Log in first" }, { status: 401 });
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) return Response.json({ error: "Not found" }, { status: 404 });
  const { job, view } = await planNow(hub, id);
  return Response.json({ phase: view?.state.phase ?? null, turn: turnOf(view?.state.phase, view && (await openTask(hub, id))), job: job ? { id: job.id, label: jobLabel(job), status: job.status } : null, spent: view && serverAiOn() ? `$${runSpend(view).toFixed(2)} of $${planModelInfo().budgetUsd.toFixed(2)}` : null, message: job ? jobMessage(job) : "" }, { headers: { "cache-control": "no-store" } });
}
