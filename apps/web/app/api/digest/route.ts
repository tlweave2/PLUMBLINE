import { timingSafeEqual } from "node:crypto";
import { sendAllDigests } from "@onplan/server";
import { readEnv } from "@onplan/core";
import { baseUrl, getHub } from "../../../lib/hub";
import { digestDeps } from "../../../lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Run once a day from any scheduler: POST with `Authorization: Bearer $ONPLAN_ADMIN_TOKEN`. Each project is sent at most once per 20 hours. */
export async function POST(req: Request) {
  const admin = readEnv("ADMIN_TOKEN");
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${admin}`;
  if (!admin || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return Response.json({ error: "unauthorized" }, { status: 401 });
  const results = await sendAllDigests(await getHub(), digestDeps(baseUrl(req)));
  return Response.json({ projects: results.length, sent: results.filter((r) => r.result.sent.length).length, results: results.map((r) => ({ team: r.team, ...r.result })) });
}
