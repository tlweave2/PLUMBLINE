import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE, cookieValue, readSession, userById, makeSession, sessionCookieHeader, clearSessionCookie, isMember, type User, type Team } from "@onplan/server";
import { readEnv } from "@onplan/core";
import { getHub, baseUrl } from "./hub";

const g = globalThis as unknown as { __plmDevSecret?: string };

export function sessionSecret(): string {
  const s = readEnv("SESSION_SECRET");
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("ONPLAN_SESSION_SECRET must be set to a random string of 16+ characters");
  return (g.__plmDevSecret ??= randomBytes(24).toString("hex")); // dev only: sessions reset on restart
}

export async function currentUser(): Promise<User | undefined> {
  const id = readSession((await cookies()).get(SESSION_COOKIE)?.value, sessionSecret());
  return id ? userById(await getHub(), id) : undefined;
}

export async function userFromRequest(req: Request): Promise<User | undefined> {
  const id = readSession(cookieValue(req.headers.get("cookie"), SESSION_COOKIE), sessionSecret());
  return id ? userById(await getHub(), id) : undefined;
}

const secure = (req?: Request) => baseUrl(req).startsWith("https:");
export const setSession = (userId: string, req?: Request) => sessionCookieHeader(makeSession(userId, sessionSecret()), secure(req));
export const dropSession = (req?: Request) => clearSessionCookie(secure(req));

/** Browsers always send Origin on form POSTs. Refuse state changes from any other site. */
export function sameOrigin(req: Request): boolean {
  const o = req.headers.get("origin");
  if (!o) return false;
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(o).host === host || new URL(o).origin === baseUrl(req);
  } catch {
    return false;
  }
}

/** Only allow same-site relative redirects after login. */
export const safeNext = (n: string | null | undefined) => (n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/dashboard");

export function redirect(to: string, req: Request, headers: Record<string, string | string[]> = {}): Response {
  const h = new Headers({ location: new URL(to, baseUrl(req) + "/").toString() });
  for (const [k, v] of Object.entries(headers)) for (const x of Array.isArray(v) ? v : [v]) h.append(k, x);
  return new Response(null, { status: 303, headers: h });
}

export async function memberOf(req: Request, teamId: string): Promise<{ user: User; team: Team } | Response> {
  const user = await userFromRequest(req);
  if (!user) return new Response("Log in first", { status: 401 });
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  const hub = await getHub();
  if (!(await isMember(hub, user.id, teamId))) return new Response("Not found", { status: 404 });
  return { user, team: (await hub.teamById(teamId))! };
}
