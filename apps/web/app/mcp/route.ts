import { handleMcp } from "@onplan/server";
import { getHub, baseUrl } from "../../lib/hub";
import { connectApp, githubFor } from "../../lib/services";

export const dynamic = "force-dynamic";
const handler = async (req: Request) => {
  const hub = await getHub();
  // start_plan with a repo links it the way the Repo step does.
  return handleMcp(hub, req, { baseUrl: baseUrl(req), github: githubFor, linkRepo: (userId, teamId, repo) => connectApp(hub, userId, teamId, repo) });
};
export { handler as GET, handler as POST, handler as DELETE };
