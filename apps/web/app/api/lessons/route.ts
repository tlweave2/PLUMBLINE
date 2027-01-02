import { forgetLessons } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { redirect, sameOrigin, userFromRequest } from "../../../lib/auth";
import { formRoute } from "../../../lib/form";

export const dynamic = "force-dynamic";

/** "Forget what onplan learned" (DEC-111): deletes this account's lessons from earlier plans, then goes back. */
export const POST = formRoute(async (req: Request) => {
  const user = await userFromRequest(req);
  if (!user) return new Response("Log in first", { status: 401 });
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  await forgetLessons(await getHub(), user.id);
  const back = new URL(req.url).searchParams.get("back") ?? "";
  return redirect(/^\/p\/[A-Za-z0-9_-]+$/.test(back) ? back : "/new", req);
}, "/new");
