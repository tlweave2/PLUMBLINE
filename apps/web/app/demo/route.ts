import { ensureDemo, DEMO_SLUG } from "@plumbline/server";
import { getHub } from "../../lib/hub";
import { redirect } from "../../lib/auth";

export const dynamic = "force-dynamic";

/** A public sample project, no sign-up needed. */
export async function GET(req: Request) {
  await ensureDemo(await getHub());
  return redirect(`/t/${DEMO_SLUG}`, req);
}
