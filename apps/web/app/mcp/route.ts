import { handleMcp } from "@plumbline/server";
import { getHub } from "../../lib/hub";

export const dynamic = "force-dynamic";
const handler = async (req: Request) => handleMcp(await getHub(), req);
export { handler as GET, handler as POST, handler as DELETE };
