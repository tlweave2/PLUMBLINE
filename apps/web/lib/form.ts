import { SESSION_COOKIE, cookieValue, readSession } from "@onplan/server";
import { baseUrl } from "./hub";
import { redirect, sameOrigin, sessionSecret } from "./auth";

export const SERVER_ERROR = "Something went wrong on the server, so this may not have been saved. Try again in a minute.";
export const SIGNED_OUT = "You were signed out, so nothing was saved. Log in and try again.";
export const REFUSED = "This page was open at a different address, so nothing was saved. Reload the page and try again.";

/** Text for the page. Our own errors are written for people; database, network and coding errors are logged and replaced. */
export function userMessage(e: unknown): string {
  const ours = e instanceof Error && e.name === "Error" && (e as { code?: unknown }).code === undefined;
  if (ours && e.message) return e.message;
  console.error(`[error] ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
  return SERVER_ERROR;
}

/** A person's browser posting a form, as opposed to an API or MCP client. */
const fromBrowser = (req: Request) => (req.headers.get("accept") ?? "").includes("text/html") && !/^bearer /i.test(req.headers.get("authorization") ?? "");

/** The page the form was on, as a path on this site. */
function formPage(req: Request, fallback: string): string {
  try {
    const u = new URL(req.headers.get("referer") ?? "");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (u.host !== host && u.origin !== baseUrl(req)) return fallback;
    for (const k of ["msg", "err", "error"]) u.searchParams.delete(k);
    return u.pathname + u.search;
  } catch {
    return fallback;
  }
}

export const withError = (path: string, message: string) => `${path}${path.includes("?") ? "&" : "?"}err=${encodeURIComponent(message)}`;

const clip = (s: string | null) => (s === null ? "none" : s.replace(/[^\x21-\x7e]/g, "?").slice(0, 120));

function hasSession(req: Request): boolean {
  try { return !!readSession(cookieValue(req.headers.get("cookie"), SESSION_COOKIE), sessionSecret()); } catch { return false; }
}

function outcome(res: Response): string {
  const to = res.headers.get("location");
  if (!to) return String(res.status);
  try {
    const u = new URL(to);
    const err = u.searchParams.get("err") ?? u.searchParams.get("error");
    return `${res.status} ${u.pathname.replace(/^\/invite\/.*/, "/invite/[token]")}${err ? ` err=${JSON.stringify(err.slice(0, 300))}` : ""}`;
  } catch {
    return String(res.status);
  }
}

/**
 * Wraps a route that browsers post forms to. Every post logs one line (never cookies, tokens or what was typed), and a
 * refusal or a crash goes back to the page with a message instead of a bare text page. API clients keep the plain status.
 */
export function formRoute<C>(handler: (req: Request, ctx: C) => Promise<Response>, fallback = "/dashboard") {
  return async (req: Request, ctx: C): Promise<Response> => {
    let res: Response;
    let error = "";
    try {
      res = await handler(req, ctx);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      res = new Response(userMessage(e), { status: 500 });
    }
    if (res.status >= 400 && fromBrowser(req)) {
      const page = formPage(req, fallback);
      if (res.status === 401) res = redirect(withError(`/login?next=${encodeURIComponent(page)}`, SIGNED_OUT), req);
      else if (res.status === 403) res = redirect(withError(page, REFUSED), req);
      else if (res.status === 404) res = redirect(withError("/dashboard", "That project isn't here, or you don't have access to it."), req);
      else res = redirect(withError(page, await res.text()), req);
    }
    const h = req.headers;
    console.log(`[form] route=${new URL(req.url).pathname.replace(/^\/api\/invite\/.*/, "/api/invite/[token]")} session=${hasSession(req) ? "yes" : "no"} same_origin=${sameOrigin(req) ? "yes" : "no"} origin=${clip(h.get("origin"))} host=${clip(h.get("host"))} forwarded_host=${clip(h.get("x-forwarded-host"))} -> ${outcome(res)}${error ? ` error=${JSON.stringify(error.slice(0, 300))}` : ""}`);
    return res;
  };
}
