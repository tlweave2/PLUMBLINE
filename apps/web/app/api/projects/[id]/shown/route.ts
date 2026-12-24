import { memberOf } from "../../../../../lib/auth";
import { clearOnce, isOnce } from "../../../../../lib/flash";

export const dynamic = "force-dynamic";

/** The page has shown a one-time secret: drop the cookie that carried it. A page can't clear a cookie itself while it renders. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await memberOf(req, id);
  if (m instanceof Response) return m;
  const what = new URL(req.url).searchParams.get("what");
  return isOnce(what) ? new Response(null, { status: 204, headers: clearOnce(what, id) }) : new Response("Unknown", { status: 400 });
}
