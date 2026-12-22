import { getHub, baseUrl } from "../../../lib/hub";
import { readEnv } from "@onplan/core";
import { rateLimit } from "../../../lib/ratelimit";

export const dynamic = "force-dynamic";

/** Create a team. Returns the agent token ONCE; only its hash is stored. */
export async function POST(req: Request) {
  if (readEnv("OPEN_TEAMS") !== "1") return Response.json({ error: "Sign up at /login to create a project, or set ONPLAN_OPEN_TEAMS=1 to allow anonymous creation (scripts and local testing)." }, { status: 403 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`teams:${ip}`, 10, 3_600_000)) return Response.json({ error: "Too many teams created from this address. Try again later." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name : "";
  const repo = typeof body.repo === "string" && /^[\w.-]+\/[\w.-]+$/.test(body.repo.trim()) ? body.repo.trim() : undefined;
  try {
    const { team, token } = await (await getHub()).createTeam(name, repo);
    const base = baseUrl(req);
    return Response.json({
      team: { name: team.name, slug: team.slug },
      token,
      pageUrl: `${base}/t/${team.slug}`,
      mcpUrl: `${base}/mcp`,
      setup: {
        claudeCode: `claude mcp add --transport http onplan ${base}/mcp --header "Authorization: Bearer ${token}"`,
        push: `ONPLAN_URL=${base} ONPLAN_TOKEN=${token} onplan-mcp push`,
      },
    }, { status: 201 });
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
