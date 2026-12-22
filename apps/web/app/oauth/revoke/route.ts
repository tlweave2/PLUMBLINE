import { revokeToken } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const token = new URLSearchParams(await req.text()).get("token");
  if (token) await revokeToken(await getHub(), token);
  return new Response(null, { status: 200 }); // RFC 7009: always 200
}
