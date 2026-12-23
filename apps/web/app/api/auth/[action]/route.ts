import { logIn, signUp } from "@onplan/server";
import { getHub } from "../../../../lib/hub";
import { dropSession, redirect, safeNext, sameOrigin, setSession } from "../../../../lib/auth";
import { rateLimit } from "../../../../lib/ratelimit";
import { formRoute, userMessage } from "../../../../lib/form";

export const dynamic = "force-dynamic";

export const POST = formRoute(async (req: Request, { params }: { params: Promise<{ action: string }> }) => {
  const { action } = await params;
  if (!sameOrigin(req)) return new Response("Cross-site request refused", { status: 403 });
  if (action === "logout") return redirect("/", req, { "set-cookie": dropSession(req) });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`auth:${ip}`, 20, 600_000)) return redirect("/login?error=" + encodeURIComponent("Too many attempts. Wait a few minutes."), req);
  const f = new URLSearchParams(await req.text());
  const next = safeNext(f.get("next"));
  const back = (msg: string, mode: string) => redirect(`/login?mode=${mode}&next=${encodeURIComponent(next)}&error=${encodeURIComponent(msg)}`, req);
  const hub = await getHub();
  try {
    if (action === "signup") {
      const u = await signUp(hub, f.get("email") ?? "", f.get("password") ?? "");
      return redirect(next, req, { "set-cookie": setSession(u.id, req) });
    }
    if (action === "login") {
      const u = await logIn(hub, f.get("email") ?? "", f.get("password") ?? "");
      return u ? redirect(next, req, { "set-cookie": setSession(u.id, req) }) : back("Wrong email or password", "login");
    }
  } catch (e: any) {
    return back(userMessage(e), action);
  }
  return new Response("Not found", { status: 404 });
}, "/login");
