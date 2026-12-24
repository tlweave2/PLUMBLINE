import { memberOf } from "../../../../../lib/auth";
import { clearToken } from "../../../../../lib/flash";

export const dynamic = "force-dynamic";

/** The page has shown a new agent token: drop the cookie that carried it. A page can't clear a cookie itself while it renders. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await memberOf(req, id);
  return m instanceof Response ? m : new Response(null, { status: 204, headers: clearToken(id) });
}
