import { tokenEndpoint } from "@plumbline/server";
import { getHub } from "../../../lib/hub";
import { rateLimit } from "../../../lib/ratelimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`tok:${ip}`, 120, 60_000)) return Response.json({ error: "temporarily_unavailable" }, { status: 429 });
  const text = await req.text();
  const form = (req.headers.get("content-type") ?? "").includes("json") ? new URLSearchParams(Object.entries(JSON.parse(text || "{}")).map(([k, v]) => [k, String(v)])) : new URLSearchParams(text);
  const r = await tokenEndpoint(await getHub(), form, req.headers.get("authorization") ?? undefined);
  return Response.json(r.json, { status: r.status, headers: { "cache-control": "no-store", pragma: "no-cache" } });
}
