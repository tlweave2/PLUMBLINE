import { cookieValue } from "@onplan/server";
import { redirect, userFromRequest } from "../../lib/auth";
import { formRoute } from "../../lib/form";
import { IDEA_COOKIE, decodeIdea } from "../../lib/idea";
import { newProject } from "../../lib/newproject";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Where sign-up and log-in continue after the home page's Start. It acts only on the idea cookie, which only that button
 * sets (another site can't: /api/start refuses it), and making the project clears the cookie, so a reload makes nothing.
 */
export const GET = formRoute(async (req: Request) => {
  const idea = decodeIdea(cookieValue(req.headers.get("cookie"), IDEA_COOKIE)).trim();
  const user = await userFromRequest(req);
  if (!user) return redirect("/login?next=/start", req);
  return idea ? newProject(req, user, new URLSearchParams({ idea })) : redirect("/new", req);
}, "/new");
