import { rateDrift } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** Linked from the 👍/👎 in each drift comment. Idempotent: the last click wins. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ok = await rateDrift(await getHub(), u.searchParams.get("t") ?? "", u.searchParams.get("r") ?? "");
  const html = ok
    ? "<h1>Thanks</h1><p>Your rating helps Plumbline get quieter and more accurate. You can close this tab.</p>"
    : "<h1>Link not recognised</h1><p>This rating link is invalid.</p>";
  return new Response(`<!doctype html><meta charset=utf-8><title>Plumbline</title><body style="font:16px system-ui;max-width:32rem;margin:4rem auto">${html}`, { status: ok ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8" } });
}
