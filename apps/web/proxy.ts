import { NextResponse, type NextRequest } from "next/server";
import { canonicalUrl } from "@onplan/core";

/** One address for the site: www.onplan.dev and onplan.dev don't share a login cookie, so pages always open on ONPLAN_PUBLIC_URL. */
export function proxy(req: NextRequest) {
  const to = canonicalUrl(req.method, req.headers, req.nextUrl.pathname, req.nextUrl.search);
  if (to) return NextResponse.redirect(to, 308);
  const res = NextResponse.next();
  // The New project page has shown the idea carried through sign-up, and a page can't clear a cookie itself.
  if (req.method === "GET" && req.nextUrl.pathname === "/new" && req.cookies.has("plm_idea") && req.cookies.has("plm_session")) res.headers.append("set-cookie", "plm_idea=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
  return res;
}
