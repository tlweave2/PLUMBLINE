import test, { after } from "node:test";
import assert from "node:assert/strict";
import { openPglite, migrate, Hub, signUp, createProject, lessonOwner, readLessons, saveLessons, forgetLessons, countLessons } from "../src/index.js";

// DEC-111: what onplan learns from a person's runs stays in their own account, and they can forget it.

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

test("lessons are kept per account, read newest first, and forgotten on request", async () => {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  const hub = new Hub(db);
  const tim = await signUp(hub, "tim@example.com", "a long password");
  const other = await signUp(hub, "other@example.com", "a long password");
  const { team } = await createProject(hub, tim.id, "Castle", "acme/castle");
  const { team: theirs } = await createProject(hub, other.id, "Theirs", "acme/theirs");
  assert.equal(await lessonOwner(hub, team.id), tim.id);
  await saveLessons(hub, team.id, tim.id, [
    { kind: "taste", topic: "Art style?", text: 'onplan suggested "storybook"; they chose "pixel art".', pack: "game", at: "2027-01-01" },
    { kind: "cover", topic: "Sound", text: "No music for the map.", pack: "game", at: "2027-01-02" },
  ], ["game", "web"]);
  await saveLessons(hub, theirs.id, other.id, [{ kind: "cover", topic: "Accessibility", text: "No keyboard use.", pack: "app", at: "2027-01-02" }], ["web"]);
  // An old row from before DEC-111 is never read as a lesson.
  await db.query(`insert into lessons (team_id, created_at, user_id, build_types, question) values ($1, $2, $3, '[]', 'an old question')`, [team.id, "2026-12-01", tim.id]);
  const mine = await readLessons(hub, tim.id);
  assert.deepEqual(mine.map((l) => [l.kind, l.topic, l.text, l.pack, l.at]), [
    ["cover", "Sound", "No music for the map.", "game", "2027-01-02"],
    ["taste", "Art style?", 'onplan suggested "storybook"; they chose "pixel art".', "game", "2027-01-01"],
  ]);
  assert.equal(await countLessons(hub, other.id), 1);
  assert.equal(await forgetLessons(hub, tim.id), 2);
  assert.deepEqual(await readLessons(hub, tim.id), []);
  assert.equal(await countLessons(hub, other.id), 1, "forgetting is per account");
});
