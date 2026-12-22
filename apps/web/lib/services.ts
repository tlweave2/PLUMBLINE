import { anthropicLlm, githubApp, githubPublic, type GithubApi, type Llm, type Team } from "@plumbline/server";

export function getLlm(): Llm | undefined {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? anthropicLlm({ apiKey: key, model: process.env.PLUMBLINE_MODEL ?? process.env.PLUMBLINE_DRIFT_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL }) : undefined;
}

export function getPlanLlm(): Llm | undefined {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? anthropicLlm({ apiKey: key, model: process.env.PLUMBLINE_PLAN_MODEL || "claude-sonnet-5-6", baseUrl: process.env.ANTHROPIC_BASE_URL }) : undefined;
}

export function getSecondLlm(): Llm | undefined {
  const key = process.env.PLUMBLINE_SECOND_API_KEY;
  const model = process.env.PLUMBLINE_SECOND_MODEL;
  const baseUrl = process.env.PLUMBLINE_SECOND_BASE_URL;
  if (!key || !model || !baseUrl) return undefined;
  return anthropicLlm({ apiKey: key, model, baseUrl });
}

export function appConfigured(): boolean {
  return !!(process.env.GITHUB_APP_ID && process.env.GITHUB_APP_PRIVATE_KEY && process.env.GITHUB_WEBHOOK_SECRET);
}

/** The App client for a project's installation if we know it, else an unauthenticated one (public repos only). */
export function githubFor(team?: Team): GithubApi {
  const { GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: key, GITHUB_API_URL: apiUrl } = process.env;
  if (appId && key && team?.installationId) return githubApp({ appId, privateKey: key.includes("\\n") ? key.replace(/\\n/g, "\n") : key, installationId: team.installationId, apiUrl });
  return githubPublic({ apiUrl });
}

import type { GhAuthConfig, DigestDeps } from "@plumbline/server";

/** "Sign in with GitHub" is on only when the GitHub App's OAuth client id and secret are set. */
export function ghAuth(): GhAuthConfig | undefined {
  const { GITHUB_APP_CLIENT_ID: clientId, GITHUB_APP_CLIENT_SECRET: clientSecret } = process.env;
  if (!clientId || !clientSecret) return undefined;
  return { clientId, clientSecret, webUrl: process.env.GITHUB_WEB_URL, apiUrl: process.env.GITHUB_API_URL };
}

export function digestDeps(baseUrl: string): DigestDeps {
  return {
    baseUrl,
    resendKey: process.env.RESEND_API_KEY,
    from: process.env.DIGEST_FROM,
    resendUrl: process.env.RESEND_API_URL,
    extraWebhookPrefixes: (process.env.PLUMBLINE_DIGEST_ALLOW ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  };
}
