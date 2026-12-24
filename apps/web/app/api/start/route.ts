import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { formRoute, withError } from "../../../lib/form";
import { TOO_LONG, ideaCookie, ideaFits } from "../../../lib/idea";
import { newProject } from "../../../lib/newproject";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The home page's one box: one press makes the project and starts its plan. Signed out, sign-up comes first and /start does the rest. */
export const POST = formRoute(async (req: Request) => {
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const idea = (new URLSearchParams(await req.text()).get("idea") ?? "").trim();
  if (!idea) return redirect(withError("/", "Say what you're building first."), req);
  if (!ideaFits(idea)) return redirect(withError("/", TOO_LONG), req);
  const user = await userFromRequest(req);
  if (user) return newProject(req, user, new URLSearchParams({ idea }));
  return redirect("/login?mode=signup&next=/start", req, { "set-cookie": ideaCookie(idea, req) });
}, "/");
