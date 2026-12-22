import { spawn, spawnSync, execFileSync } from "node:child_process";
import { readFileSync, promises as fs } from "node:fs";
import path from "node:path";

export interface RaceOptions {
  step: number | string;
  agents: string[];
  timeoutMinutes: number;
  check?: string;
  upload: boolean;
  repoDir: string;
}
export interface RaceResult {
  step: number | string;
  agent: string;
  passed: boolean;
  seconds: number;
  costUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  files: string[];
  added: number;
  removed: number;
  branch: string;
  exitCode: number;
  timedOut: boolean;
}

export const DEFAULT_AGENT_COMMANDS: Record<string, string> = {
  claude: `claude -p {prompt} --output-format json --permission-mode acceptEdits --allowedTools "Bash(npm *)" "Bash(node *)" "Bash(git status*)" "Bash(git diff*)"`,
  codex: `codex exec --json --full-auto {prompt}`,
};

function git(dir: string, args: string[]): string {
  return execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

function readMaybe(file: string): string {
  try { return readFileSync(file, "utf8"); } catch { return ""; }
}

function stepTextAndCheck(repoDir: string, step: number | string, explicitCheck?: string): { text: string; check: string } {
  const stepsMd = readMaybe(path.join(repoDir, "BUILD_STEPS.md"));
  if (stepsMd && typeof step === "number") {
    const lines = stepsMd.split(/\r?\n/);
    const start = lines.findIndex((l) => new RegExp(`^##\\s+Step\\s+${step}:`).test(l));
    if (start < 0) throw new Error(`Step ${step} not found in BUILD_STEPS.md`);
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) { end = i; break; }
    const body = lines.slice(start, end).join("\n");
    const checkLine = body.split(/\r?\n/).find((l) => /^\s*[-*]\s*\*\*Check:\*\*/.test(l)) ?? "";
    const check = explicitCheck ?? /`([^`]+)`/.exec(checkLine)?.[1];
    if (!check) throw new Error(`Step ${step} has no Check command in backticks`);
    return { text: body.trim(), check };
  }
  const buildMd = readMaybe(path.join(repoDir, "BUILD.md"));
  if (buildMd) {
    const line = buildMd.split(/\r?\n/).find((l) => l.includes(`**${step}**`));
    if (!line) throw new Error(`Milestone ${step} not found in BUILD.md`);
    if (!explicitCheck) throw new Error("--check is required when the plan is BUILD.md");
    return { text: line.trim(), check: explicitCheck };
  }
  throw new Error("No BUILD_STEPS.md or BUILD.md found");
}

function stamp(d = new Date()): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z").replace("T", "-").slice(0, 15);
}

function killTree(pid: number | undefined) {
  if (!pid) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-pid);
  } catch {}
}

/** Parse Claude JSON or Codex JSON-line output for cost and token counts (DEC-48). */
export function parseAgentOutput(stdout: string): { costUsd: number | null; inputTokens: number | null; outputTokens: number | null } {
  let costUsd: number | null = null;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  const take = (obj: any) => {
    if (!obj || typeof obj !== "object") return;
    if (typeof obj.total_cost_usd === "number") costUsd = obj.total_cost_usd;
    const u = obj.usage ?? obj.token_usage ?? obj.tokens;
    if (u && typeof u === "object") {
      if (typeof u.input_tokens === "number") inputTokens = (inputTokens ?? 0) + u.input_tokens;
      if (typeof u.output_tokens === "number") outputTokens = (outputTokens ?? 0) + u.output_tokens;
      if (typeof u.prompt_tokens === "number") inputTokens = (inputTokens ?? 0) + u.prompt_tokens;
      if (typeof u.completion_tokens === "number") outputTokens = (outputTokens ?? 0) + u.completion_tokens;
    }
    if (typeof obj.input_tokens === "number") inputTokens = (inputTokens ?? 0) + obj.input_tokens;
    if (typeof obj.output_tokens === "number") outputTokens = (outputTokens ?? 0) + obj.output_tokens;
  };
  const trimmed = stdout.trim();
  try { take(JSON.parse(trimmed)); return { costUsd, inputTokens, outputTokens }; } catch {}
  for (const line of trimmed.split(/\r?\n/)) {
    const l = line.trim();
    if (!l.startsWith("{")) continue;
    try { take(JSON.parse(l)); } catch {}
  }
  return { costUsd, inputTokens, outputTokens };
}

/** Quote an argument for cmd.exe (used only to launch .cmd shims on Windows). */
export function quotePrompt(prompt: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === "win32") {
    // cmd.exe does not expand backticks or $(), so double quotes protect them. Escape embedded quotes,
    // put every % outside quotes as ^% so %VAR% is never expanded, and flatten newlines to stay on one line.
    const flat = prompt.replace(/\r?\n/g, "\\n");
    return flat.split("%").map((part) => `"${part.replace(/"/g, '\\"')}"`).join("^%");
  }
  return `'${prompt.replace(/'/g, "'\\''")}'`;
}

/** Split a command template into argv, honouring single and double quotes and backslash escapes. */
export function splitCommand(cmd: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let started = false;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < cmd.length && (cmd[i + 1] === '"' || cmd[i + 1] === "\\")) cur += cmd[++i];
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (ch === "\\" && i + 1 < cmd.length) {
      cur += cmd[++i];
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) { out.push(cur); cur = ""; started = false; }
    } else {
      cur += ch;
      started = true;
    }
  }
  if (started) out.push(cur);
  return out;
}

/** Build the argv for one agent: the prompt is one argument, never shell syntax. */
export function buildAgentArgv(rawCmd: string, prompt: string): string[] {
  return splitCommand(rawCmd).map((tok) => (tok.includes("{prompt}") ? tok.split("{prompt}").join(prompt) : tok));
}

function runCommand(argv: string[], cwd: string, timeoutMs?: number): Promise<{ code: number; stdout: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(argv[0], argv.slice(1), { cwd, shell: false, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
    let stdout = "";
    let timedOut = false;
    const timer = timeoutMs ? setTimeout(() => { timedOut = true; killTree(child.pid); }, timeoutMs) : undefined;
    child.stdout?.on("data", (d) => { if (stdout.length < 200_000) stdout += String(d); });
    child.stderr?.on("data", () => {});
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, timedOut });
    });
    child.on("error", () => { if (timer) clearTimeout(timer); resolve({ code: 1, stdout, timedOut }); });
  });
}

/** Run a command. Windows .cmd/.bat shims need cmd.exe; their arguments are quoted, never raw prompt text. */
function runAgentCommand(argv: string[], cwd: string, timeoutMs?: number): Promise<{ code: number; stdout: string; timedOut: boolean }> {
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(argv[0])) {
    const line = argv.map((a) => quotePrompt(a, "win32")).join(" ");
    return new Promise((resolve) => {
      const child = spawn(line, { cwd, shell: true, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let timedOut = false;
      const timer = timeoutMs ? setTimeout(() => { timedOut = true; killTree(child.pid); }, timeoutMs) : undefined;
      child.stdout?.on("data", (d) => { if (stdout.length < 200_000) stdout += String(d); });
      child.stderr?.on("data", () => {});
      child.on("close", (code) => { if (timer) clearTimeout(timer); resolve({ code: code ?? 1, stdout, timedOut }); });
      child.on("error", () => { if (timer) clearTimeout(timer); resolve({ code: 1, stdout, timedOut }); });
    });
  }
  return runCommand(argv, cwd, timeoutMs);
}

/** Race one build step across several agents in separate git worktrees (DEC-45 to DEC-48). */
export async function runRace(options: RaceOptions): Promise<RaceResult[]> {
  const repoDir = path.resolve(options.repoDir);
  const { text, check } = stepTextAndCheck(repoDir, options.step, options.check);
  const prompt = `You are working in a git worktree of this repo. Do this build step and nothing else, following AGENTS.md: ${text} When the step's Check passes, stop. Do not push, merge or change any other branch.`;
  let commands: Record<string, string> = { ...DEFAULT_AGENT_COMMANDS };
  try {
    const cfg = JSON.parse(await fs.readFile(path.join(repoDir, "plumbline.race.json"), "utf8"));
    commands = { ...commands, ...cfg };
  } catch {}
  const baseHead = git(repoDir, ["rev-parse", "HEAD"]);
  const results = await Promise.all(
    options.agents.map(async (agent): Promise<RaceResult> => {
      const branch = `race/step-${options.step}-${agent}-${stamp()}`;
      const worktree = path.join(repoDir, ".plumbline", "race", branch);
      git(repoDir, ["worktree", "add", worktree, "-b", branch]);
      const rawCmd = commands[agent] ?? DEFAULT_AGENT_COMMANDS[agent];
      if (!rawCmd) throw new Error(`No command for agent ${agent}`);
      const argv = buildAgentArgv(rawCmd, prompt);
      const t0 = Date.now();
      const agentRun = await runAgentCommand(argv, worktree, Math.max(1, options.timeoutMinutes * 60_000));
      const seconds = Math.round((Date.now() - t0) / 1000);
      const parsed = parseAgentOutput(agentRun.stdout);
      let dirty = "";
      try { dirty = git(worktree, ["status", "--porcelain"]); } catch {}
      if (dirty) {
        try { git(worktree, ["add", "-A"]); git(worktree, ["commit", "-m", `race: ${agent} step ${options.step}`]); } catch {}
      }
      let files: string[] = [], added = 0, removed = 0;
      try {
        const names = git(worktree, ["diff", "--name-only", baseHead]);
        files = names.split(/\r?\n/).filter(Boolean);
        const num = git(worktree, ["diff", "--numstat", baseHead]);
        for (const l of num.split(/\r?\n/).filter(Boolean)) {
          const [a, r] = l.split("\t");
          added += Number(a) || 0;
          removed += Number(r) || 0;
        }
      } catch {}
      const checkArgv = splitCommand(check);
      const checkRun = agentRun.timedOut ? { code: 1, timedOut: true } : await runAgentCommand(checkArgv, worktree);
      return {
        step: options.step,
        agent,
        passed: !agentRun.timedOut && checkRun.code === 0,
        seconds,
        costUsd: parsed.costUsd,
        inputTokens: parsed.inputTokens,
        outputTokens: parsed.outputTokens,
        files,
        added,
        removed,
        branch,
        exitCode: checkRun.code,
        timedOut: agentRun.timedOut,
      };
    }),
  );
  const resultsPath = path.join(repoDir, "race-results.json");
  let existing: any[] = [];
  try { existing = JSON.parse(await fs.readFile(resultsPath, "utf8")); } catch {}
  await fs.writeFile(resultsPath, JSON.stringify([...(Array.isArray(existing) ? existing : []), ...results], null, 2) + "\n");
  console.log(renderScoreboard(results));
  console.log("\nWorktrees were kept. Remove them with:");
  for (const r of results) console.log(`  git worktree remove .plumbline/race/${r.branch}`);
  return results;
}

export function renderScoreboard(results: RaceResult[]): string {
  const rows = results.map((r) => {
    const cost = r.costUsd !== null ? `$${r.costUsd.toFixed(4)}` : r.inputTokens !== null || r.outputTokens !== null ? `${r.inputTokens ?? 0}/${r.outputTokens ?? 0} tok` : "—";
    return `| ${r.agent} | ${r.timedOut ? "timeout" : r.passed ? "pass" : "fail"} | ${r.seconds}s | ${cost} | ${r.files.length} | +${r.added}/-${r.removed} |`;
  });
  return ["| Agent | Check | Time | Cost | Files | Lines |", "|---|---|---|---|---|---|", ...rows].join("\n");
}
