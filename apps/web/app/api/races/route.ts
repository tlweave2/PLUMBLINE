import { handleRaceUpload } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handleRaceUpload(await getHub(), req);
}
