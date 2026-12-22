import { getHub } from "../../lib/hub";

export const dynamic = "force-dynamic";

/** Liveness and readiness for Coolify: the server is up and the database answers. */
export async function GET() {
  try {
    await getHub();
    return Response.json({ status: "ok", ok: true });
  } catch (e) {
    return Response.json({ status: "error", ok: false, error: (e as Error).message }, { status: 503 });
  }
}
