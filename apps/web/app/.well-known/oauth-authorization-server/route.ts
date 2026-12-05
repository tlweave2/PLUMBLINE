import { authServerMetadata } from "@plumbline/server";
import { baseUrl } from "../../../lib/hub";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => Response.json(authServerMetadata(baseUrl(req)), { headers: { "access-control-allow-origin": "*" } });
