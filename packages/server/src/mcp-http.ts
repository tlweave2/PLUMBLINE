import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "@onplan/mcp";
import type { Hub, Team } from "./hub.js";
import { connectionFor, verifyAccessToken, challengeHeader } from "./oauth.js";
import { planningFor } from "./planmcp.js";
import type { GithubApi } from "./github.js";

export function bearer(req: Request): string | undefined {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m?.[1];
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

/**
 * Remote MCP endpoint (Streamable HTTP, stateless). The bearer token picks the
 * team; every request gets a fresh server so nothing leaks between teams.
 */
/** A bearer is either a project's agent token (plm_...) or an OAuth access token from a Claude connector (plmat_...). */
export async function resolveBearer(hub: Hub, token: string | undefined): Promise<Team | undefined> {
  if (!token) return undefined;
  return token.startsWith("plmat_") ? verifyAccessToken(hub, token) : hub.teamByToken(token);
}

export async function handleMcp(hub: Hub, req: Request, opts: { baseUrl?: string; github?: (team: Team) => GithubApi; linkRepo?: (userId: string, teamId: string, repo: string) => Promise<void> } = {}): Promise<Response> {
  const token = bearer(req);
  // Planning needs a person who signed in: an agent token stands for a project, not for anyone.
  const conn = token?.startsWith("plmat_") ? await connectionFor(hub, token) : undefined;
  const team = conn?.team ?? (await resolveBearer(hub, token));
  const base = (opts.baseUrl ?? new URL(req.url).origin).replace(/\/$/, "");
  if (!team) {
    return json(401, { error: "Missing or invalid token. Connect through Claude's connector flow, or send 'Authorization: Bearer plm_...'." }, { "www-authenticate": challengeHeader(base) });
  }
  const server = createServer(hub.backendFor(team), { defaultAuthor: "agent", ...(conn ? { planning: planningFor(hub, conn, { baseUrl: base, github: opts.github, linkRepo: opts.linkRepo }) } : {}) });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // response is fully built (JSON mode) by the time handleRequest resolves
    void server.close();
  }
}

/** REST helpers used by the CLI (`push` / `pull`) and the web app. */
export async function handlePlanApi(hub: Hub, req: Request): Promise<Response> {
  const team = await resolveBearer(hub, bearer(req));
  if (!team) return json(401, { error: "Missing or invalid team token" });
  if (req.method === "PUT") {
    const md = await req.text();
    try {
      const r = await hub.pushPlan(team, md);
      return json(200, { ok: true, ...r });
    } catch (e: any) {
      return json(400, { error: e.message });
    }
  }
  if (req.method === "GET") {
    try {
      const { md } = await hub.merged((await hub.teamById(team.id))!);
      return new Response(md, { headers: { "content-type": "text/markdown; charset=utf-8" } });
    } catch (e: any) {
      return json(404, { error: e.message });
    }
  }
  return json(405, { error: "Use GET or PUT" });
}
