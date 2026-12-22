#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { parsePlan, progress, SKELETON, generatePlan, anthropicLlm, lintPlan, healthText, chooseSource, renderAgentFiles, inSync, mcpConfigs, codexToml, SOURCES, isClaudeImport, agentLint, readiness, applyFixes, type AgentFinding, type AgentLintInput } from "@plumbline/core";
import { runGitChecks } from "./gitchecks.js";
import { PlanStore, findBuildFile, snapshotDir } from "@plumbline/core/store";
import { createServer, AGENT_SNIPPET } from "./server.js";
import { runRace } from "./race.js";

const HELP = `plumbline-mcp — local MCP server for BUILD.md

Usage:
  plumbline-mcp [--file BUILD.md]   run the MCP server on stdio (default)
  plumbline-mcp init [title]        create BUILD.md and add the agent snippet to CLAUDE.md and AGENTS.md
  plumbline-mcp generate [--force] [--describe "text"]  have AI draft BUILD.md from this repo (needs ANTHROPIC_API_KEY)
  plumbline-mcp health              list gaps in your plan (missing owners, stale questions, ...)
  plumbline-mcp status              print milestone progress and open questions
  plumbline-mcp push                upload BUILD.md to your hosted team (shares log + questions)
  plumbline-mcp pull                download the team's merged BUILD.md over the local one
  plumbline-mcp doctor [--json]     check your setup and say what to fix
  plumbline-mcp fix                 apply the automatic agent-file fixes on a new local branch
  plumbline-mcp race --step N [--agents claude,codex] [--timeout 30] [--check "CMD"] [--upload]
                                    run one build step with several agents in separate git worktrees
  plumbline-mcp sync-agents [--from CLAUDE.md|AGENTS.md]  write each agent's instructions file from one source
  plumbline-mcp connect [--url URL]  write MCP config for Claude Code, Cursor and Copilot (prints the Codex line)
  plumbline-mcp snippet             print the snippet agents need in CLAUDE.md / AGENTS.md

Environment:
  PLUMBLINE_URL      hosted app base URL, e.g. https://plumbline.example.com (push/pull)
  PLUMBLINE_TOKEN    your team's agent token (push/pull)
  ANTHROPIC_API_KEY  for generate (optional ANTHROPIC_BASE_URL, PLUMBLINE_MODEL)
  PLUMBLINE_AUTHOR   name to log entries under (default: git user.name, else OS user)
`;

function author(): string {
  if (process.env.PLUMBLINE_AUTHOR) return process.env.PLUMBLINE_AUTHOR;
  try {
    const n = execFileSync("git", ["config", "user.name"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (n) return `${n}/agent`;
  } catch {}
  return `${os.userInfo().username}/agent`;
}

async function resolveFile(args: string[]): Promise<string | undefined> {
  const i = args.indexOf("--file");
  if (i >= 0 && args[i + 1]) return path.resolve(args[i + 1]);
  if (process.env.PLUMBLINE_FILE) return path.resolve(process.env.PLUMBLINE_FILE);
  return findBuildFile(process.cwd());
}

async function addSnippet(dir: string, name: string): Promise<boolean> {
  const f = path.join(dir, name);
  let cur = "";
  try {
    cur = await fs.readFile(f, "utf8");
  } catch {}
  if (cur.includes("## Plumbline")) return false;
  await fs.writeFile(f, cur ? cur.replace(/\n*$/, "\n\n") + AGENT_SNIPPET : AGENT_SNIPPET);
  return true;
}

const read = (f: string) => fs.readFile(f, "utf8").catch(() => undefined);

/**
 * Keep every agent's instruction file in step. Whichever of CLAUDE.md / AGENTS.md the repo already has is the
 * source (CLAUDE.md if both are hand-written); Copilot's and Cursor's files and the other of the pair are generated.
 */
async function syncAgents(dir: string, prefer?: (typeof SOURCES)[number]): Promise<string[]> {
  const notes: string[] = [];
  const files = { "CLAUDE.md": await read(path.join(dir, "CLAUDE.md")), "AGENTS.md": await read(path.join(dir, "AGENTS.md")) };
  const choice = chooseSource(files, prefer);
  const source = choice.source ?? "CLAUDE.md";
  if (choice.conflict) notes.push(`CLAUDE.md and AGENTS.md both exist and differ. Using ${source} as the source; the other is replaced (a copy is kept as <name>.bak).`);
  if (await addSnippet(dir, source)) notes.push(`Added Plumbline snippet to ${source}`);
  const content = (await read(path.join(dir, source))) ?? "";
  const claudeImport = source === "AGENTS.md" && isClaudeImport(files["CLAUDE.md"]);
  for (const [rel, text] of Object.entries(renderAgentFiles(source, content))) {
    if (claudeImport && rel === "CLAUDE.md") continue;
    const f = path.join(dir, rel);
    const cur = await read(f);
    if (cur === text) continue;
    if (cur !== undefined && choice.conflict && SOURCES.includes(rel as any)) await fs.writeFile(f + ".bak", cur);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, text);
    notes.push(`${cur === undefined ? "Wrote" : "Updated"} ${rel} (generated from ${source})`);
  }
  if (!notes.length) notes.push(`Agent files already match ${source}`);
  return notes;
}

async function localAgentInput(dir: string): Promise<AgentLintInput> {
  let tree: string[] = [];
  try {
    tree = execFileSync("git", ["ls-files"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 20_000_000 }).split(/\r?\n/).filter(Boolean);
  } catch {}
  const files: Record<string, string> = {};
  const want = (p: string) =>
    /(^|\/)(AGENTS|CLAUDE|SPEC|BUILD_STEPS|PROGRESS|DECISIONS|BUILD)\.md$/.test(p) ||
    p === ".env.example" || p === ".claude/settings.json" || p === ".github/copilot-instructions.md" ||
    /^\.cursor\/rules\/.*\.mdc$/.test(p) || /(^|\/)package\.json$/.test(p) || p === ".gitignore" ||
    /^(packages|apps|scripts)\/.*\.(ts|tsx|mjs|js)$/.test(p);
  for (const p of tree) {
    if (!want(p)) continue;
    try { files[p] = await fs.readFile(path.join(dir, p), "utf8"); } catch {}
  }
  for (const p of ["AGENTS.md", "CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md", "BUILD.md", ".env.example", ".claude/settings.json", ".github/copilot-instructions.md", ".cursor/rules/plumbline.mdc"]) {
    if (files[p] === undefined) { const t = await read(path.join(dir, p)); if (t !== undefined) files[p] = t; }
  }
  return { files, tree };
}

async function localAgentFindings(dir: string): Promise<AgentFinding[]> {
  return agentLint(await localAgentInput(dir));
}

function git(dir: string, args: string[]): string {
  return execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] && !args[0].startsWith("--") ? args[0] : "serve";
  if (args.includes("-h") || args.includes("--help") || cmd === "help") return void process.stdout.write(HELP);

  if (cmd === "snippet") return void process.stdout.write(AGENT_SNIPPET);

  if (cmd === "init") {
    const dir = process.cwd();
    const file = path.join(dir, "BUILD.md");
    try {
      await fs.access(file);
      console.log("BUILD.md already exists, leaving it alone.");
    } catch {
      await fs.writeFile(file, SKELETON(args[1] ?? path.basename(dir)));
      console.log("Created BUILD.md");
    }
    // DEC-21: a new repo starts in the recommended layout (AGENTS.md is the file, CLAUDE.md only imports it).
    // An existing full CLAUDE.md keeps today's behavior and gets the snippet instead.
    const curClaude = await read(path.join(dir, "CLAUDE.md"));
    const fullClaude = curClaude !== undefined && !isClaudeImport(curClaude);
    if (!fullClaude) {
      const agentsPath = path.join(dir, "AGENTS.md");
      if (!(await read(agentsPath))) { await fs.writeFile(agentsPath, AGENT_SNIPPET); console.log("Created AGENTS.md"); }
      const claudePath = path.join(dir, "CLAUDE.md");
      if (curClaude === undefined) { await fs.writeFile(claudePath, "@AGENTS.md\n"); console.log("Created CLAUDE.md (imports AGENTS.md)"); }
    }
    for (const n of await syncAgents(dir)) console.log(n);
    console.log(`\nNext: register the server with your agent:\n  claude mcp add plumbline -- node ${process.argv[1]}\nor run: plumbline-mcp connect   (writes config for Cursor and Copilot too). Then: plumbline-mcp doctor`);
    return;
  }

  if (cmd === "sync-agents") {
    const i = args.indexOf("--from");
    const from = i >= 0 ? args[i + 1] : undefined;
    if (from && !SOURCES.includes(from as any)) { console.error("--from must be CLAUDE.md or AGENTS.md"); process.exit(1); }
    for (const n of await syncAgents(process.cwd(), from as any)) console.log(n);
    return;
  }

  if (cmd === "connect") {
    const i = args.indexOf("--url");
    const url = i >= 0 ? args[i + 1] : undefined;
    const target = url ? { url } : { command: "node", args: [path.resolve(process.argv[1])] };
    for (const c of mcpConfigs(target)) {
      const f = path.join(process.cwd(), c.path);
      if (await read(f)) { console.log(`${c.path} exists; add the plumbline server to it yourself (${c.agent}):\n${c.content}`); continue; }
      await fs.mkdir(path.dirname(f), { recursive: true });
      await fs.writeFile(f, c.content);
      console.log(`Wrote ${c.path} for ${c.agent}`);
    }
    console.log(`\nCodex reads ~/.codex/config.toml. Add this there:\n${codexToml(target)}`);
    return;
  }

  if (cmd === "doctor") {
    const json = args.includes("--json");
    let bad = 0;
    const lines: string[] = [];
    const planFindings: { ok: boolean; message: string; fix?: string }[] = [];
    const ok = (m: string) => { lines.push(`  ok    ${m}`); planFindings.push({ ok: true, message: m }); };
    const info = (m: string) => { lines.push(`  info  ${m}`); };
    const no = (m: string, fix: string) => { bad++; lines.push(`  FIX   ${m}\n        -> ${fix}`); planFindings.push({ ok: false, message: m, fix }); };
    const f = await resolveFile(args);
    if (!f) no("No BUILD.md found here or above", "run: plumbline-mcp init");
    else {
      const plan = parsePlan(await fs.readFile(f, "utf8"));
      plan.milestones.length ? ok(`BUILD.md found (${plan.milestones.length} milestones, ${plan.decisions.length} decisions)`) : no("BUILD.md has no milestones", "add lines like: - [ ] **M1** Title — owner: you");
      const dir = path.dirname(f);
      const files = { "CLAUDE.md": await read(path.join(dir, "CLAUDE.md")), "AGENTS.md": await read(path.join(dir, "AGENTS.md")) };
      const choice = chooseSource(files);
      if (!choice.source) no("No CLAUDE.md or AGENTS.md", "run: plumbline-mcp init");
      else {
        const src = files[choice.source]!;
        src.includes("## Plumbline") ? ok(`${choice.source} tells agents to use the plan`) : no(`${choice.source} is missing the Plumbline snippet`, "run: plumbline-mcp sync-agents");
        if (choice.conflict) no("CLAUDE.md and AGENTS.md are both hand-written and differ", "pick one: plumbline-mcp sync-agents --from CLAUDE.md");
        const existing: Record<string, string | undefined> = {};
        for (const rel of [".github/copilot-instructions.md", ".cursor/rules/plumbline.mdc", "AGENTS.md", "CLAUDE.md"]) existing[rel] = await read(path.join(dir, rel));
        const stale = inSync(choice.source, src, existing);
        stale.length ? no(`Out of date or missing: ${stale.join(", ")}`, "run: plumbline-mcp sync-agents") : ok("Codex, Copilot and Cursor instruction files match " + choice.source);
      }
    }
    const base = process.env.PLUMBLINE_URL?.replace(/\/$/, "");
    if (!base || !process.env.PLUMBLINE_TOKEN) info("PLUMBLINE_URL / PLUMBLINE_TOKEN not set: fine for local-only use; needed to share with teammates");
    else {
      try {
        const r = await fetch(`${base}/api/plan`, { headers: { authorization: `Bearer ${process.env.PLUMBLINE_TOKEN}` } });
        r.status === 401 ? no("Server rejected the team token", "copy the token again from the team creation screen")
          : r.ok || r.status === 404 ? ok(`hosted server reachable at ${base}${r.status === 404 ? " (no plan pushed yet: run plumbline-mcp push)" : ""}`)
          : no(`hosted server answered ${r.status}`, "check PLUMBLINE_URL");
      } catch {
        no(`cannot reach ${base}`, "check PLUMBLINE_URL and your network");
      }
    }

    // Agent files: deterministic checks + git checks (DEC-30).
    const dir = f ? path.dirname(f) : process.cwd();
    let tree: string[] = [];
    try {
      tree = execFileSync("git", ["ls-files"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 20_000_000 }).split(/\r?\n/).filter(Boolean);
    } catch {}
    const agentInput: Record<string, string> = {};
    const want = (p: string) =>
      /(^|\/)(AGENTS|CLAUDE|SPEC|BUILD_STEPS|PROGRESS|DECISIONS|BUILD)\.md$/.test(p) ||
      p === ".env.example" || p === ".claude/settings.json" || p === ".github/copilot-instructions.md" ||
      /^\.cursor\/rules\/.*\.mdc$/.test(p) || /(^|\/)package\.json$/.test(p) || p === ".gitignore" ||
      /^(packages|apps|scripts)\/.*\.(ts|tsx|mjs|js)$/.test(p);
    const paths = new Set([...tree, "AGENTS.md", "CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md", "BUILD.md", ".env.example", ".claude/settings.json", ".github/copilot-instructions.md", ".cursor/rules/plumbline.mdc"]);
    for (const p of paths) {
      if (!want(p) || p.endsWith("package-lock.json")) continue;
      try { agentInput[p] = await fs.readFile(path.join(dir, p), "utf8"); } catch {}
    }
    const gitFindings = await runGitChecks(undefined, dir);
    const lintFindings = agentLint({ files: agentInput, tree });
    const agentFiles: AgentFinding[] = [...gitFindings, ...lintFindings];
    const ready = readiness(agentFiles);

    if (json) {
      process.stdout.write(JSON.stringify({ plan: planFindings, agentFiles, ready: ready.ready }, null, 2) + "\n");
      process.exit(bad > 0 || !ready.ready ? 1 : 0);
    }
    for (const l of lines) console.log(l);
    console.log("\nAgent files");
    if (!agentFiles.length) console.log("  ok    agent files ready");
    else for (const a of agentFiles) console.log(a.level === "info" ? `  info  ${a.code} ${a.message}` : `  FIX   ${a.code} ${a.message}`);
    console.log(bad || !ready.ready ? `\n${bad} thing(s) to fix.` : "\nAll good.");
    process.exit(bad > 0 || !ready.ready ? 1 : 0);
  }

  if (cmd === "fix") {
    const dir = process.cwd();
    let status = "";
    try { status = git(dir, ["status", "--porcelain"]); } catch (e: any) { console.error(`Not a git repo: ${dir}`); process.exit(1); }
    if (status) { console.error("Working tree has uncommitted changes. Commit or stash them first; fix creates a new branch from HEAD."); process.exit(1); }
    const input = await localAgentInput(dir);
    const findings = agentLint(input);
    const fixes = applyFixes(input, findings);
    if (!Object.keys(fixes).length) { console.log("Nothing to fix automatically."); return; }
    const original = git(dir, ["rev-parse", "--abbrev-ref", "HEAD"]);
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z").replace("T", "-").slice(0, 15);
    const branch = `plumbline/fix-agent-files-${stamp}`;
    git(dir, ["switch", "-c", branch]);
    for (const [p, text] of Object.entries(fixes)) {
      const f = path.join(dir, p);
      await fs.mkdir(path.dirname(f), { recursive: true });
      await fs.writeFile(f, text);
    }
    git(dir, ["add", "--", ...Object.keys(fixes)]);
    git(dir, ["commit", "-m", "Fix agent files (plumbline-mcp fix)"]);
    console.log(`Committed fixes on ${branch}: ${Object.keys(fixes).join(", ")}`);
    console.log(`git push -u origin ${branch}`);
    console.log(`git switch ${original}`);
    return;
  }

  if (cmd === "race") {
    const flag = (name: string) => {
      const i = args.indexOf(name);
      return i >= 0 ? args[i + 1] : undefined;
    };
    const stepRaw = flag("--step");
    if (!stepRaw) { console.error('Usage: plumbline-mcp race --step N [--agents claude,codex] [--timeout 30] [--check "CMD"] [--upload]'); process.exit(1); }
    const stepVal: number | string = /^\d+$/.test(stepRaw) ? Number(stepRaw) : stepRaw;
    const agents = (flag("--agents") ?? "claude,codex").split(",").map((x) => x.trim()).filter(Boolean);
    const timeoutMinutes = Number(flag("--timeout") ?? 30) || 30;
    try {
      const results = await runRace({ step: stepVal, agents, timeoutMinutes, check: flag("--check"), upload: args.includes("--upload"), repoDir: process.cwd() });
      if (args.includes("--upload")) {
        const base = process.env.PLUMBLINE_URL?.replace(/\/$/, "");
        const token = process.env.PLUMBLINE_TOKEN;
        if (!base || !token) console.error("Set PLUMBLINE_URL and PLUMBLINE_TOKEN to upload race results.");
        else {
          const r = await fetch(`${base}/api/races`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ results }) });
          if (!r.ok) console.error(`Race upload failed (${r.status})`);
        }
      }
      process.exit(results.every((r) => r.passed) ? 0 : 1);
    } catch (e: any) {
      console.error(e?.message ?? String(e));
      process.exit(1);
    }
  }

  if (cmd === "generate") {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) {
      console.error("Set ANTHROPIC_API_KEY to let AI draft the plan, or write BUILD.md yourself (`plumbline-mcp init`).");
      process.exit(1);
    }
    const target = path.join(process.cwd(), "BUILD.md");
    if (!args.includes("--force") && (await fs.access(target).then(() => true, () => false))) {
      console.error("BUILD.md already exists. Use --force to replace it (your current file is kept as BUILD.md.bak).");
      process.exit(1);
    }
    const di = args.indexOf("--describe");
    const snap = await snapshotDir(process.cwd());
    const { formatSnapshot } = await import("@plumbline/core");
    console.log(`Reading ${snap.tree.length} files and ${snap.commits.length} commits, asking the model...`);
    const llm = anthropicLlm({ apiKey: key, model: process.env.PLUMBLINE_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL });
    const { md, attempts } = await generatePlan(llm, { description: di >= 0 ? args[di + 1] : undefined, snapshot: formatSnapshot(snap), today: new Date().toISOString().slice(0, 10) });
    if (await fs.access(target).then(() => true, () => false)) await fs.copyFile(target, target + ".bak");
    await fs.writeFile(target, md);
    const gaps = lintPlan(parsePlan(md)).filter((f) => f.level === "warn");
    console.log(`Wrote BUILD.md (${attempts} attempt${attempts === 1 ? "" : "s"}). Review it before you rely on it.${gaps.length ? `\n${healthText(lintPlan(parsePlan(md)))}` : ""}`);
    for (const n of await syncAgents(process.cwd())) console.log(n);
    return;
  }

  const file = await resolveFile(args);
  if (!file) {
    console.error("No BUILD.md found here or in a parent folder. Run `plumbline-mcp init` first, or pass --file.");
    process.exit(1);
  }

  if (cmd === "push" || cmd === "pull") {
    const base = process.env.PLUMBLINE_URL?.replace(/\/$/, "");
    const token = process.env.PLUMBLINE_TOKEN;
    if (!base || !token) {
      console.error("Set PLUMBLINE_URL and PLUMBLINE_TOKEN first (the team page shows both).");
      process.exit(1);
    }
    const headers = { authorization: `Bearer ${token}` };
    if (cmd === "push") {
      const res = await fetch(`${base}/api/plan`, { method: "PUT", headers, body: await fs.readFile(file, "utf8") });
      const body: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error(`Push failed (${res.status}): ${body.error ?? "unknown error"}`);
        process.exit(1);
      }
      console.log(`Pushed ${file}. Imported ${body.imported.log} log entries and ${body.imported.questions} questions.`);
    } else {
      const res = await fetch(`${base}/api/plan`, { headers });
      if (!res.ok) {
        console.error(`Pull failed (${res.status}): ${((await res.json().catch(() => ({}))) as any).error ?? "unknown error"}`);
        process.exit(1);
      }
      await fs.writeFile(file, await res.text());
      console.log(`Wrote merged plan to ${file}`);
    }
    return;
  }

  if (cmd === "health") {
    const findings = lintPlan(parsePlan(await fs.readFile(file, "utf8")));
    console.log(healthText(findings));
    process.exit(findings.some((f) => f.level === "warn") ? 1 : 0);
  }

  if (cmd === "status") {
    const plan = parsePlan(await fs.readFile(file, "utf8"));
    const p = progress(plan);
    console.log(`${plan.title}: ${p.done}/${p.total} milestones (${p.percent}%)`);
    for (const m of plan.milestones) console.log(`  [${m.done ? "x" : " "}] ${m.id} ${m.title}${m.owner ? ` — ${m.owner}` : ""}`);
    const open = plan.questions.filter((q) => q.status === "open");
    if (open.length) console.log(`\nOpen questions:\n${open.map((q) => `  ${q.id} ${q.text}`).join("\n")}`);
    return;
  }

  // serve: stdout is the protocol channel, so log to stderr only
  const server = createServer(new PlanStore(file), { defaultAuthor: author(), agentFiles: await localAgentFindings(process.cwd()) });
  await server.connect(new StdioServerTransport());
  console.error(`plumbline-mcp serving ${file}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
