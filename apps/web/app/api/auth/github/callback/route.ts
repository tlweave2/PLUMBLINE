import { exchangeCode, fetchProfile, signInWithGithub } from "@onplan/server";
import { baseUrl, getHub } from "../../../../../lib/hub";
import { redirect, sessionSecret, setSession, userFromRequest } from "../../../../../lib/auth";
import { ghAuth } from "../../../../../lib/services";
import { readState } from "../../../../../lib/ghstate";

export const dynamic = "force-dynamic";

const clear = "plm_gh=; Path=/api/auth/github; HttpOnly; SameSite=Lax; Max-Age=0";

export async function GET(req: Request) {
  const cfg = ghAuth();
  const fail = (m: string) => redirect("/login?error=" + encodeURIComponent(m), req, { "set-cookie": clear });
  if (!cfg) return fail("GitHub sign-in is not set up on this server");
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return fail("GitHub sign-in was cancelled");
  const st = readState(req.headers.get("cookie"), q.get("state"));
  if (!st || !q.get("code")) return fail("That sign-in link expired. Try again.");
  try {
    const { token, expiresInSec } = await exchangeCode(cfg, q.get("code")!, `${baseUrl(req)}/api/auth/github/callback`);
    const profile = await fetchProfile(cfg, token);
    const user = await signInWithGithub(await getHub(), profile, token, expiresInSec, sessionSecret(), (await userFromRequest(req))?.id);
    return redirect(st.next, req, { "set-cookie": [setSession(user.id, req), clear] });
  } catch (e: any) {
    return fail(e.message ?? "GitHub sign-in failed");
  }
}
