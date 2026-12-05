import { DEMO_SLUG, ensureDemo, renderAtom } from "@plumbline/server";
import { getHub, baseUrl } from "../../../../lib/hub";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hub = await getHub();
  if (slug === DEMO_SLUG) await ensureDemo(hub);
  const team = await hub.teamBySlug(slug);
  if (!team) return new Response("Not found", { status: 404 });
  const b = baseUrl(req);
  const items = (await hub.activity(team.id, 40)).map((a) => ({ at: a.at, title: a.title, detail: a.detail }));
  return new Response(renderAtom(team.name, `${b}/t/${slug}`, `${b}/t/${slug}/feed.xml`, items), { headers: { "content-type": "application/atom+xml; charset=utf-8" } });
}
