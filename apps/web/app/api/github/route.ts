import { handleGithubWebhook, githubApp } from "@onplan/server";
import { getLlm } from "../../../lib/services";
import { getHub, baseUrl } from "../../../lib/hub";

export const dynamic = "force-dynamic";

/** GitHub App webhook. Needs GITHUB_WEBHOOK_SECRET, GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY. It needs no AI. */
export async function POST(req: Request) {
  const { GITHUB_WEBHOOK_SECRET: secret, GITHUB_APP_ID: appId, GITHUB_APP_PRIVATE_KEY: key } = process.env;
  if (!secret || !appId || !key) return Response.json({ error: "The GitHub App is not configured on this server" }, { status: 503 });
  const privateKey = key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
  return handleGithubWebhook(await getHub(), req, {
    secret,
    baseUrl: baseUrl(req),
    llm: getLlm(),
    github: (installationId) => githubApp({ appId, privateKey, installationId, apiUrl: process.env.GITHUB_API_URL }),
  });
}
