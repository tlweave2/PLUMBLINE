import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Hub, Team } from "./hub.js";
import { isMember } from "./accounts.js";

/**
 * OAuth 2.1 authorization server for Claude custom connectors (remote MCP):
 * authorization code + PKCE (S256), dynamic client registration (RFC 7591),
 * authorization-server metadata (RFC 8414) and protected-resource metadata (RFC 9728).
 * A connection is bound to ONE project, picked by the user on the consent screen.
 */

const rand = (n: number) => randomBytes(n).toString("base64url");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export const ACCESS_TTL_S = 3600;
export const REFRESH_TTL_S = 30 * 24 * 3600;
const CODE_TTL_S = 600;

export const resourceMetadata = (base: string) => ({
  resource: `${base}/mcp`,
  authorization_servers: [base],
  bearer_methods_supported: ["header"],
  scopes_supported: ["onplan"],
  resource_name: "onplan",
});

export const authServerMetadata = (base: string) => ({
  issuer: base,
  authorization_endpoint: `${base}/oauth/authorize`,
  token_endpoint: `${base}/oauth/token`,
  registration_endpoint: `${base}/oauth/register`,
  revocation_endpoint: `${base}/oauth/revoke`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
  scopes_supported: ["onplan"],
});

export const challengeHeader = (base: string) => `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`;

/* ---------------------------- registration ---------------------------- */

function okRedirect(u: unknown): u is string {
  if (typeof u !== "string" || u.length > 500) return false;
  try {
    const x = new URL(u);
    if (x.hash) return false;
    return x.protocol === "https:" || (x.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(x.hostname));
  } catch {
    return false;
  }
}

export async function registerClient(hub: Hub, body: any): Promise<{ status: number; json: Record<string, unknown> }> {
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > 5 || !uris.every(okRedirect)) {
    return { status: 400, json: { error: "invalid_redirect_uri", error_description: "redirect_uris must be 1 to 5 https URLs (or localhost http URLs) without fragments" } };
  }
  const method = body?.token_endpoint_auth_method ?? "none";
  if (!["none", "client_secret_post", "client_secret_basic"].includes(method)) return { status: 400, json: { error: "invalid_client_metadata", error_description: "unsupported token_endpoint_auth_method" } };
  const name = typeof body?.client_name === "string" && body.client_name.trim() ? body.client_name.trim().slice(0, 100) : "Unnamed client";
  const clientId = `plmc_${rand(16)}`;
  const secret = method === "none" ? undefined : `plms_${rand(24)}`;
  await hub.db.query(`insert into oauth_clients (client_id, secret_hash, name, redirect_uris, created_at) values ($1,$2,$3,$4,$5)`, [clientId, secret ? sha(secret) : null, name, JSON.stringify(uris), iso(hub.now())]);
  await hub.event(null, "oauth_client_registered", { name });
  return {
    status: 201,
    json: { client_id: clientId, ...(secret ? { client_secret: secret } : {}), client_id_issued_at: Math.floor(hub.now().getTime() / 1000), client_name: name, redirect_uris: uris, token_endpoint_auth_method: method, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] },
  };
}

/* ----------------------------- authorize ----------------------------- */

export interface AuthorizeParams {
  client_id: string;
  redirect_uri: string;
  state?: string;
  code_challenge: string;
  scope?: string;
}
export type AuthorizeCheck =
  | { ok: true; clientName: string; params: AuthorizeParams }
  | { ok: false; message: string; redirect?: string };

function withParams(uri: string, p: Record<string, string | undefined>) {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(p)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

export async function checkAuthorize(hub: Hub, q: URLSearchParams): Promise<AuthorizeCheck> {
  const clientId = q.get("client_id") ?? "";
  const redirect = q.get("redirect_uri") ?? "";
  const rows = clientId ? await hub.db.query(`select name, redirect_uris from oauth_clients where client_id = $1`, [clientId]) : [];
  if (!rows.length) return { ok: false, message: "Unknown client. The app that sent you here is not registered." };
  const uris: string[] = JSON.parse(rows[0].redirect_uris);
  if (!uris.includes(redirect)) return { ok: false, message: "This redirect address was not registered for the app." };
  const state = q.get("state") ?? undefined;
  const fail = (error: string, description: string) => ({ ok: false as const, message: description, redirect: withParams(redirect, { error, error_description: description, state }) });
  if (q.get("response_type") !== "code") return fail("unsupported_response_type", "response_type must be code");
  const challenge = q.get("code_challenge");
  if (!challenge || q.get("code_challenge_method") !== "S256") return fail("invalid_request", "PKCE with code_challenge_method=S256 is required");
  return { ok: true, clientName: rows[0].name, params: { client_id: clientId, redirect_uri: redirect, state, code_challenge: challenge, scope: q.get("scope") ?? undefined } };
}

/** Signed consent blob so the POST can't be forged or retargeted. */
export function signConsent(secret: string, p: AuthorizeParams, nowMs = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ p, exp: nowMs + CODE_TTL_S * 1000 })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}
export function readConsent(secret: string, blob: string, nowMs = Date.now()): AuthorizeParams | undefined {
  const [body, mac] = blob.split(".");
  if (!body || !mac) return undefined;
  const want = createHmac("sha256", secret).update(body).digest("base64url");
  if (mac.length !== want.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return undefined;
  const j = JSON.parse(Buffer.from(body, "base64url").toString());
  return j.exp > nowMs ? j.p : undefined;
}

export function denyRedirect(p: AuthorizeParams): string {
  return withParams(p.redirect_uri, { error: "access_denied", state: p.state });
}

/** User approved: mint a one-time code bound to the chosen project. Returns the redirect URL. */
export async function approve(hub: Hub, userId: string, teamId: string, p: AuthorizeParams): Promise<string> {
  if (!(await isMember(hub, userId, teamId))) throw new Error("You are not a member of that project");
  const code = `plmcode_${rand(24)}`;
  await hub.db.query(
    `insert into oauth_codes (code_hash, client_id, user_id, team_id, redirect_uri, code_challenge, expires_at) values ($1,$2,$3,$4,$5,$6,$7)`,
    [sha(code), p.client_id, userId, teamId, p.redirect_uri, p.code_challenge, iso(new Date(hub.now().getTime() + CODE_TTL_S * 1000))],
  );
  await hub.event(teamId, "oauth_approved");
  return withParams(p.redirect_uri, { code, state: p.state });
}

/* ------------------------------- token ------------------------------- */

const err = (status: number, error: string, description?: string) => ({ status, json: { error, ...(description ? { error_description: description } : {}) } as Record<string, unknown> });

async function issuePair(hub: Hub, clientId: string, userId: string, teamId: string) {
  const access = `plmat_${rand(32)}`;
  const refresh = `plmrt_${rand(32)}`;
  const now = hub.now().getTime();
  const q = `insert into oauth_tokens (token_hash, kind, client_id, user_id, team_id, expires_at) values ($1,$2,$3,$4,$5,$6)`;
  await hub.db.query(q, [sha(access), "access", clientId, userId, teamId, iso(new Date(now + ACCESS_TTL_S * 1000))]);
  await hub.db.query(q, [sha(refresh), "refresh", clientId, userId, teamId, iso(new Date(now + REFRESH_TTL_S * 1000))]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: "onplan" };
}

export async function tokenEndpoint(hub: Hub, form: URLSearchParams, basicAuth?: string): Promise<{ status: number; json: Record<string, unknown> }> {
  let clientId = form.get("client_id") ?? "";
  let clientSecret = form.get("client_secret") ?? undefined;
  if (basicAuth?.startsWith("Basic ")) {
    const [id, ...rest] = Buffer.from(basicAuth.slice(6), "base64").toString().split(":");
    clientId = decodeURIComponent(id);
    clientSecret = decodeURIComponent(rest.join(":"));
  }
  const rows = clientId ? await hub.db.query(`select secret_hash from oauth_clients where client_id = $1`, [clientId]) : [];
  if (!rows.length) return err(401, "invalid_client");
  if (rows[0].secret_hash && (!clientSecret || sha(clientSecret) !== rows[0].secret_hash)) return err(401, "invalid_client");

  const grant = form.get("grant_type");
  if (grant === "authorization_code") {
    const code = form.get("code") ?? "";
    const verifier = form.get("code_verifier") ?? "";
    if (!code || !verifier) return err(400, "invalid_request", "code and code_verifier are required");
    // single use: only the first redemption gets a row back
    const got = await hub.db.query(`update oauth_codes set used = 1 where code_hash = $1 and used = 0 returning *`, [sha(code)]);
    const c = got[0];
    if (!c || c.client_id !== clientId || c.expires_at < iso(hub.now()) || c.redirect_uri !== (form.get("redirect_uri") ?? c.redirect_uri)) return err(400, "invalid_grant");
    if (createHash("sha256").update(verifier).digest("base64url") !== c.code_challenge) return err(400, "invalid_grant", "PKCE verification failed");
    return { status: 200, json: await issuePair(hub, clientId, c.user_id, c.team_id) };
  }
  if (grant === "refresh_token") {
    const rt = form.get("refresh_token") ?? "";
    const got = await hub.db.query(`update oauth_tokens set revoked = 1 where token_hash = $1 and kind = 'refresh' and revoked = 0 returning *`, [sha(rt)]);
    const t = got[0];
    if (!t || t.client_id !== clientId || t.expires_at < iso(hub.now())) return err(400, "invalid_grant");
    return { status: 200, json: await issuePair(hub, clientId, t.user_id, t.team_id) };
  }
  return err(400, "unsupported_grant_type");
}

/** A signed-in connector: who connected it, and the one project it works on. */
export interface Connection {
  team: Team;
  userId: string;
  clientId: string;
}

export async function connectionFor(hub: Hub, token: string): Promise<Connection | undefined> {
  const rows = await hub.db.query(`select team_id, user_id, client_id from oauth_tokens where token_hash = $1 and kind = 'access' and revoked = 0 and expires_at > $2`, [sha(token), iso(hub.now())]);
  const team = rows[0] ? await hub.teamById(rows[0].team_id) : undefined;
  return team ? { team, userId: rows[0].user_id, clientId: rows[0].client_id } : undefined;
}

export async function verifyAccessToken(hub: Hub, token: string): Promise<Team | undefined> {
  return (await connectionFor(hub, token))?.team;
}

/** The connection now works on another project of the same person: one it just made for them. */
export async function moveConnection(hub: Hub, c: Connection, teamId: string): Promise<void> {
  if (!(await isMember(hub, c.userId, teamId))) throw new Error("You are not a member of that project");
  await hub.db.query(`update oauth_tokens set team_id = $4 where client_id = $1 and user_id = $2 and team_id = $3 and revoked = 0`, [c.clientId, c.userId, c.team.id, teamId]);
}

export async function revokeToken(hub: Hub, token: string): Promise<void> {
  await hub.db.query(`update oauth_tokens set revoked = 1 where token_hash = $1`, [sha(token)]);
}
