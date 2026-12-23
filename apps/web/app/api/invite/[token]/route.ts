import { acceptInvite } from "@onplan/server";
import { getHub } from "../../../../lib/hub";
import { redirect, sameOrigin, userFromRequest } from "../../../../lib/auth";
import { formRoute, userMessage } from "../../../../lib/form";

export const dynamic = "force-dynamic";

export const POST = formRoute(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  const user = await userFromRequest(req);
  if (!user) return redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`, req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  try {
    const team = await acceptInvite(await getHub(), user.id, token);
    return redirect(`/dashboard/${team.id}?msg=${encodeURIComponent(`You joined ${team.name}.`)}`, req);
  } catch (e: any) {
    return redirect(`/dashboard?err=${encodeURIComponent(userMessage(e))}`, req);
  }
});
