import { handleMilestones } from "@onplan/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** Agent token: open milestones with their id, title and check command. */
export async function GET(req: Request) {
  return handleMilestones(await getHub(), req);
}
