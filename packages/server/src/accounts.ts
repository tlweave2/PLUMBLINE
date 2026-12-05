import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Hub, Team } from "./hub.js";

const rand = (n: number) => randomBytes(n).toString("base64url");
const iso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

export interface User {
  id: string;
  email: string;
}

/* ------------------------------ passwords ------------------------------ */

function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
function checkPassword(pw: string, stored: string): boolean {
  const [alg, salt, key] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expect = Buffer.from(key, "base64");
  const got = scryptSync(pw, Buffer.from(salt, "base64"), expect.length);
  return timingSafeEqual(got, expect);
}
const DUMMY = hashPassword("not-a-real-password");

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function signUp(hub: Hub, email: string, password: string): Promise<User> {
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e) || e.length > 200) throw new Error("Enter a valid email address");
  if (password.length < 10) throw new Error("Use a password of at least 10 characters");
  if (password.length > 200) throw new Error("Password is too long");
  const exists = await hub.db.query(`select 1 from users where email = $1`, [e]);
  if (exists.length) throw new Error("An account with that email already exists. Log in instead.");
  const id = `u_${rand(9)}`;
  await hub.db.query(`insert into users (id, email, pass_hash, created_at) values ($1,$2,$3,$4)`, [id, e, hashPassword(password), iso()]);
  await hub.event(null, "user_signed_up");
  return { id, email: e };
}

export async function logIn(hub: Hub, email: string, password: string): Promise<User | undefined> {
  const rows = await hub.db.query(`select id, email, pass_hash from users where email = $1`, [email.trim().toLowerCase()]);
  const ok = checkPassword(password, rows[0]?.pass_hash ?? DUMMY); // same work whether or not the user exists
  return rows[0] && ok ? { id: rows[0].id, email: rows[0].email } : undefined;
}

export async function userById(hub: Hub, id: string): Promise<User | undefined> {
  const rows = await hub.db.query(`select id, email from users where id = $1`, [id]);
  return rows[0] ? { id: rows[0].id, email: rows[0].email } : undefined;
}

/* ------------------------------ sessions ------------------------------ */

export const SESSION_COOKIE = "plm_session";
const SESSION_TTL_S = 14 * 24 * 3600;

const sign = (secret: string, v: string) => createHmac("sha256", secret).update(v).digest("base64url");

/** Signed, stateless session value: userId.expiry.hmac */
export function makeSession(userId: string, secret: string, nowMs = Date.now()): string {
  const v = `${userId}.${Math.floor(nowMs / 1000) + SESSION_TTL_S}`;
  return `${v}.${sign(secret, v)}`;
}
export function readSession(value: string | undefined, secret: string, nowMs = Date.now()): string | undefined {
  if (!value) return undefined;
  const i = value.lastIndexOf(".");
  if (i < 0) return undefined;
  const v = value.slice(0, i);
  const mac = value.slice(i + 1);
  const want = sign(secret, v);
  if (mac.length !== want.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return undefined;
  const [userId, exp] = v.split(".");
  return Number(exp) * 1000 > nowMs ? userId : undefined;
}
export function cookieValue(header: string | null | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return decodeURIComponent(part.slice(eq + 1));
  }
  return undefined;
}
export function sessionCookieHeader(value: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_S}${secure ? "; Secure" : ""}`;
}
export const clearSessionCookie = (secure: boolean) => `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;

/* ------------------------------ projects ------------------------------ */

export async function createProject(hub: Hub, userId: string, name: string, repo?: string): Promise<{ team: Team; token: string }> {
  const r = await hub.createTeam(name, repo);
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ($1,$2,'owner')`, [userId, r.team.id]);
  return r;
}

export async function projectsFor(hub: Hub, userId: string): Promise<Team[]> {
  const rows = await hub.db.query(`select t.* from teams t join memberships m on m.team_id = t.id where m.user_id = $1 order by t.created_at desc`, [userId]);
  return Promise.all(rows.map((r) => hub.teamById(r.id) as Promise<Team>));
}

export async function isMember(hub: Hub, userId: string, teamId: string): Promise<boolean> {
  return (await hub.db.query(`select 1 from memberships where user_id = $1 and team_id = $2`, [userId, teamId])).length > 0;
}

/** Issue a fresh agent token (old one stops working). Shown once. */
export async function rotateToken(hub: Hub, teamId: string): Promise<string> {
  const token = `plm_${rand(24)}`;
  await hub.setTokenHash(teamId, token);
  return token;
}
