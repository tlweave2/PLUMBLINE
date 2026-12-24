import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { formRoute, withError, SIGNED_OUT } from "../../../lib/form";
import { newProject } from "../../../lib/newproject";
import { readPlanForm } from "../../../lib/startplan";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** New project: make it from an idea or a repo and start the planner. */
export const POST = formRoute(async (req: Request) => {
  const user = await userFromRequest(req);
  if (!user) return redirect(withError("/login?next=/new", SIGNED_OUT), req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const { f, files } = await readPlanForm(req);
  return newProject(req, user, f, files);
}, "/new");
