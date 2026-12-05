import { createHmac, createSign, timingSafeEqual } from "node:crypto";
import type { PrFile } from "./drift.js";

/** The only GitHub operations Plumbline needs: contents read, pull request read, comment write. */
export interface GithubApi {
  getFile(repo: string, path: string, ref: string): Promise<string | undefined>;
  getPull(repo: string, number: number): Promise<{ title: string; body: string; files: PrFile[] }>;
  /** Create the comment, or edit it if `existingId` is given. Returns the comment id. */
  upsertComment(repo: string, number: number, body: string, marker: string): Promise<string>;
}

export function verifySignature(secret: string, rawBody: string, header: string | null): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function appJwt(appId: string, privateKeyPem: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ iat: nowSec - 30, exp: nowSec + 9 * 60, iss: appId }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(privateKeyPem);
  return `${head}.${body}.${b64(sig)}`;
}

/** GitHub App client for one installation. Needs: contents (read), pull requests (write). */
export function githubApp(opts: { appId: string; privateKey: string; installationId: number; apiUrl?: string; fetchImpl?: typeof fetch }): GithubApi {
  const f = opts.fetchImpl ?? fetch;
  const api = (opts.apiUrl ?? "https://api.github.com").replace(/\/$/, "");
  let token: { value: string; exp: number } | undefined;

  async function auth() {
    if (token && token.exp > Date.now() + 60_000) return token.value;
    const res = await f(`${api}/app/installations/${opts.installationId}/access_tokens`, {
      method: "POST",
      headers: { authorization: `Bearer ${appJwt(opts.appId, opts.privateKey)}`, accept: "application/vnd.github+json", "user-agent": "plumbline" },
    });
    if (!res.ok) throw new Error(`GitHub token exchange failed (${res.status})`);
    const j: any = await res.json();
    token = { value: j.token, exp: Date.parse(j.expires_at) };
    return token.value;
  }
  async function gh(path: string, init: RequestInit = {}) {
    return f(`${api}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${await auth()}`, accept: "application/vnd.github+json", "user-agent": "plumbline", ...(init.headers as any) },
    });
  }

  return {
    async getFile(repo, path, ref) {
      const res = await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`, { headers: { accept: "application/vnd.github.raw+json" } });
      if (res.status === 404) return undefined;
      if (!res.ok) throw new Error(`GitHub contents ${res.status}`);
      return res.text();
    },
    async getPull(repo, number) {
      const prRes = await gh(`/repos/${repo}/pulls/${number}`);
      if (!prRes.ok) throw new Error(`GitHub pull ${prRes.status}`);
      const pr: any = await prRes.json();
      const files: PrFile[] = [];
      for (let page = 1; page <= 3; page++) {
        const r = await gh(`/repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
        if (!r.ok) throw new Error(`GitHub files ${r.status}`);
        const batch: any[] = await r.json();
        files.push(...batch.map((x) => ({ filename: x.filename, status: x.status, additions: x.additions, deletions: x.deletions, patch: x.patch })));
        if (batch.length < 100) break;
      }
      return { title: pr.title ?? "", body: pr.body ?? "", files };
    },
    async upsertComment(repo, number, body, marker) {
      const list = await gh(`/repos/${repo}/issues/${number}/comments?per_page=100`);
      if (!list.ok) throw new Error(`GitHub comments ${list.status}`);
      const mine = ((await list.json()) as any[]).find((c) => typeof c.body === "string" && c.body.includes(marker));
      const res = mine
        ? await gh(`/repos/${repo}/issues/comments/${mine.id}`, { method: "PATCH", body: JSON.stringify({ body }) })
        : await gh(`/repos/${repo}/issues/${number}/comments`, { method: "POST", body: JSON.stringify({ body }) });
      if (!res.ok) throw new Error(`GitHub comment write ${res.status}`);
      return String(((await res.json()) as any).id);
    },
  };
}
