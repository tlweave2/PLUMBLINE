import { readEnv, type Llm, type LlmUsage } from "@onplan/core";
import type { Hub } from "./hub.js";

/** USD per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
}

export const DEFAULT_PRICES: Record<string, ModelPrice> = {
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 1, output: 5 },
  "deepseek-chat": { input: 0.27, output: 1.1 },
};

export const DEFAULT_PROJECT_BUDGET_USD = 25;

/** Price table, overridable by ONPLAN_PRICES as JSON: {"model": {"input": USD per M, "output": USD per M}}. */
export function priceTable(env: Record<string, string | undefined> = process.env): Record<string, ModelPrice> {
  const table: Record<string, ModelPrice> = { ...DEFAULT_PRICES };
  const raw = readEnv("PRICES", env);
  if (!raw) return table;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [model, p] of Object.entries(parsed as Record<string, any>)) {
        const input = Number(p?.input ?? p?.inputPerMTok);
        const output = Number(p?.output ?? p?.outputPerMTok);
        if (Number.isFinite(input) && Number.isFinite(output)) table[model] = { input, output };
      }
    }
  } catch {
    /* a broken override keeps the defaults */
  }
  return table;
}

export function priceFor(model: string, env: Record<string, string | undefined> = process.env): ModelPrice {
  return priceTable(env)[model] ?? { input: 0, output: 0 };
}

export function usageCost(model: string, usage: { inputTokens?: number; outputTokens?: number }, env: Record<string, string | undefined> = process.env): number {
  const p = priceFor(model, env);
  const input = Number(usage.inputTokens ?? 0);
  const output = Number(usage.outputTokens ?? 0);
  return (input * p.input + output * p.output) / 1_000_000;
}

export function budgetUsd(env: Record<string, string | undefined> = process.env): number {
  const raw = readEnv("PROJECT_BUDGET_USD", env);
  if (raw === undefined || raw === "") return DEFAULT_PROJECT_BUDGET_USD;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_PROJECT_BUDGET_USD;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export async function recordUsage(
  hub: Hub,
  teamId: string,
  model: string,
  usage: { inputTokens?: number; outputTokens?: number },
  source: string,
  env: Record<string, string | undefined> = process.env,
): Promise<number> {
  const usd = usageCost(model, usage, env);
  await hub.db.query(
    `insert into llm_usage (team_id, at, model, input_tokens, output_tokens, usd, source) values ($1,$2,$3,$4,$5,$6,$7)`,
    [teamId, iso(hub.now()), model, Number(usage.inputTokens ?? 0), Number(usage.outputTokens ?? 0), usd, source],
  );
  return usd;
}

/** USD spent by this project in the current calendar month (UTC). */
export async function spentThisMonth(hub: Hub, teamId: string, now: Date = hub.now()): Promise<number> {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const r = (await hub.db.query(`select coalesce(sum(usd), 0) as total from llm_usage where team_id = $1 and at >= $2 and at < $3`, [teamId, iso(start), iso(next)]))[0];
  return Number(r?.total ?? 0);
}

export async function overBudget(hub: Hub, teamId: string, env: Record<string, string | undefined> = process.env, now: Date = hub.now()): Promise<boolean> {
  return (await spentThisMonth(hub, teamId, now)) >= budgetUsd(env);
}

/** Throws when the project has used its monthly AI budget. */
export async function assertBudget(hub: Hub, teamId: string, env: Record<string, string | undefined> = process.env, now: Date = hub.now()): Promise<void> {
  const budget = budgetUsd(env);
  if ((await spentThisMonth(hub, teamId, now)) >= budget) {
    throw new Error(`This project has used its $${budget} AI budget for this month.`);
  }
}

/** Wrap a model call so it checks the project budget first and records its token usage and cost. */
export function meteredLlm(hub: Hub, teamId: string, source: string, llm: Llm, env: Record<string, string | undefined> = process.env): Llm {
  return async (system, user, opts) => {
    await assertBudget(hub, teamId, env);
    const seen: LlmUsage[] = [];
    try {
      return await llm(system, user, {
        ...opts,
        onUsage: (usage) => {
          seen.push(usage);
          opts?.onUsage?.(usage);
        },
      });
    } finally {
      for (const u of seen) await recordUsage(hub, teamId, u.model, u, source, env);
    }
  };
}
