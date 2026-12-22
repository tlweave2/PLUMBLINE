import { handleGithubWebhook, anthropicLlm, githubApp } from "@onplan/server";
import { readEnv } from "@onplan/core";
import { getHub, baseUrl } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** GitHub App webhook. Needs GITHUB_WEBHOOK_SECRET, GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, ANTHROPIC_API_KEY. */
export async function POST(req: Request) {
  const { GITHUB_WEBHOOK_SECRET: secret, GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: key, ANTHROPIC_API_KEY: apiKey } = process.env;
  if (!secret || !appId || !key || !apiKey) return Response.json({ error: "Drift check is not configured on this server" }, { status: 503 });
  const privateKey = key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
  return handleGithubWebhook(await getHub(), req, {
    secret,
    baseUrl: baseUrl(req),
    llm: anthropicLlm({ apiKey, model: readEnv("MODEL") ?? readEnv("DRIFT_MODEL"), baseUrl: process.env.ANTHROPIC_BASE_URL }),
    github: (installationId) => githubApp({ appId, privateKey, installationId, apiUrl: process.env.GITHUB_API_URL }),
  });
}
