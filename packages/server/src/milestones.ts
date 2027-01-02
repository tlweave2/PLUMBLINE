import { parsePlan, setMilestoneCheck, setMilestoneDone, milestoneMissing, notBuiltYet, type Plan, isRunnableCheck, checkCommand } from "@onplan/core";
import type { Hub, Team } from "./hub.js";
import type { GithubApi } from "./github.js";
import { repoDefaultBranch } from "./github.js";

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

function agentToken(req: Request): string {
  const auth = req.headers.get("authorization") ?? "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

/** GET /api/milestones: open milestones with their id, title and check command. */
export async function handleMilestones(hub: Hub, req: Request): Promise<Response> {
  const token = agentToken(req);
  const team = token ? await hub.teamByToken(token) : undefined;
  if (!team) return Response.json({ error: "unauthorized" }, { status: 401 });
  const plan = parsePlan(team.planMd);
  const milestones = plan.milestones
    .filter((m) => !m.done)
    .map((m) => ({ id: m.id, title: m.title, check: isRunnableCheck(m.check) ? checkCommand(m.check) : "" }));
  return Response.json({ milestones });
}

export async function onDefaultBranch(github: GithubApi, repo: string, commit: string): Promise<boolean> {
  const branch = await repoDefaultBranch(github, repo);
  const head = github.getBranchHead ? await github.getBranchHead(repo, branch) : undefined;
  if (!head?.sha) return true; // cannot verify without the branch head
  if (commit === head.sha) return true;
  if (github.compareStatus) {
    const st = await github.compareStatus(repo, commit, head.sha);
    return st === "ahead" || st === "identical";
  }
  if (github.compareAhead) return (await github.compareAhead(repo, commit, head.sha)) > 0;
  return false;
}

export interface MilestoneResult {
  milestone: string;
  passed: boolean;
  outputTail?: string;
  at?: string;
}

/** Only the results of milestones that PROGRESS.md in the repo shows as built. */
export async function builtOnly(github: GithubApi, repo: string, ref: string, plan: Plan, results: MilestoneResult[]): Promise<MilestoneResult[]> {
  if (!results.length) return results;
  const waiting = notBuiltYet(await github.getFile(repo, "PROGRESS.md", ref), plan.milestones);
  return results.filter((r) => !waiting.has(r.milestone));
}

/** Record check results on the hosted plan: a pass ticks a milestone only when its Design items exist. */
export async function applyMilestoneResults(hub: Hub, team: Team, commit: string, results: MilestoneResult[], date: string, source: "commit" | "url" = "commit"): Promise<void> {
  let md = (await hub.teamById(team.id))?.planMd ?? team.planMd;
  const now = iso(hub.now());
  for (const r of results) {
    const plan = parsePlan(md);
    if (!plan.milestones.some((m) => m.id === r.milestone)) continue;
    md = setMilestoneCheck(md, r.milestone, r.passed, date, r.passed ? undefined : (r.outputTail ?? "").slice(-2000));
    const after = parsePlan(md);
    const m = after.milestones.find((x) => x.id === r.milestone)!;
    if (r.passed && milestoneMissing(after, m).length === 0) {
      if (!m.done) md = setMilestoneDone(md, r.milestone, true);
      const at = source === "url" ? (r.at ?? "url check") : commit.slice(0, 7);
      await hub.insertLog(team.id, { time: now, author: "onplan", milestone: r.milestone, summary: `Check passed for ${r.milestone} at ${at}`, files: [] });
      await hub.event(team.id, "milestone_check", { milestone: r.milestone, passed: true, source });
    } else {
      await hub.event(team.id, "milestone_check", { milestone: r.milestone, passed: r.passed, source });
    }
  }
  await hub.db.query(`update teams set plan_md = $2, plan_updated_at = $3 where id = $1`, [team.id, md, now]);
}

/** POST /api/milestone-check: the user's CI reports command check results. */
export async function handleMilestoneCheck(hub: Hub, req: Request, deps: { github?: GithubApi } = {}): Promise<Response> {
  const token = agentToken(req);
  const team = token ? await hub.teamByToken(token) : undefined;
  if (!team) return Response.json({ error: "unauthorized" }, { status: 401 });
  let body: any;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  if (!body || typeof body.repo !== "string" || typeof body.commit !== "string" || !Array.isArray(body.results)) {
    return Response.json({ error: "body must be { repo, commit, results }" }, { status: 400 });
  }
  for (const r of body.results) {
    if (!r || typeof r.milestone !== "string" || typeof r.passed !== "boolean") {
      return Response.json({ error: "each result needs milestone and passed" }, { status: 400 });
    }
  }
  if (!team.repo || body.repo.toLowerCase() !== team.repo.toLowerCase()) {
    return Response.json({ error: "repo does not match the project's linked repo" }, { status: 400 });
  }
  if (deps.github && team.installationId) {
    try {
      if (!(await onDefaultBranch(deps.github, team.repo, body.commit))) {
        return Response.json({ error: "commit is not on the default branch" }, { status: 400 });
      }
    } catch (e: any) {
      return Response.json({ error: `could not check the default branch: ${String(e?.message ?? e).slice(0, 120)}` }, { status: 400 });
    }
  }
  const plan = parsePlan(team.planMd);
  for (const r of body.results) {
    if (!plan.milestones.some((m) => m.id === r.milestone)) return Response.json({ error: `unknown milestone ${r.milestone}` }, { status: 400 });
  }
  const results: MilestoneResult[] = body.results.map((r: any) => ({ milestone: r.milestone, passed: r.passed, outputTail: typeof r.outputTail === "string" ? r.outputTail : "" }));
  let built = results;
  if (deps.github && team.installationId) {
    try {
      built = await builtOnly(deps.github, team.repo, body.commit, plan, results);
    } catch (e: any) {
      return Response.json({ error: `could not read PROGRESS.md: ${String(e?.message ?? e).slice(0, 120)}` }, { status: 400 });
    }
  }
  await applyMilestoneResults(hub, team, body.commit, built, hub.today(), "commit");
  return Response.json({ stored: built.length });
}

/** A public http(s) URL that is safe to GET: never localhost, a private address or an internal host. */
export function validateCheckUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(String(raw).trim());
  } catch {
    throw new Error("URL check must be a valid http or https URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("URL check must use http or https");
  if (u.username || u.password) throw new Error("URL check must not include a username or password");
  if (isPrivateHost(u.hostname)) throw new Error("URL check must be a public host, not localhost, a private address or an internal host");
  return u.toString();
}

/** GET each URL check with a 20 second timeout; 2xx passes. */
export async function runUrlChecks(hub: Hub, teamId: string, deps: { fetchImpl?: typeof fetch; timeoutMs?: number; github?: GithubApi } = {}): Promise<MilestoneResult[]> {
  const team = await hub.teamById(teamId);
  if (!team) throw new Error("Project not found");
  const plan = parsePlan(team.planMd);
  const f = deps.fetchImpl ?? fetch;
  const timeout = deps.timeoutMs ?? 20_000;
  const results: MilestoneResult[] = [];
  for (const m of plan.milestones) {
    if (m.done) continue;
    if (!m.check || !/^https?:\/\//i.test(m.check.trim())) continue;
    let url: string;
    try {
      url = validateCheckUrl(m.check);
    } catch (e: any) {
      results.push({ milestone: m.id, passed: false, outputTail: String(e?.message ?? e).slice(-2000), at: m.check });
      continue;
    }
    try {
      const res = await f(url, { method: "GET", signal: AbortSignal.timeout(timeout), redirect: "follow" });
      results.push({ milestone: m.id, passed: res.status >= 200 && res.status < 300, outputTail: res.status >= 200 && res.status < 300 ? "" : `HTTP ${res.status}`, at: url });
    } catch (e: any) {
      results.push({ milestone: m.id, passed: false, outputTail: String(e?.message ?? e).slice(-2000), at: url });
    }
  }
  const built = deps.github && team.repo ? await builtOnly(deps.github, team.repo, await repoDefaultBranch(deps.github, team.repo), plan, results) : results;
  if (built.length) await applyMilestoneResults(hub, team, "", built, hub.today(), "url");
  return built;
}

/** Record an agent-reported (or hook-reported) check result. It never ticks a milestone. */
export async function recordAgentCheckReport(hub: Hub, teamId: string, report: { milestone: string; command: string; passed: boolean; outputTail?: string }, source = "agent"): Promise<void> {
  await hub.db.query(
    `insert into milestone_reports (team_id, created_at, milestone, command, passed, output_tail, source) values ($1,$2,$3,$4,$5,$6,$7)`,
    [teamId, iso(hub.now()), report.milestone, report.command.slice(0, 500), report.passed ? 1 : 0, (report.outputTail ?? "").slice(-2000), source],
  );
  await hub.event(teamId, "milestone_report", { milestone: report.milestone, passed: report.passed, source });
}

/** Latest agent-reported result per milestone. */
export async function latestAgentReports(hub: Hub, teamId: string): Promise<Record<string, { passed: boolean; command: string; outputTail: string; at: string; source: string }>> {
  const rows = await hub.db.query(`select * from milestone_reports where team_id = $1 order by id desc`, [teamId]);
  const out: Record<string, { passed: boolean; command: string; outputTail: string; at: string; source: string }> = {};
  for (const r of rows) {
    if (out[r.milestone]) continue;
    out[r.milestone] = { passed: Number(r.passed) === 1, command: r.command, outputTail: r.output_tail ?? "", at: r.created_at, source: r.source };
  }
  return out;
}

/** What onplan has seen of the building so far, from the agent itself or from its pull requests on GitHub. */
export async function buildStarted(hub: Hub, teamId: string): Promise<{ connected: boolean; merged: boolean; reported: boolean }> {
  const rows = await hub.db.query(`select distinct type from events where team_id = $1 and type in ('get_plan','log_change','milestone_check')`, [teamId]);
  const seen = new Set(rows.map((r: any) => r.type));
  const reported = seen.has("milestone_check") || (await hub.db.query(`select 1 from milestone_reports where team_id = $1 limit 1`, [teamId])).length > 0;
  const merged = (await hub.db.query(`select 1 from log_entries where team_id = $1 and summary like 'Merged PR #%' limit 1`, [teamId])).length > 0;
  return { connected: seen.size > 0 || reported, merged, reported };
}

/** POST /api/check-report: the stop hook reports a check result exactly like report_check (never ticks). */
export async function handleCheckReport(hub: Hub, req: Request): Promise<Response> {
  const token = agentToken(req);
  const team = token ? await hub.teamByToken(token) : undefined;
  if (!team) return Response.json({ error: "unauthorized" }, { status: 401 });
  let body: any;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  if (!body || typeof body.milestone !== "string" || !/^M\d+$/.test(body.milestone) || typeof body.command !== "string" || typeof body.passed !== "boolean") {
    return Response.json({ error: "body must be { milestone, command, passed, outputTail? }" }, { status: 400 });
  }
  await recordAgentCheckReport(hub, team.id, { milestone: body.milestone, command: body.command, passed: body.passed, outputTail: typeof body.outputTail === "string" ? body.outputTail : "" }, "hook");
  return Response.json({ stored: true });
}

/** True for local or private hosts, which a URL check never opens. */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".home.arpa")) return true;
  if (h === "::" || h === "::1" || /^f[cd][0-9a-f]{0,2}:/i.test(h) || /^fe[89ab][0-9a-f]?:/i.test(h) || /^::ffff:/i.test(h)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return false;
}
