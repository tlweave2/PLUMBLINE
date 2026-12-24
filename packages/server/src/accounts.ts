import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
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

/** Whether this person has dismissed the first-run cards. */
export async function introSeen(hub: Hub, userId: string): Promise<boolean> {
  return !!(await hub.db.query(`select intro_seen_at from users where id = $1`, [userId]))[0]?.intro_seen_at;
}
export async function markIntroSeen(hub: Hub, userId: string): Promise<void> {
  await hub.db.query(`update users set intro_seen_at = coalesce(intro_seen_at, $2) where id = $1`, [userId, iso()]);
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

/** "owner/name" from whatever people paste: a GitHub link with or without https, a trailing slash, .git, a branch path or an ssh address. */
export function parseRepoInput(input: string | null | undefined): string | undefined {
  const s = (input ?? "").trim().replace(/^git@github\.com:/i, "").replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/[?#].*$/, "");
  const m = /^([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/.*)?$/.exec(s);
  return m && !/^\.+$/.test(m[2]) && !/github\.com$/i.test(m[1]) ? `${m[1]}/${m[2]}` : undefined;
}

/** A project name from the first words of the idea. */
export function nameFromIdea(idea: string): string {
  const words = idea.trim().split(/[\n.!?]/)[0].replace(/^(an?|the)\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 6).join(" ").slice(0, 60).replace(/(\s+(a|an|the|in|of|for|and|or|to|with|that|which|who|on|by|from|at|so|my|our|their))+$/i, "");
  return words ? words[0].toUpperCase() + words.slice(1) : "";
}

export async function createProject(hub: Hub, userId: string, name: string, repo?: string): Promise<{ team: Team; token: string }> {
  return hub.createTeam(name, repo, { ownerId: userId });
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

/* ------------------------- members, invites, deletion ------------------------- */

export async function isOwner(hub: Hub, userId: string, teamId: string): Promise<boolean> {
  return (await hub.db.query(`select 1 from memberships where user_id = $1 and team_id = $2 and role = 'owner'`, [userId, teamId])).length > 0;
}

export async function listMembers(hub: Hub, teamId: string): Promise<{ userId: string; email: string; role: string }[]> {
  const rows = await hub.db.query(`select u.id, u.email, m.role from memberships m join users u on u.id = m.user_id where m.team_id = $1 order by m.role desc, u.email`, [teamId]);
  return rows.map((r) => ({ userId: r.id, email: r.email, role: r.role }));
}

const INVITE_TTL_MS = 7 * 86_400_000;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** One-time invite link token. Only owners can invite. */
export async function createInvite(hub: Hub, ownerId: string, teamId: string): Promise<string> {
  if (!(await isOwner(hub, ownerId, teamId))) throw new Error("Only the project owner can invite people");
  const token = `plminv_${rand(24)}`;
  await hub.db.query(`insert into invites (token_hash, team_id, created_by, expires_at) values ($1,$2,$3,$4)`, [sha(token), teamId, ownerId, new Date(hub.now().getTime() + INVITE_TTL_MS).toISOString().replace(/\.\d+Z$/, "Z")]);
  return token;
}

export async function inviteInfo(hub: Hub, token: string): Promise<{ teamName: string } | undefined> {
  const r = await hub.db.query(`select t.name from invites i join teams t on t.id = i.team_id where i.token_hash = $1 and i.used_by is null and i.expires_at > $2`, [sha(token), new Date(hub.now()).toISOString().replace(/\.\d+Z$/, "Z")]);
  return r[0] ? { teamName: r[0].name } : undefined;
}

export async function acceptInvite(hub: Hub, userId: string, token: string): Promise<Team> {
  const got = await hub.db.query(
    `update invites set used_by = $2 where token_hash = $1 and used_by is null and expires_at > $3 returning team_id`,
    [sha(token), userId, new Date(hub.now()).toISOString().replace(/\.\d+Z$/, "Z")],
  );
  if (!got.length) throw new Error("This invite link is invalid, expired or already used");
  await hub.db.query(`insert into memberships (user_id, team_id, role) values ($1,$2,'member') on conflict do nothing`, [userId, got[0].team_id]);
  await hub.event(got[0].team_id, "member_joined");
  return (await hub.teamById(got[0].team_id))!;
}

export async function removeMember(hub: Hub, ownerId: string, teamId: string, userId: string): Promise<void> {
  if (!(await isOwner(hub, ownerId, teamId))) throw new Error("Only the project owner can remove people");
  if (userId === ownerId) throw new Error("The owner can't be removed; delete the project instead");
  await hub.db.query(`delete from memberships where user_id = $1 and team_id = $2`, [userId, teamId]);
  // their connector tokens for this project stop working too
  await hub.db.query(`update oauth_tokens set revoked = 1 where user_id = $1 and team_id = $2`, [userId, teamId]);
}

/** Owner-only, irreversible: removes the project and everything stored about it. */
export async function deleteProject(hub: Hub, ownerId: string, teamId: string): Promise<void> {
  if (!(await isOwner(hub, ownerId, teamId))) throw new Error("Only the project owner can delete it");
  for (const t of ["claims", "proposals", "drift_checks", "log_entries", "questions", "events", "installs", "invites", "oauth_tokens", "oauth_codes", "memberships", "agent_checks", "races", "plan_sessions", "plan_locks", "lessons", "design_drafts", "plan_checks", "llm_usage", "jobs", "plan_tasks", "plan_run_files", "plan_runs", "plan_uploads", "milestone_reports"]) {
    await hub.db.query(`delete from ${t} where team_id = $1`, [teamId]);
  }
  await hub.db.query(`delete from teams where id = $1`, [teamId]);
}
