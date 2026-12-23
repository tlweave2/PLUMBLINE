import { appJwt } from "./github.js";
import type { Hub } from "./hub.js";

export interface InstallationDeps {
  appId: string;
  privateKey: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

const base = (d: { apiUrl?: string }) => (d.apiUrl ?? "https://api.github.com").replace(/\/$/, "");
const headers = (bearer: string) => ({ authorization: `Bearer ${bearer}`, accept: "application/vnd.github+json", "user-agent": "onplan" });
const repoPath = (repo: string) => repo.split("/").map(encodeURIComponent).join("/");

/** The App's installation on a repo, or undefined when it isn't installed there. */
export async function findInstallation(d: InstallationDeps, repo: string): Promise<number | undefined> {
  const res = await (d.fetchImpl ?? fetch)(`${base(d)}/repos/${repoPath(repo)}/installation`, { headers: headers(appJwt(d.appId, d.privateKey)) });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`GitHub installation lookup ${res.status}`);
  const id = Number(((await res.json()) as any).id);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/** Whether a person can push to a repo, asked with their own GitHub token. */
export async function canPush(d: Pick<InstallationDeps, "apiUrl" | "fetchImpl">, userToken: string, repo: string): Promise<boolean> {
  const res = await (d.fetchImpl ?? fetch)(`${base(d)}/repos/${repoPath(repo)}`, { headers: headers(userToken) });
  if (res.status === 403 || res.status === 404) return false;
  if (!res.ok) throw new Error(`GitHub repo ${res.status}`);
  return ((await res.json()) as any).permissions?.push === true;
}

/**
 * Store the App's installation on a project as soon as its repo is set, instead of waiting for the next webhook.
 * The App can read private code, so typing a repo's name is not enough: the person's own GitHub sign-in must be able to push to it.
 */
export async function linkInstallation(hub: Hub, d: InstallationDeps, p: { teamId: string; repo: string; userToken?: string }): Promise<"linked" | "not installed" | "not verified"> {
  if (!p.userToken || !(await canPush(d, p.userToken, p.repo))) return "not verified";
  const id = await findInstallation(d, p.repo);
  if (!id) return "not installed";
  await hub.setInstallation(p.teamId, id);
  return "linked";
}
