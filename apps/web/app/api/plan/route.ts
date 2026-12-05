import { handlePlanApi } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";
const handler = async (req: Request) => handlePlanApi(await getHub(), req);
export { handler as GET, handler as PUT };
