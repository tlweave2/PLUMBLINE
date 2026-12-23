import { activeRunView, isMember, jobLabel, jobMessage, latestJob } from "@onplan/server";
import { getHub } from "../../../../../lib/hub";
import { userFromRequest } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

/** Where a project's plan is, for the page that waits on it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await userFromRequest(req);
  if (!user) return Response.json({ error: "Log in first" }, { status: 401 });
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) return Response.json({ error: "Not found" }, { status: 404 });
  const [view, job] = [await activeRunView(hub, id), await latestJob(hub, id)];
  return Response.json({ phase: view?.state.phase ?? null, job: job ? { id: job.id, label: jobLabel(job), status: job.status } : null, message: job ? jobMessage(job) : "" }, { headers: { "cache-control": "no-store" } });
}
