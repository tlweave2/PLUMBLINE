import { appJwt, type GithubApi } from "./github.js";
import { findInstallation, type InstallationDeps } from "./installation.js";
import { rotateToken } from "./accounts.js";
import type { Hub } from "./hub.js";

/** GitHub said no to making a repo. The message is written for the page. */
export class RepoRefused extends Error {}

const base = (d: { apiUrl?: string }) => (d.apiUrl ?? "https://api.github.com").replace(/\/$/, "");
const headers = (bearer: string) => ({ authorization: `Bearer ${bearer}`, accept: "application/vnd.github+json", "user-agent": "onplan" });

/** A repo name from a project name: lowercase, dashes, GitHub's allowed characters. */
export function repoNameFrom(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 100) || "my-project";
}

export interface NewRepo { id: number; fullName: string }

/** Make an empty private repo on the person's own account, with their own GitHub token. */
export async function createPrivateRepo(d: Pick<InstallationDeps, "apiUrl" | "fetchImpl">, userToken: string, name: string): Promise<NewRepo> {
  const res = await (d.fetchImpl ?? fetch)(`${base(d)}/user/repos`, { method: "POST", headers: { ...headers(userToken), "content-type": "application/json" }, body: JSON.stringify({ name, private: true, auto_init: false }) });
  const j: any = await res.json().catch(() => ({}));
  if (res.ok) return { id: Number(j.id), fullName: String(j.full_name) };
  const said = [j.message, ...(Array.isArray(j.errors) ? j.errors.map((e: any) => (typeof e === "string" ? e : e?.message)) : [])].filter(Boolean).join(" ").slice(0, 300);
  console.error(`[github] create repo refused: ${res.status} ${said}`);
  if (res.status === 422 && /already exists/i.test(said)) throw new RepoRefused(`You already have a repo called ${name}. Pick another name, or choose that repo below.`);
  if (res.status === 401) throw new RepoRefused("Your GitHub sign-in has run out. Sign in with GitHub again, then create the repo.");
  if (res.status === 403 || res.status === 404) throw new RepoRefused(`GitHub doesn't let onplan create repos for you yet. GitHub said: "${said || res.status}"`);
  throw new RepoRefused(`GitHub didn't create the repo. It said: "${said || res.status}"`);
}

/** Make sure the App can reach a repo the person just made. Undefined: the App isn't on their account, or GitHub won't let onplan add the repo to it. */
export async function giveAppAccess(d: InstallationDeps, p: { userToken: string; login: string; repo: NewRepo }): Promise<number | undefined> {
  const already = await findInstallation(d, p.repo.fullName); // the App is on all their repos
  if (already) return already;
  const f = d.fetchImpl ?? fetch;
  const res = await f(`${base(d)}/users/${encodeURIComponent(p.login)}/installation`, { headers: headers(appJwt(d.appId, d.privateKey)) });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`GitHub installation lookup ${res.status}`);
  const id = Number(((await res.json()) as any).id);
  const add = await f(`${base(d)}/user/installations/${id}/repositories/${p.repo.id}`, { method: "PUT", headers: headers(p.userToken) });
  if (add.status === 204 || add.status === 304) return id;
  console.error(`[github] could not add ${p.repo.fullName} to the App: ${add.status}`);
  return undefined;
}

/**
 * Give the repo's plan check its token: make a new agent token and store it as the ONPLAN_TOKEN Actions secret.
 * Without the App's Secrets permission nothing changes and the person adds it by hand. A new token ends the old one,
 * so the permission is checked first.
 */
export async function shareAgentToken(hub: Hub, teamId: string, github: GithubApi): Promise<{ token?: string; stored: boolean }> {
  const team = await hub.teamById(teamId);
  const key = team?.repo && github.putSecret ? await github.secretKey?.(team.repo) : undefined;
  if (!team?.repo || !key) return { stored: false };
  const token = await rotateToken(hub, teamId);
  try {
    await github.putSecret!(team.repo, "ONPLAN_TOKEN", token, key);
    await hub.setSecretSet(teamId, true);
    return { token, stored: true };
  } catch (e) {
    await hub.setSecretSet(teamId, false);
    console.error(`[github] ${team.repo}: ONPLAN_TOKEN not stored: ${e instanceof Error ? e.message : String(e)}`);
    return { token, stored: false };
  }
}
