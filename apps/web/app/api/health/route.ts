import { appConfigured } from "../../../lib/services";
import { readEnv } from "@onplan/core";

export const dynamic = "force-dynamic";

/** What this deployment has configured. Booleans only, never values. Used by scripts/check-live.mjs. */
export async function GET() {
  return Response.json({
    ok: true,
    database: process.env.DATABASE_URL ? "postgres" : "local-pglite",
    sessionSecret: !!readEnv("SESSION_SECRET"),
    publicUrl: !!readEnv("PUBLIC_URL"),
    anthropicKey: !!process.env.ANTHROPIC_API_KEY,
    githubApp: appConfigured(),
    adminToken: !!readEnv("ADMIN_TOKEN"),
    commit: process.env.SOURCE_COMMIT ? process.env.SOURCE_COMMIT.slice(0, 40) : "unknown",
  });
}
