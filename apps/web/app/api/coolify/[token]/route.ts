import { handleCoolifyNotification } from "@plumbline/server";
import { getHub } from "../../../../lib/hub";
import { sessionSecret } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

/** Coolify deploy notification: the URL token is the credential; the body is never trusted (DEC-43). */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = await handleCoolifyNotification(await getHub(), token, { sessionSecret: sessionSecret() });
  return ok ? Response.json({ ok: true }) : Response.json({ error: "not found" }, { status: 404 });
}
