import { createHash, randomBytes } from "node:crypto";
import { sealToken, openToken } from "./ghauth.js";
import type { Hub, Team } from "./hub.js";
import type { GithubApi } from "./github.js";
import type { RepoRef } from "./mission.js";

export interface CoolifyConfig {
  url: string;
  token: string;
  appUuid: string;
}
export interface DeploymentInfo {
  environment: string;
  commit: string;
  deployedAt: string;
  status: string;
  behindBy: number;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** True for hosts that must never receive the stored Coolify bearer token. */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".home.arpa")) return true;
  if (h === "::" || h === "::1" || /^f[cd][0-9a-f]{0,2}:/i.test(h) || /^fe[89ab][0-9a-f]?:/i.test(h) || /^::ffff:/i.test(h)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return false;
}

/** Validate a Coolify base URL before the stored token is sent: https, public host, no credentials. */
export function validateCoolifyUrl(raw: string): string {
  let u: URL;
  try { u = new URL(String(raw).trim()); } catch { throw new Error("Coolify URL must be a valid https URL"); }
  if (u.protocol !== "https:") throw new Error("Coolify URL must use https");
  if (u.username || u.password) throw new Error("Coolify URL must not include a username or password");
  if (isPrivateHost(u.hostname)) throw new Error("Coolify URL must be a public host, not localhost, a private address or an internal host");
  return u.toString().replace(/\/$/, "");
}

/** Read the latest deployment of a Coolify application (DEC-42). */
export async function readCoolifyDeployment(app: CoolifyConfig, deps: { fetchImpl?: typeof fetch; expectedHost?: string } = {}): Promise<DeploymentInfo> {
  const url = validateCoolifyUrl(app.url);
  if (deps.expectedHost && new URL(url).host !== new URL(deps.expectedHost).host) throw new Error("Coolify URL does not match the saved host");
  const f = deps.fetchImpl ?? fetch;
  const base = `${url}/api/v1`;
  const headers = { authorization: `Bearer ${app.token}`, accept: "application/json" };
  const appRes = await f(`${base}/applications/${encodeURIComponent(app.appUuid)}`, { headers });
  if (!appRes.ok) throw new Error(`Coolify application ${appRes.status}`);
  const application: any = await appRes.json();
  const depRes = await f(`${base}/deployments?uuid=${encodeURIComponent(app.appUuid)}`, { headers });
  if (!depRes.ok) throw new Error(`Coolify deployments ${depRes.status}`);
  const body: any = await depRes.json();
  const arr: any[] = Array.isArray(body) ? body : Array.isArray(body?.deployments) ? body.deployments : [];
  const when = (d: any) => String(d?.finished_at ?? d?.updated_at ?? d?.created_at ?? "");
  const latest: any = [...arr].sort((a: any, b: any) => when(b).localeCompare(when(a)))[0] ?? {};
  const commit = String(latest.commit ?? latest.git_commit_sha ?? application.git_commit_sha ?? "");
  const deployedAt = when(latest);
  const status = String(latest.status ?? "unknown");
  const environment = String(application.name ?? "production");
  return { environment, commit, deployedAt, status, behindBy: 0 };
}

/** Read recent GitHub Deployments with their latest status and how far behind HEAD they are (DEC-42). */
export async function readGithubDeployments(repo: RepoRef, deps: { github?: GithubApi } = {}): Promise<DeploymentInfo[]> {
  const gh = deps.github;
  if (!gh?.listDeployments) return [];
  const full = `${repo.owner}/${repo.repo}`;
  const list = await gh.listDeployments(full);
  const out: DeploymentInfo[] = [];
  for (const d of list) {
    const st = gh.getDeploymentStatus ? await gh.getDeploymentStatus(full, d.id) : { state: "unknown" };
    let behindBy = 0;
    if (gh.compareAhead && d.sha) {
      try { behindBy = await gh.compareAhead(full, d.sha, "HEAD"); } catch {}
    }
    out.push({ environment: d.environment, commit: d.sha, deployedAt: st.createdAt ?? d.createdAt, status: st.state, behindBy });
  }
  return out;
}

/** Save deploy settings for a project; the Coolify token is sealed and the notification token is shown once (DEC-42/43). */
export async function saveDeploySetting(
  hub: Hub,
  teamId: string,
  input: { kind: "none" | "coolify" | "github"; url?: string; token?: string; appUuid?: string },
  secret: string,
): Promise<{ hookToken?: string }> {
  if (input.kind === "coolify") {
    if (!input.url) throw new Error("Coolify URL is required");
    const url = validateCoolifyUrl(input.url);
    const existing = await hub.teamById(teamId);
    const sameHost = !!existing?.coolifyUrl && (() => { try { return new URL(existing.coolifyUrl).host === new URL(url).host; } catch { return false; } })();
    if (!input.token && !(existing?.coolifyTokenEnc && sameHost)) {
      throw new Error(sameHost ? "Coolify token is required" : "Re-enter the Coolify token when changing the Coolify host");
    }
    const hookToken = randomBytes(32).toString("hex");
    await hub.setDeployConfig(teamId, {
      deployKind: "coolify",
      coolifyUrl: url,
      coolifyTokenEnc: input.token ? sealToken(input.token, secret) : existing!.coolifyTokenEnc!,
      coolifyAppUuid: input.appUuid ?? existing?.coolifyAppUuid ?? null,
      coolifyHookHash: sha(hookToken),
    });
    return { hookToken };
  }
  // Switching away from Coolify clears the stored URL, sealed token, app id and hook token.
  await hub.setDeployConfig(teamId, { deployKind: input.kind, coolifyUrl: null, coolifyTokenEnc: null, coolifyAppUuid: null, coolifyHookHash: null });
  return {};
}

/** Authenticate a Coolify notification by its URL token, drop the cached repo state and read Coolify once (DEC-43). */
export async function handleCoolifyNotification(hub: Hub, token: string, deps: { fetchImpl?: typeof fetch; sessionSecret?: string } = {}): Promise<boolean> {
  const row = (await hub.db.query(`select id from teams where coolify_hook_hash = $1`, [sha(token)]))[0];
  if (!row) return false;
  await hub.db.query(`delete from repo_state where team_id = $1`, [row.id]);
  const team = await hub.teamById(row.id);
  if (team?.coolifyUrl && team.coolifyTokenEnc && team.coolifyAppUuid && deps.sessionSecret) {
    try {
      const url = validateCoolifyUrl(team.coolifyUrl);
      const tok = openToken(team.coolifyTokenEnc, deps.sessionSecret);
      if (tok) await readCoolifyDeployment({ url, token: tok, appUuid: team.coolifyAppUuid }, { fetchImpl: deps.fetchImpl, expectedHost: url });
    } catch {}
  }
  return true;
}

export function teamCoolifyConfig(team: Team, secret: string): CoolifyConfig | undefined {
  if (team.deployKind !== "coolify" || !team.coolifyUrl || !team.coolifyTokenEnc || !team.coolifyAppUuid) return undefined;
  let url: string;
  try { url = validateCoolifyUrl(team.coolifyUrl); } catch { return undefined; }
  const token = openToken(team.coolifyTokenEnc, secret);
  if (!token) return undefined;
  return { url, token, appUuid: team.coolifyAppUuid };
}
