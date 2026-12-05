import { authorizeUrl } from "@plumbline/server";
import { baseUrl } from "../../../../lib/hub";
import { redirect, safeNext } from "../../../../lib/auth";
import { ghAuth } from "../../../../lib/services";
import { newState } from "../../../../lib/ghstate";
import { rateLimit } from "../../../../lib/ratelimit";

export const dynamic = "force-dynamic";

/** Start "Sign in with GitHub". */
export async function GET(req: Request) {
  const cfg = ghAuth();
  if (!cfg) return redirect("/login?error=" + encodeURIComponent("GitHub sign-in is not set up on this server"), req);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`ghauth:${ip}`, 30, 600_000)) return redirect("/login?error=" + encodeURIComponent("Too many attempts. Wait a few minutes."), req);
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  const { state, cookie } = newState(next);
  return new Response(null, { status: 303, headers: { location: authorizeUrl(cfg, `${baseUrl(req)}/api/auth/github/callback`, state), "set-cookie": cookie } });
}
