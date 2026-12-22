import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sessionSecret } from "./auth";

const sig = (v: string) => createHmac("sha256", sessionSecret()).update("gh-state\n" + v).digest("base64url");

/** A one-time state value, bound to the browser by a short-lived signed cookie, so a forged callback is refused. */
export function newState(next: string): { state: string; cookie: string } {
  const state = randomBytes(18).toString("base64url");
  const v = Buffer.from(JSON.stringify({ s: state, n: next, t: Date.now() })).toString("base64url");
  return { state, cookie: `plm_gh=${v}.${sig(v)}; Path=/api/auth/github; HttpOnly; SameSite=Lax; Max-Age=600` };
}

export function readState(cookieHeader: string | null, state: string | null): { next: string } | undefined {
  const raw = /(?:^|;\s*)plm_gh=([^;]+)/.exec(cookieHeader ?? "")?.[1];
  if (!raw || !state) return undefined;
  const [v, s] = raw.split(".");
  if (!v || !s || s.length !== sig(v).length || !timingSafeEqual(Buffer.from(s), Buffer.from(sig(v)))) return undefined;
  try {
    const j = JSON.parse(Buffer.from(v, "base64url").toString());
    if (j.s !== state || Date.now() - j.t > 600_000) return undefined;
    return { next: String(j.n) };
  } catch {
    return undefined;
  }
}
