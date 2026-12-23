import { markIntroSeen } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { formRoute } from "../../../lib/form";

export const dynamic = "force-dynamic";

/** "Got it" on the first-run cards. */
export const POST = formRoute(async (req: Request) => {
  const user = await userFromRequest(req);
  if (!user) return new Response("Log in first", { status: 401 });
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  await markIntroSeen(await getHub(), user.id);
  return redirect("/new", req);
}, "/new");
