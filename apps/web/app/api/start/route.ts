import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { formRoute, withError } from "../../../lib/form";
import { TOO_LONG, ideaCookie, ideaFits } from "../../../lib/idea";

export const dynamic = "force-dynamic";

/** The home page's one box: keep the idea and go to New project, by way of sign-up when needed. */
export const POST = formRoute(async (req: Request) => {
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const idea = (new URLSearchParams(await req.text()).get("idea") ?? "").trim();
  if (!ideaFits(idea)) return redirect(withError("/", TOO_LONG), req);
  const to = (await userFromRequest(req)) ? "/new" : "/login?mode=signup&next=/new";
  return redirect(to, req, idea ? { "set-cookie": ideaCookie(idea, req) } : {});
}, "/");
