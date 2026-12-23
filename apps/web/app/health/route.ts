import { healthFeatures } from "@onplan/server";
import { getHub } from "../../lib/hub";

export const dynamic = "force-dynamic";

/** Liveness and readiness for Coolify: the server is up, the database answers, and which features are on. */
export async function GET() {
  try {
    await getHub();
    return Response.json({ status: "ok", ...healthFeatures() });
  } catch (e) {
    return Response.json({ status: "error", ok: false, error: (e as Error).message }, { status: 503 });
  }
}
