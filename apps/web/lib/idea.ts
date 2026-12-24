import { redirect } from "./auth";
import { withError } from "./form";
import { baseUrl } from "./hub";

/** The idea someone typed before signing up, carried to /start or /new. HttpOnly, 30 minutes, cleared once it is a project or /new shows it (proxy.ts). */
export const IDEA_COOKIE = "plm_idea";
export const IDEA_MAX_BYTES = 2048;

const attrs = (req: Request) => `; Path=/; HttpOnly; SameSite=Lax${baseUrl(req).startsWith("https:") ? "; Secure" : ""}`;

export const ideaFits = (idea: string) => Buffer.byteLength(idea, "utf8") <= IDEA_MAX_BYTES;
export const ideaCookie = (idea: string, req: Request) => `${IDEA_COOKIE}=${Buffer.from(idea, "utf8").toString("base64url")}${attrs(req)}; Max-Age=1800`;

export const dropIdea = (req: Request) => `${IDEA_COOKIE}=${attrs(req)}; Max-Age=0`;

export function decodeIdea(value: string | undefined): string {
  if (!value || value.length > IDEA_MAX_BYTES * 2) return "";
  return Buffer.from(value, "base64url").toString("utf8");
}

export const TOO_LONG = "That's too long to carry over from here (the limit is about 2,000 characters). Shorten it, or paste it on the New project page.";

/** Continue on the New project page with the idea and repo filled in. */
export function toNew(req: Request, idea: string, repo: string): Response {
  const to = `/new${repo ? `?repo=${encodeURIComponent(repo)}` : ""}`;
  if (!ideaFits(idea)) return redirect(withError(to, TOO_LONG), req);
  return redirect(to, req, idea ? { "set-cookie": ideaCookie(idea, req) } : {});
}
