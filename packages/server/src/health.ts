import { readEnv } from "@onplan/core";
import { serverAiOn } from "./ownai.js";

/** Which features this deployment has configured. Booleans and safe labels only, never values. */
export interface HealthFeatures {
  ok: true;
  database: "postgres" | "pglite";
  ai: boolean;
  /** onplan plans with its own AI (PLAN_WITH_SERVER_AI). Off by default: people plan with theirs. */
  serverAi: boolean;
  secondModel: boolean;
  githubApp: boolean;
  githubSignIn: boolean;
  sessionSecret: boolean;
  publicUrl: boolean;
  adminToken: boolean;
  commit: string;
}

export function healthFeatures(e: Record<string, string | undefined> = process.env): HealthFeatures {
  const has = (k: string) => !!e[k];
  return {
    ok: true,
    database: has("DATABASE_URL") ? "postgres" : "pglite",
    ai: has("ANTHROPIC_API_KEY"),
    serverAi: serverAiOn(e),
    secondModel: !!readEnv("SECOND_MODEL", e) && !!readEnv("SECOND_BASE_URL", e) && !!readEnv("SECOND_API_KEY", e),
    githubApp: has("GITHUB_APP_ID") && has("GITHUB_APP_PRIVATE_KEY") && has("GITHUB_WEBHOOK_SECRET"),
    githubSignIn: has("GITHUB_APP_CLIENT_ID") && has("GITHUB_APP_CLIENT_SECRET"),
    sessionSecret: !!readEnv("SESSION_SECRET", e),
    publicUrl: !!readEnv("PUBLIC_URL", e),
    adminToken: !!readEnv("ADMIN_TOKEN", e),
    commit: e.SOURCE_COMMIT ? e.SOURCE_COMMIT.slice(0, 40) : "unknown",
  };
}
