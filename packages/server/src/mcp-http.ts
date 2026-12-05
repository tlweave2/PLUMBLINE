import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "@plumbline/mcp";
import type { Hub } from "./hub.js";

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
export async function handleMcp(hub: Hub, req: Request): Promise<Response> {
  const token = bearer(req);
  const team = token ? await hub.teamByToken(token) : undefined;
  if (!team) {
    return json(401, { error: "Missing or invalid team token. Send 'Authorization: Bearer plm_...'." }, { "www-authenticate": 'Bearer realm="plumbline"' });
  }
  const server = createServer(hub.backendFor(team), { defaultAuthor: "agent" });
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
  const token = bearer(req);
  const team = token ? await hub.teamByToken(token) : undefined;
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
