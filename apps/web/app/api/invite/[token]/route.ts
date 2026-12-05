import { acceptInvite } from "@plumbline/server";
import { getHub } from "../../../../lib/hub";
import { redirect, sameOrigin, userFromRequest } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await userFromRequest(req);
  if (!user) return redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`, req);
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  try {
    const team = await acceptInvite(await getHub(), user.id, token);
    return redirect(`/dashboard/${team.id}?msg=${encodeURIComponent(`You joined ${team.name}.`)}`, req);
  } catch (e: any) {
    return redirect(`/dashboard?err=${encodeURIComponent(e.message)}`, req);
  }
}
