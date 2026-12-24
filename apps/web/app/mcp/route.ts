import { handleMcp } from "@onplan/server";
import { getHub, baseUrl } from "../../lib/hub";
import { githubFor } from "../../lib/services";

export const dynamic = "force-dynamic";
const handler = async (req: Request) => handleMcp(await getHub(), req, { baseUrl: baseUrl(req), github: githubFor });
export { handler as GET, handler as POST, handler as DELETE };
