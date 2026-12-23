import { NextResponse, type NextRequest } from "next/server";
import { canonicalUrl } from "./lib/canonical";

/** One address for the site: www.onplan.dev and onplan.dev don't share a login cookie, so pages always open on ONPLAN_PUBLIC_URL. */
export function proxy(req: NextRequest) {
  const to = canonicalUrl(req.method, req.headers, req.nextUrl.pathname, req.nextUrl.search);
  return to ? NextResponse.redirect(to, 308) : NextResponse.next();
}
