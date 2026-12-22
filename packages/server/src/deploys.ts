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

/** Read the latest deployment of a Coolify application (DEC-42). */
export async function readCoolifyDeployment(app: CoolifyConfig, deps: { fetchImpl?: typeof fetch } = {}): Promise<DeploymentInfo> {
  const f = deps.fetchImpl ?? fetch;
  const base = `${app.url.replace(/\/$/, "")}/api/v1`;
  const headers = { authorization: `Bearer ${app.token}`, accept: "application/json" };
  const appRes = await f(`${base}/applications/${encodeURIComponent(app.appUuid)}`, { headers });
  if (!appRes.ok) throw new Error(`Coolify application ${appRes.status}`);
  const application: any = await appRes.json();
  const depRes = await f(`${base}/deployments?uuid=${encodeURIComponent(app.appUuid)}`, { headers });
  if (!depRes.ok) throw new Error(`Coolify deployments ${depRes.status}`);
  const body: any = await depRes.json();
  const arr: any[] = Array.isArray(body) ? body : Array.isArray(body?.deployments) ? body.deployments : [];
  const latest: any = arr.sort((a: any, b: any) => String(b.created_at ?? b.updated_at ?? "").localeCompare(String(a.created_at ?? a.updated_at ?? "")))[0] ?? {};
  const commit = String(latest.commit ?? latest.git_commit_sha ?? application.git_commit_sha ?? "");
  const deployedAt = String(latest.finished_at ?? latest.updated_at ?? latest.created_at ?? iso(new Date()));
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
    const hookToken = randomBytes(32).toString("hex");
    await hub.setDeployConfig(teamId, {
      deployKind: "coolify",
      coolifyUrl: input.url ? input.url.replace(/\/$/, "") : null,
      coolifyTokenEnc: input.token ? sealToken(input.token, secret) : null,
      coolifyAppUuid: input.appUuid ?? null,
      coolifyHookHash: sha(hookToken),
    });
    return { hookToken };
  }
  await hub.setDeployConfig(teamId, { deployKind: input.kind });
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
      const tok = openToken(team.coolifyTokenEnc, deps.sessionSecret);
      if (tok) await readCoolifyDeployment({ url: team.coolifyUrl, token: tok, appUuid: team.coolifyAppUuid }, { fetchImpl: deps.fetchImpl });
    } catch {}
  }
  return true;
}

export function teamCoolifyConfig(team: Team, secret: string): CoolifyConfig | undefined {
  if (team.deployKind !== "coolify" || !team.coolifyUrl || !team.coolifyTokenEnc || !team.coolifyAppUuid) return undefined;
  const token = openToken(team.coolifyTokenEnc, secret);
  if (!token) return undefined;
  return { url: team.coolifyUrl, token, appUuid: team.coolifyAppUuid };
}
