import { parseRepoInput } from "@onplan/server";
import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { formRoute, withError, SIGNED_OUT } from "../../../lib/form";
import { toNew } from "../../../lib/idea";

export const dynamic = "force-dynamic";

/** Quick start is now part of the New project page. This keeps old links and scripts going to the right place. */
export const POST = formRoute(async (req: Request) => {
  if (!(await userFromRequest(req))) return redirect(withError("/login?next=/new", SIGNED_OUT), req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const f = new URLSearchParams(await req.text());
  const typed = (f.get("repo") || f.get("repo_pick") || "").trim();
  return toNew(req, "", parseRepoInput(typed) ?? typed);
}, "/new");
