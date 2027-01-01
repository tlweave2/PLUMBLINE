import { randomBytes } from "node:crypto";
import { AnswerRejected, relayClient, sniffImage, type CallRequest, type PlanConfig, type RelayClient } from "@onplan/planner";
import { readEnv } from "@onplan/core";
import type { Hub } from "./hub.js";
import { DbStore, activeRun } from "./runstore.js";
import { getUpload, uploadSha } from "./uploads.js";

/**
 * Planning with the person's own AI. onplan keeps the plan and checks every answer; it calls no model itself.
 * The planner stops at each model call; that call is a task here, answered over MCP or pasted into the project page.
 */

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");
type Env = Record<string, string | undefined>;

/** onplan runs its own AI only when the operator asked for it and gave it a key. */
export function serverAiOn(env: Env = process.env): boolean {
  return !!env.ANTHROPIC_API_KEY && /^(true|1|yes|on)$/i.test((env.PLAN_WITH_SERVER_AI ?? "").trim());
}

export const OWN_MODEL = "own-ai";
export const isOwnConfig = (c: Pick<PlanConfig, "drafter">) => c.drafter === OWN_MODEL;

/** One AI does every step, so there is one outliner, no price and no budget. */
export function ownAiConfig(env: Env = process.env): PlanConfig {
  const rounds = Number(readEnv("PLAN_MAX_ROUNDS", env) || 2);
  return {
    drafter: OWN_MODEL, sorter: OWN_MODEL, reviser: OWN_MODEL, generalizer: OWN_MODEL, outliners: [OWN_MODEL],
    generalize: false,
    models: [{ id: OWN_MODEL, api: "manual" }],
    maxRounds: Number.isFinite(rounds) && rounds >= 1 ? Math.floor(rounds) : 2,
    whenKeyMissing: "error",
  };
}

export const ownAiClient = (answer?: { callId: string; text: string }): RelayClient => relayClient({ id: OWN_MODEL, api: "manual" }, answer);

export interface PlanTask {
  id: string;
  runId: string;
  callId: string;
  /** survey, draft, import, outline, sort, revise, intent, preview or look. */
  step: string;
  /** Everything the AI needs, with the problems of the last try at the end. */
  prompt: string;
  /** Catalog questions this answer must have an entry for. */
  slots: string[];
  /** Upload paths of the pictures that belong to it. */
  images: string[];
  /** What was wrong with the last answer. */
  errors: string[];
}

/** What each step is, for the page and for the AI. */
export const TASK_TITLE: Record<string, string> = {
  survey: "Read the repo",
  look: "Describe the look",
  intent: "Play the idea back",
  draft: "Write the plan",
  import: "Turn the existing plan into this format",
  outline: "Look for gaps in the plan",
  sort: "Sort the open questions",
  revise: "Put the answers in the plan",
  preview: "Show what it will look like",
};

interface StoredCall { system: string; user: string; slots: string[]; images: string[] }

function promptText(c: StoredCall, errors: string[]): string {
  return [
    c.system.trim(),
    c.user.trim(),
    ...(c.slots.length ? [`## Catalog slots to fill\n\n"catalog" needs one entry for each of these ids: ${c.slots.join(", ")}.`] : []),
    ...(errors.length ? [`## Your previous answer had these problems; fix them and answer again\n\n${errors.map((e) => `- ${e}`).join("\n")}`] : []),
    "Answer with the JSON only, complete, with no text before or after it.",
  ].join("\n\n---\n\n");
}

function toTask(r: any): PlanTask {
  const c = JSON.parse(r.request) as StoredCall;
  const errors = JSON.parse(r.errors) as string[];
  return { id: r.id, runId: r.run_id, callId: r.call_id, step: r.step, prompt: promptText(c, errors), slots: c.slots, images: c.images, errors };
}

/** A task being checked when the server stopped is open again after two minutes. */
const STALE_MS = 2 * 60_000;

/** The task the project's current plan is waiting for, if any. */
export async function openTask(hub: Hub, teamId: string): Promise<PlanTask | undefined> {
  const run = await activeRun(hub.db, teamId);
  if (!run) return undefined;
  const r = (await hub.db.query(`select * from plan_tasks where team_id = $1 and run_id = $2 and status <> 'done' order by created_at desc, id desc limit 1`, [teamId, run.id]))[0];
  return r ? toTask(r) : undefined;
}

/** Keep the call a plan stopped at as its open task. Any older one is over. */
export async function saveTask(hub: Hub, teamId: string, runId: string, call: CallRequest | undefined): Promise<void> {
  const now = iso(hub.now());
  await hub.db.query(`update plan_tasks set status = 'done', updated_at = $4 where team_id = $1 and run_id = $2 and call_id <> $3 and status <> 'done'`, [teamId, runId, call?.callId ?? "", now]);
  if (!call) return;
  const stored: StoredCall = { system: call.system, user: call.user, slots: call.slots ?? [], images: (call.images ?? []).map((i) => i.path) };
  const step = /^r\d+-([a-z]+)-/.exec(call.callId)?.[1] ?? "step";
  await hub.db.query(
    `insert into plan_tasks (id, team_id, run_id, call_id, step, request, created_at, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$7)
     on conflict (team_id, run_id, call_id) do update set request = excluded.request, status = 'open', updated_at = excluded.updated_at`,
    [`task_${randomBytes(9).toString("base64url")}`, teamId, runId, call.callId, step, JSON.stringify(stored), now],
  );
}

/** The pictures of a task, for an AI that can look at them. */
export async function taskImages(hub: Hub, teamId: string, task: PlanTask): Promise<{ data: string; mediaType: string }[]> {
  const out: { data: string; mediaType: string }[] = [];
  for (const p of task.images) {
    const sha = uploadSha(p);
    const up = sha ? await getUpload(hub, teamId, sha, task.runId) : undefined;
    const mediaType = up && sniffImage(up.bytes);
    if (up && mediaType) out.push({ data: up.bytes.toString("base64"), mediaType });
  }
  return out;
}

export interface Submitted {
  accepted: boolean;
  /** Why it wasn't taken, one line each. The plan is where it was. */
  errors: string[];
}

export const MAX_ANSWER_BYTES = 600_000;
const refused = (...errors: string[]): Submitted => ({ accepted: false, errors });

/**
 * Take an answer for a task. `advance` runs the planner with it: the planner's own checks decide, nothing is saved
 * when they say no, and the task stays open with the reasons. It returns false when the plan no longer wanted this answer.
 */
export async function submitAnswer(hub: Hub, teamId: string, taskId: string, text: string, advance: (store: DbStore, client: RelayClient) => Promise<boolean>): Promise<Submitted> {
  const now = hub.now();
  const row = (await hub.db.query(`select * from plan_tasks where team_id = $1 and id = $2`, [teamId, taskId]))[0];
  if (!row) return refused(`There is no task ${taskId} on this project. Get the current one first.`);
  const run = await activeRun(hub.db, teamId);
  if (row.status === "done" || run?.id !== row.run_id) return refused(`Task ${taskId} is already finished, so this answer wasn't used. Get the current one first.`);
  if (Buffer.byteLength(text) > MAX_ANSWER_BYTES) return refused("The answer is too long. Send only the JSON the task asks for.");
  const claimed = await hub.db.query(
    `update plan_tasks set status = 'checking', updated_at = $3 where id = $1 and (status = 'open' or (status = 'checking' and updated_at < $2)) returning id`,
    [taskId, iso(new Date(now.getTime() - STALE_MS)), iso(now)],
  );
  if (!claimed.length) return refused("Another answer to this task is being checked right now. Wait a few seconds, then get the current task.");
  const reopen = async (errors: string[]) => {
    await hub.db.query(`update plan_tasks set status = 'open', errors = $2, updated_at = $3 where id = $1`, [taskId, JSON.stringify(errors), iso(hub.now())]);
    return refused(...errors);
  };
  try {
    const used = await advance(await DbStore.open(hub.db, teamId, row.run_id, { hold: true }), ownAiClient({ callId: row.call_id, text }));
    if (!used) return refused("The plan has moved on, so this answer wasn't used. Get the current task.");
  } catch (e) {
    if (e instanceof AnswerRejected) return reopen(e.errors);
    const taken = await hub.db.query(`select 1 from plan_run_files where team_id = $1 and run_id = $2 and path = $3`, [teamId, row.run_id, `calls/${row.call_id}.json`]);
    if (taken.length) {
      await hub.db.query(`update plan_tasks set status = 'done', updated_at = $2 where id = $1`, [taskId, iso(hub.now())]);
      throw e;
    }
    console.error(`[plan] answer to ${row.step} could not be used: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    return reopen([e instanceof Error && e.name === "Error" ? e.message : "onplan couldn't read parts of this answer. Check that every field has the type the instructions ask for."]);
  }
  return { accepted: true, errors: [] };
}
