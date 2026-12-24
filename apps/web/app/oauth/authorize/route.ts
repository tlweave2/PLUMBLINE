import { NEW_PROJECT, createProject, approve, checkAuthorize, denyRedirect, projectsFor, readConsent, signConsent } from "@onplan/server";
import { getHub, baseUrl } from "../../../lib/hub";
import { rateLimit } from "../../../lib/ratelimit";
import { sessionSecret, userFromRequest, sameOrigin, redirect } from "../../../lib/auth";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const page = (body: string, status = 200) =>
  new Response(
    `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Connect to onplan</title>
<style>body{font:16px/1.5 system-ui;max-width:30rem;margin:3rem auto;padding:0 1rem;color:#1c1c1a}label{display:block;border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin:8px 0}button{font:inherit;padding:9px 14px;border-radius:8px;border:1px solid #2f6f5e;background:#2f6f5e;color:#fff;cursor:pointer}button.n{background:#fff;color:#1c1c1a;border-color:#bbb}small{color:#666}</style>${body}`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" } },
  );

/** Consent screen: who is asking, and which of YOUR projects to give them. */
export async function GET(req: Request) {
  const hub = await getHub();
  const url = new URL(req.url);
  const chk = await checkAuthorize(hub, url.searchParams);
  if (!chk.ok) return chk.redirect ? Response.redirect(chk.redirect, 302) : page(`<h1>Can't connect</h1><p>${esc(chk.message)}</p>`, 400);

  const user = await userFromRequest(req);
  if (!user) return redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`, req);

  const projects = await projectsFor(hub, user.id);
  const blob = signConsent(sessionSecret(), chk.params);
  return page(`<h1>Connect ${esc(chk.clientName)}</h1>
<p><b>${esc(chk.clientName)}</b> wants to work on one onplan project: write its plan with you, read and update it, and claim milestones. If you ask it to plan something new, it makes a new project and moves to that one. It can't see your other projects or your account.</p>
<form method=post action="${esc(baseUrl(req))}/oauth/authorize">
<input type=hidden name=blob value="${esc(blob)}">
${projects.map((p, i) => `<label><input type=radio name=team_id value="${esc(p.id)}" ${i === 0 ? "checked" : ""}> <b>${esc(p.name)}</b>${p.repo ? ` <small>${esc(p.repo)}</small>` : ""}</label>`).join("")}
<label><input type=radio name=team_id value=new ${projects.length ? "" : "checked"}> <b>A new project</b> <small>to plan something new</small></label>
<p><button name=decision value=allow>Allow</button> <button class=n name=decision value=deny>Cancel</button></p>
<small>Signed in as ${esc(user.email)}. Redirects to ${esc(new URL(chk.params.redirect_uri).host)}.</small></form>`);
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return page("<h1>Refused</h1><p>Cross-site request.</p>", 403);
  const user = await userFromRequest(req);
  if (!user) return page("<h1>Session expired</h1><p>Log in and start the connection again.</p>", 401);
  const f = new URLSearchParams(await req.text());
  const params = readConsent(sessionSecret(), f.get("blob") ?? "");
  if (!params) return page("<h1>Expired</h1><p>This request timed out. Start the connection again from Claude.</p>", 400);
  if (f.get("decision") !== "allow") return Response.redirect(denyRedirect(params), 302);
  try {
    const hub = await getHub();
    const picked = f.get("team_id") ?? "";
    if (picked === "new" && !rateLimit(`proj:${user.id}`, 20, 3_600_000)) return page("<h1>Can't connect</h1><p>Too many projects created. Try later.</p>", 429);
    // Named from the idea once planning starts.
    const teamId = picked === "new" ? (await createProject(hub, user.id, NEW_PROJECT)).team.id : picked;
    return Response.redirect(await approve(hub, user.id, teamId, params), 302);
  } catch (e: any) {
    return page(`<h1>Can't connect</h1><p>${esc(e.message)}</p>`, 403);
  }
}
