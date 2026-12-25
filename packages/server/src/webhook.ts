import { randomBytes } from "node:crypto";
import { parsePlan } from "@onplan/core";
import type { Hub } from "./hub.js";
import { checkDrift, renderComment, shouldComment, MARKER, LEGACY_MARKER, type Llm } from "./drift.js";
import { verifySignature, type GithubApi } from "./github.js";
import { handleMerged } from "./merge.js";
import { changedAgentFiles, runAgentCheck, newBlockFindings, renderAgentSection } from "./agentcheck.js";
import { recordLesson, markPlanLockMerged } from "./plansession.js";
import { adoptReplanRun } from "./planrun.js";
import { enqueueJob } from "./jobs.js";
import { handleCheckRun } from "./checkruns.js";
import { runUrlChecks } from "./milestones.js";
import { meteredLlm, overBudget } from "./usage.js";

export interface WebhookDeps {
  secret: string;
  baseUrl: string;
  /** Only when the operator runs a model. Without one, onplan checks what code can tell. */
  llm?: Llm;
  /** Build a GitHub client for an installation id. */
  github: (installationId: number) => GithubApi;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const iso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

const PR_ACTIONS = new Set(["opened", "synchronize", "reopened", "ready_for_review"]);

export async function handleGithubWebhook(hub: Hub, req: Request, deps: WebhookDeps): Promise<Response> {
  const raw = await req.text();
  if (!verifySignature(deps.secret, raw, req.headers.get("x-hub-signature-256"))) return json(401, { error: "bad signature" });
  const event = req.headers.get("x-github-event");
  let p: any;
  try {
    p = JSON.parse(raw);
  } catch {
    return json(400, { error: "bad json" });
  }

  if (event === "installation" || event === "installation_repositories") {
    const id = p.installation?.id;
    // link projects whose repo was just granted to the App
    for (const r of [...(p.repositories ?? []), ...(p.repositories_added ?? [])]) {
      const t = r?.full_name ? await hub.teamByRepo(r.full_name) : undefined;
      if (t && id) await hub.setInstallation(t.id, id);
    }
    if (event === "installation_repositories") return json(200, { ok: true });
    if (p.action === "created" && id) {
      await hub.db.query(
        `insert into installs (installation_id, account, created_at) values ($1,$2,$3) on conflict (installation_id) do nothing`,
        [id, p.installation?.account?.login ?? null, iso()],
      );
      await hub.event(null, "app_installed", { account: p.installation?.account?.login ?? null });
    }
    if (p.action === "deleted" && id) {
      await hub.db.query(`delete from installs where installation_id = $1`, [id]);
      await hub.event(null, "app_uninstalled");
    }
    return json(200, { ok: true });
  }

  if (event === "push") {
    const repo: string | undefined = p.repository?.full_name;
    const installationId: number | undefined = p.installation?.id;
    const defaultBranch: string | undefined = p.repository?.default_branch;
    if (!repo || !installationId || !defaultBranch || p.ref !== `refs/heads/${defaultBranch}`) return json(200, { ignored: "push" });
    const changed = (p.commits ?? []).flatMap((c: any) => [...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])]);
    if (!changedAgentFiles(changed).length) return json(200, { ignored: "no agent files" });
    const team = await hub.teamByRepo(repo);
    if (!team) return json(200, { ignored: "no team linked to this repo" });
    if (team.installationId !== installationId) await hub.setInstallation(team.id, installationId);
    try {
      const result = await runAgentCheck(deps.github(installationId), repo, p.ref, p.after);
      await hub.storeAgentCheck(team.id, result);
      return json(200, { agentCheck: true, findings: result.findings.length });
    } catch (e: any) {
      await hub.event(team.id, "agent_check_error", { message: String(e?.message ?? e).slice(0, 200) });
      return json(200, { error: "agent check unavailable; kept last result" });
    }
  }

  if (event === "check_run") return handleCheckRun(hub, p, deps);

  if (event !== "pull_request") return json(200, { ignored: event });
  const merged = p.action === "closed" && p.pull_request?.merged === true;
  // onplan's own plan pull requests come from the App, which GitHub calls a bot: record the merge before bots are ignored.
  if (merged && p.pull_request?.user?.type === "Bot") {
    const planTeam = p.repository?.full_name ? await hub.teamByRepo(p.repository.full_name) : undefined;
    if (planTeam && (await markPlanLockMerged(hub, planTeam.id, String(p.pull_request?.html_url ?? "")))) return json(200, { planLocked: true });
  }
  if ((!merged && !PR_ACTIONS.has(p.action)) || p.pull_request?.draft || p.pull_request?.user?.type === "Bot") return json(200, { ignored: p.action });

  const repo: string | undefined = p.repository?.full_name;
  const number: number | undefined = p.pull_request?.number;
  const installationId: number | undefined = p.installation?.id;
  if (!repo || !number || !installationId) return json(400, { error: "missing fields" });

  const team = await hub.teamByRepo(repo);
  if (!team) return json(200, { ignored: "no team linked to this repo" });

  if (team.installationId !== installationId) await hub.setInstallation(team.id, installationId);

  const gh = deps.github(installationId);
  // The hosted plan is the source of truth for a project. Only if none exists yet do we read BUILD.md
  // from the base branch (never the PR's own copy, so a PR cannot quietly rewrite the plan to pass).
  const baseRef: string = p.pull_request?.base?.ref ?? "main";
  const needRepoMd = team.sourceOfTruth === "repo" || !team.planMd.trim();
  const repoMd = needRepoMd ? await gh.getFile(repo, "BUILD.md", baseRef) : undefined;
  const md = team.sourceOfTruth === "repo" ? (repoMd ?? team.planMd) : team.planMd.trim() ? team.planMd : (repoMd ?? "");
  if (!md.trim()) return json(200, { ignored: "no BUILD.md" });
  const plan = parsePlan(md);

  const pr = await gh.getPull(repo, number);
  let newBlocks: import("@onplan/core").AgentFinding[] = [];
  const changed = pr.files.map((f) => f.filename);
  if (!merged && changedAgentFiles(changed).length && gh.getTree) {
    const baseSha: string | undefined = p.pull_request?.base?.sha;
    const headSha: string | undefined = p.pull_request?.head?.sha;
    if (headSha) {
      try {
        const base = baseSha ? await runAgentCheck(gh, repo, baseRef, baseSha) : { repo, ref: baseRef, commitSha: "", findings: [] };
        const head = await runAgentCheck(gh, repo, p.pull_request?.head?.ref ?? "", headSha);
        await hub.storeAgentCheck(team.id, head);
        newBlocks = newBlockFindings(base.findings, head.findings);
      } catch (e: any) {
        await hub.event(team.id, "agent_check_error", { message: String(e?.message ?? e).slice(0, 200) });
      }
    }
  }
  if (merged) {
    if (p.pull_request?.user?.type === "Bot") return json(200, { ignored: "bot merge" });
    const locked = await markPlanLockMerged(hub, team.id, String(p.pull_request?.html_url ?? ""));
    const r = await handleMerged(hub, team, plan, pr, number, deps.llm);
    let urlChecks: Awaited<ReturnType<typeof runUrlChecks>> = [];
    try {
      urlChecks = await runUrlChecks(hub, team.id, { github: gh });
    } catch (e: any) {
      await hub.event(team.id, "url_check_error", { message: String(e?.message ?? e).slice(0, 200) });
    }
    return json(200, { merged: true, ...(locked ? { planLocked: true } : {}), ...r, ...(urlChecks.length ? { urlChecks: urlChecks.length } : {}) });
  }
  if (deps.llm && (await overBudget(hub, team.id))) {
    await hub.event(team.id, "drift_budget_skipped");
    return json(200, { skipped: "budget" });
  }
  let result;
  try {
    result = await checkDrift(deps.llm && meteredLlm(hub, team.id, "drift", deps.llm), plan, pr);
  } catch (e: any) {
    await hub.event(team.id, "drift_error", { message: String(e?.message ?? e).slice(0, 200) });
    return json(200, { error: "model unavailable; no check run" }); // advisory: fail open, never retry-storm GitHub
  }

  const ratingToken = randomBytes(12).toString("base64url");
  await hub.db.query(
    `insert into drift_checks (team_id, repo, pr_number, head_sha, title, verdict, decision, confidence, reason, rating_token, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [team.id, repo, number, p.pull_request?.head?.sha ?? null, pr.title.slice(0, 200), result.verdict, result.decision, result.confidence, result.reason, ratingToken, iso()],
  );
  await hub.event(team.id, "drift_check", { verdict: result.verdict });
  if (result.decision) {
    const s = (await hub.db.query(`select state, choices, build_types from plan_sessions where team_id = $1`, [team.id]))[0];
    if (s) {
      try {
        const { runId } = await adoptReplanRun(hub, team, [{ source: "lint", models: [], text: `PR #${number} may contradict ${result.decision}: ${result.reason}` }], { github: gh });
        await enqueueJob(hub, team.id, "plan-run", { adopted: true }).catch(() => {});
        await hub.event(team.id, "plan_new_choice", { drift: number, decision: result.decision, runId });
      } catch (e: any) {
        await hub.event(team.id, "plan_new_choice_error", { drift: number, message: String(e?.message ?? e).slice(0, 200) });
      }
      let types: string[] = [];
      try { types = JSON.parse(s.build_types ?? "[]"); } catch {}
      await recordLesson(hub, team.id, `PR #${number}: ${result.reason}`, result.decision, types);
    }
  }

  let commented = false;
  if (shouldComment(result) || newBlocks.length) {
    const driftBody = shouldComment(result)
      ? renderComment(result, plan, {
          up: `${deps.baseUrl}/api/feedback?t=${ratingToken}&r=up`,
          down: `${deps.baseUrl}/api/feedback?t=${ratingToken}&r=down`,
        })
      : "";
    const agentBody = newBlocks.length ? renderAgentSection(newBlocks) : "";
    const body = [driftBody, agentBody].filter(Boolean).join("\n\n");
    const id = await gh.upsertComment(repo, number, body, [MARKER, LEGACY_MARKER]);
    await hub.db.query(`update drift_checks set comment_id = $2 where rating_token = $1`, [ratingToken, id]);
    commented = true;
  }
  return json(200, { verdict: result.verdict, decision: result.decision, commented });
}

/** Thumbs up/down on a drift comment. The unguessable token is the credential. */
export async function rateDrift(hub: Hub, token: string, r: string): Promise<boolean> {
  const rating = r === "up" ? 1 : r === "down" ? -1 : 0;
  if (!rating || !token) return false;
  const rows = await hub.db.query(`update drift_checks set rating = $2 where rating_token = $1 returning id, team_id`, [token, rating]);
  if (!rows.length) return false;
  await hub.event(rows[0].team_id, "drift_rated", { rating });
  return true;
}
