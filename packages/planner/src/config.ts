import fs from "node:fs";
import type { ModelSpec } from "./models.js";

export interface PlanConfig {
  /** Writes the first draft (or imports an existing plan). */
  drafter: string;
  /** Sorts collected guesses into choices; never decides them. */
  sorter: string;
  /** Rewrites the plan to agree with the person's decisions. */
  reviser: string;
  /** Turns leftover guesses into general catalog questions. */
  generalizer: string;
  /** False skips that step: it only feeds onplan's own catalog, so the person's AI isn't asked to do it. */
  generalize?: boolean;
  /** Checks a game or app plan is complete against its checklist (DEC-110); the drafter when unset. It never wrote the plan: each call starts fresh. */
  planChecker?: string;
  /** Each outlines the build separately; two or more, from different companies, is the point. */
  outliners: string[];
  models: ModelSpec[];
  /** Rounds of outlines before the tool stops and reports what's left. */
  maxRounds: number;
  /** "manual": a model whose key variable is unset writes prompt files instead. "error": stop. */
  whenKeyMissing: "manual" | "error";
  /** Stop before the next API call once the run's known cost reaches this many dollars. */
  budgetUsd?: number;
}

export const DEFAULT_CONFIG: PlanConfig = {
  drafter: "claude",
  sorter: "claude",
  reviser: "claude",
  generalizer: "claude",
  // Q6: Sonnet writes plans, Haiku runs the outline checks. Q7: DeepSeek is the second outline model.
  outliners: ["claude-outline", "deepseek"],
  models: [
    { id: "claude", api: "anthropic", model: "claude-sonnet-5-6", keyEnv: "ANTHROPIC_API_KEY", maxTokens: 32000, effort: "medium", pricePerMTok: { input: 2, output: 10 } },
    { id: "claude-outline", api: "anthropic", model: "claude-haiku-5-5", keyEnv: "ANTHROPIC_API_KEY", maxTokens: 16000, effort: "low", pricePerMTok: { input: 1, output: 5 } },
    { id: "deepseek", api: "anthropic", model: "deepseek-chat", baseUrl: "https://api.deepseek.com/anthropic", keyEnv: "DEEPSEEK_API_KEY", maxTokens: 8000 },
  ],
  maxRounds: 4,
  whenKeyMissing: "manual",
  budgetUsd: 20,
};

export function loadConfig(file?: string): PlanConfig {
  if (!file || !fs.existsSync(file)) return structuredClone(DEFAULT_CONFIG);
  const user = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<PlanConfig>;
  const cfg = { ...structuredClone(DEFAULT_CONFIG), ...user } as PlanConfig;
  validateConfig(cfg);
  return cfg;
}

export function validateConfig(cfg: PlanConfig): void {
  const ids = new Set(cfg.models.map((m) => m.id));
  for (const role of [cfg.drafter, cfg.sorter, cfg.reviser, cfg.generalizer, ...(cfg.planChecker ? [cfg.planChecker] : []), ...cfg.outliners]) {
    if (!ids.has(role)) throw new Error(`Config names model "${role}" but "models" has no entry with that id`);
  }
  if (!cfg.outliners.length) throw new Error("Config needs at least one outliner");
}
