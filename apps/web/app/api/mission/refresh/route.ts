import { buildMissionRows } from "@onplan/server";
import { getHub } from "../../../../lib/hub";
import { redirect, sameOrigin, sessionSecret } from "../../../../lib/auth";
import { currentUser } from "../../../../lib/auth";
import { githubFor } from "../../../../lib/services";
import { formRoute, withError, SIGNED_OUT } from "../../../../lib/form";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = formRoute(async (req: Request) => {
  const user = await currentUser();
  if (!user) return redirect(withError("/login?next=/mission", SIGNED_OUT), req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  await buildMissionRows(user.id, { hub: await getHub(), githubFor, secret: sessionSecret(), force: true });
  return redirect("/mission?msg=Refreshed.", req);
}, "/mission");
