import { readEnv } from "@onplan/core";

/** Machines call these on whatever host they were given, so they are never redirected. */
const FIXED = [/^\/api\/health$/, /^\/health$/, /^\/mcp(\/|$)/, /^\/\.well-known\//, /^\/oauth\//];

/** Where a page view on the wrong host should go, or undefined to serve it here. */
export function canonicalUrl(method: string, headers: Headers, path: string, search: string, env: Record<string, string | undefined> = process.env): string | undefined {
  const pub = readEnv("PUBLIC_URL", env);
  if (!pub || (method !== "GET" && method !== "HEAD") || headers.has("authorization") || FIXED.some((r) => r.test(path))) return undefined;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  let base: URL;
  try { base = new URL(pub); } catch { return undefined; }
  if (!host || host.toLowerCase() === base.host) return undefined;
  return `${base.origin}${path}${search}`;
}
