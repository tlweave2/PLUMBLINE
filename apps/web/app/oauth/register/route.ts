import { registerClient } from "@plumbline/server";
import { getHub } from "../../../lib/hub";
import { rateLimit } from "../../../lib/ratelimit";

export const dynamic = "force-dynamic";

/** Dynamic client registration (RFC 7591): how Claude registers itself when you add the connector. */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`reg:${ip}`, 30, 3_600_000)) return Response.json({ error: "temporarily_unavailable" }, { status: 429 });
  const body = await req.json().catch(() => null);
  const r = await registerClient(await getHub(), body);
  return Response.json(r.json, { status: r.status, headers: { "cache-control": "no-store" } });
}
