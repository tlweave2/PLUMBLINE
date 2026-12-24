import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { Hub } from "./hub.js";
import type { User } from "./accounts.js";

/** "Sign in with GitHub" using the GitHub App's user authorization (the same OAuth web flow, no extra scopes). */
export interface GhAuthConfig {
  clientId: string;
  clientSecret: string;
  /** https://github.com unless testing */
  webUrl?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

const web = (c: GhAuthConfig) => (c.webUrl ?? "https://github.com").replace(/\/$/, "");
const api = (c: GhAuthConfig) => (c.apiUrl ?? "https://api.github.com").replace(/\/$/, "");
const rand = (n: number) => randomBytes(n).toString("base64url");
const iso = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, "Z");

export function authorizeUrl(c: GhAuthConfig, redirectUri: string, state: string): string {
  const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: redirectUri, state, allow_signup: "true" });
  return `${web(c)}/login/oauth/authorize?${q}`;
}

export async function exchangeCode(c: GhAuthConfig, code: string, redirectUri: string): Promise<{ token: string; expiresInSec: number }> {
  const f = c.fetchImpl ?? fetch;
  const res = await f(`${web(c)}/login/oauth/access_token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json", "user-agent": "onplan" },
    body: JSON.stringify({ client_id: c.clientId, client_secret: c.clientSecret, code, redirect_uri: redirectUri }),
  });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error(j.error_description ?? "GitHub did not accept the sign-in");
  return { token: j.access_token as string, expiresInSec: Number(j.expires_in) || 8 * 3600 };
}

export interface GhProfile { id: string; login: string; email?: string }

/** The GitHub account, plus its primary email only if GitHub has verified it. */
export async function fetchProfile(c: GhAuthConfig, token: string): Promise<GhProfile> {
  const f = c.fetchImpl ?? fetch;
  const h = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "onplan" };
  const u = await f(`${api(c)}/user`, { headers: h });
  if (!u.ok) throw new Error(`GitHub /user ${u.status}`);
  const me: any = await u.json();
  let email: string | undefined;
  const e = await f(`${api(c)}/user/emails`, { headers: h }); // needs the App's "Email addresses" permission; fine if absent
  if (e.ok) {
    const list: any[] = await e.json();
    email = list.find((x) => x.primary && x.verified)?.email?.toLowerCase();
  }
  return { id: String(me.id), login: String(me.login), email };
}

/* token at rest: AES-256-GCM under a key derived from the session secret */
const key = (secret: string) => createHash("sha256").update("onplan-gh-token\n" + secret).digest();
// Tokens sealed before the rename used the old salt; keep reading them, never write with it.
const legacyKey = (secret: string) => createHash("sha256").update("plumbline-gh-token\n" + secret).digest();
export function sealToken(token: string, secret: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(secret), iv);
  const ct = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url");
}
export function openToken(sealed: string, secret: string): string | undefined {
  const b = Buffer.from(sealed, "base64url");
  for (const k of [key(secret), legacyKey(secret)]) {
    try {
      const d = createDecipheriv("aes-256-gcm", k, b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
    } catch {}
  }
  return undefined;
}

/**
 * Find or create the account for a GitHub identity.
 *  0. Someone already signed in who has no GitHub account yet: add it to their account. A different GitHub account is refused.
 *  1. Same GitHub id: that account.
 *  2. A verified GitHub email that matches an existing email account: link to it (email stays the way in as well).
 *     If that account already has another GitHub account, refuse: never replace the link, never make a second account.
 *  3. Otherwise a new account. No usable password, and a noreply address if GitHub shared no verified email.
 */
export async function signInWithGithub(hub: Hub, p: GhProfile, token: string, expiresInSec: number, secret: string, signedInAs?: string): Promise<User> {
  const sealed = sealToken(token, secret);
  const exp = iso(new Date(hub.now().getTime() + expiresInSec * 1000));
  const store = (id: string) => hub.db.query(`update users set github_id = $2, github_login = $3, gh_token_enc = $4, gh_token_exp = $5 where id = $1`, [id, p.id, p.login, sealed, exp]);
  const byId = (await hub.db.query(`select id, email from users where github_id = $1`, [p.id]))[0];
  if (signedInAs && byId?.id !== signedInAs) {
    const me = (await hub.db.query(`select id, email, github_id from users where id = $1`, [signedInAs]))[0];
    if (me?.github_id) throw new Error("This onplan account is already linked to another GitHub account. Log out first to use a different one.");
    if (me) {
      if (byId) throw new Error(`The GitHub account ${p.login} already has its own onplan account. Log out, then sign in with GitHub to use it.`);
      await store(me.id);
      return { id: me.id, email: me.email };
    }
  }
  if (byId) { await store(byId.id); return { id: byId.id, email: byId.email }; }
  if (p.email) {
    const byEmail = (await hub.db.query(`select id, email, github_id from users where email = $1`, [p.email]))[0];
    if (byEmail?.github_id) throw new Error("The onplan account with your GitHub email is already linked to another GitHub account. Sign in with that one, or with your email and password.");
    if (byEmail) { await store(byEmail.id); return { id: byEmail.id, email: byEmail.email }; }
  }
  const id = `u_${rand(9)}`;
  const email = p.email ?? `${p.id}+${p.login.toLowerCase()}@users.noreply.github.com`;
  await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ($1,$2,$3,$4)`, [id, email, "github$none", iso(hub.now())]);
  await store(id);
  await hub.event(null, "user_signed_up", { via: "github" });
  return { id, email };
}

export async function githubToken(hub: Hub, userId: string, secret: string): Promise<string | undefined> {
  const r = (await hub.db.query(`select gh_token_enc, gh_token_exp from users where id = $1`, [userId]))[0];
  if (!r?.gh_token_enc || !r.gh_token_exp || r.gh_token_exp < iso(hub.now())) return undefined;
  return openToken(r.gh_token_enc, secret);
}

export async function githubLogin(hub: Hub, userId: string): Promise<string | undefined> {
  return (await hub.db.query(`select github_login from users where id = $1`, [userId]))[0]?.github_login ?? undefined;
}

/** Repos the signed-in user can use with onplan: those where the GitHub App is installed and they have access. */
export async function userRepos(c: GhAuthConfig, token: string): Promise<string[]> {
  const f = c.fetchImpl ?? fetch;
  const h = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "onplan" };
  const inst = await f(`${api(c)}/user/installations?per_page=30`, { headers: h });
  if (!inst.ok) return [];
  const out: string[] = [];
  for (const i of ((await inst.json()) as any).installations ?? []) {
    const r = await f(`${api(c)}/user/installations/${i.id}/repositories?per_page=100`, { headers: h });
    if (r.ok) for (const x of ((await r.json()) as any).repositories ?? []) out.push(String(x.full_name));
  }
  return [...new Set(out)].sort();
}
