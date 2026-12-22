import { buildMissionRows } from "@plumbline/server";
import { getHub } from "../../../../lib/hub";
import { redirect, sessionSecret } from "../../../../lib/auth";
import { currentUser } from "../../../../lib/auth";
import { githubFor } from "../../../../lib/services";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return redirect("/login?next=/mission", req);
  await buildMissionRows(user.id, { hub: await getHub(), githubFor, secret: sessionSecret(), force: true });
  return redirect("/mission?msg=Refreshed.", req);
}
