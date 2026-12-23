import { handleCheckReport } from "@onplan/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** Agent token: the stop hook reports a milestone check result (never ticks a milestone). */
export async function POST(req: Request) {
  return handleCheckReport(await getHub(), req);
}
