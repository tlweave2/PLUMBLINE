import { healthFeatures } from "@onplan/server";

export const dynamic = "force-dynamic";

/** What this deployment has configured. Booleans and safe labels only, never values. Used by scripts/check-live.mjs. */
export async function GET() {
  return Response.json(healthFeatures());
}
