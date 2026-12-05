import { metrics, metricsMarkdown } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** Owner-only: set PLUMBLINE_ADMIN_TOKEN and send it as a bearer token. Add ?format=md for a pasteable table. */
export async function GET(req: Request) {
  const admin = process.env.PLUMBLINE_ADMIN_TOKEN;
  if (!admin || req.headers.get("authorization") !== `Bearer ${admin}`) return Response.json({ error: "unauthorized" }, { status: 401 });
  const m = await metrics(await getHub());
  return new URL(req.url).searchParams.get("format") === "md"
    ? new Response(metricsMarkdown(m), { headers: { "content-type": "text/markdown; charset=utf-8" } })
    : Response.json(m);
}
