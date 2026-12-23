import { handleMilestoneCheck } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { githubFor } from "../../../lib/services";

export const dynamic = "force-dynamic";

/** Agent token: the repo's CI posts command check results. */
export async function POST(req: Request) {
  const hub = await getHub();
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const team = token ? await hub.teamByToken(token) : undefined;
  return handleMilestoneCheck(hub, req, { github: team ? githubFor(team) : undefined });
}
