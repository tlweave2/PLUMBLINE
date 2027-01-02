import { githubApp, githubPublic, githubToken, linkInstallation, type GithubApi, type Hub, type InstallationDeps, type Team } from "@onplan/server";
import { readEnv } from "@onplan/core";
import { sessionSecret } from "./auth";

export function appConfigured(): boolean {
  return !!(process.env.GITHUB_APP_ID && process.env.GITHUB_APP_PRIVATE_KEY && process.env.GITHUB_WEBHOOK_SECRET);
}

/** The GitHub App's own credentials, when they are set. */
export function appDeps(): InstallationDeps | undefined {
  const { GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: key, GITHUB_API_URL: apiUrl } = process.env;
  return appId && key ? { appId, privateKey: key.includes("\\n") ? key.replace(/\\n/g, "\n") : key, apiUrl } : undefined;
}

/** After a repo is set on a project: connect the App to it now if the person's GitHub sign-in can push there. Never fails the caller. */
export async function connectApp(hub: Hub, userId: string, teamId: string, repo: string): Promise<void> {
  const app = appDeps();
  if (!app) return;
  try {
    const result = await linkInstallation(hub, app, { teamId, repo, userToken: await githubToken(hub, userId, sessionSecret()) });
    console.log(`[github] ${repo}: App ${result}`);
  } catch (e) {
    console.error(`[github] ${repo}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** The App client for a project's installation if we know it, else an unauthenticated one (public repos only). */
export function githubFor(team?: Team): GithubApi {
  const app = appDeps();
  if (app && team?.installationId) return githubApp({ ...app, installationId: team.installationId });
  return githubPublic({ apiUrl: process.env.GITHUB_API_URL });
}

import type { GhAuthConfig } from "@onplan/server";

/** "Sign in with GitHub" is on only when the GitHub App's OAuth client id and secret are set. */
export function ghAuth(): GhAuthConfig | undefined {
  const { GITHUB_APP_CLIENT_ID: clientId, GITHUB_APP_CLIENT_SECRET: clientSecret } = process.env;
  if (!clientId || !clientSecret) return undefined;
  return { clientId, clientSecret, webUrl: process.env.GITHUB_WEB_URL, apiUrl: process.env.GITHUB_API_URL };
}
