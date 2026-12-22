import { handlePlanCheck } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handlePlanCheck(await getHub(), req);
}
