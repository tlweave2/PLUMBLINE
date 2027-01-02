/** A person's own lessons from their earlier plans (DEC-111), kept in the lessons table of their account. */
import type { Lesson } from "@onplan/planner";
import type { Hub } from "./hub.js";

const KINDS = new Set(["cover", "taste", "correction"]);

/** Who a project's runs learn for: its owner. */
export async function lessonOwner(hub: Hub, teamId: string): Promise<string | undefined> {
  const rows = (await hub.db.query(`select user_id from memberships where team_id = $1 and role = 'owner' order by user_id limit 1`, [teamId])) as { user_id: string }[];
  return rows[0]?.user_id;
}

export async function readLessons(hub: Hub, userId: string, limit = 200): Promise<Lesson[]> {
  const rows = (await hub.db.query(`select kind, pack, topic, question, created_at from lessons where user_id = $1 and kind in ('cover', 'taste', 'correction') order by id desc limit $2`, [userId, limit])) as { kind: string; pack: string | null; topic: string | null; question: string; created_at: string }[];
  return rows.filter((r) => KINDS.has(r.kind) && r.pack).map((r) => ({ kind: r.kind as Lesson["kind"], pack: r.pack as Lesson["pack"], topic: r.topic ?? "", text: r.question, at: r.created_at.slice(0, 10) }));
}

export async function saveLessons(hub: Hub, teamId: string, userId: string, lessons: Lesson[], buildTypes: string[]): Promise<void> {
  for (const l of lessons) {
    if (!KINDS.has(l.kind)) continue;
    await hub.db.query(`insert into lessons (team_id, created_at, user_id, build_types, question, kind, pack, topic) values ($1, $2, $3, $4, $5, $6, $7, $8)`, [teamId, l.at, userId, JSON.stringify(buildTypes), l.text, l.kind, l.pack, l.topic]);
  }
}

/** Forget everything onplan learned from this person's plans. Returns how many were removed. */
export async function forgetLessons(hub: Hub, userId: string): Promise<number> {
  const rows = (await hub.db.query(`delete from lessons where user_id = $1 and kind in ('cover', 'taste', 'correction') returning id`, [userId])) as unknown[];
  return rows.length;
}

export async function countLessons(hub: Hub, userId: string): Promise<number> {
  const rows = (await hub.db.query(`select count(*)::int as n from lessons where user_id = $1 and kind in ('cover', 'taste', 'correction')`, [userId])) as { n: number }[];
  return Number(rows[0]?.n ?? 0);
}
