import { randomBytes } from "node:crypto";
import { parsePlan } from "@onplan/core";
import type { Hub } from "./hub.js";
import { checkDrift, renderComment, shouldComment, MARKER, LEGACY_MARKER } from "./drift.js";
import { verifySignature, type GithubApi } from "./github.js";
import { handleMerged } from "./merge.js";
import { markPlanLockMerged } from "./plansession.js";
import { handleCheckRun } from "./checkruns.js";
import { runUrlChecks } from "./milestones.js";

export interface WebhookDeps {
  secret: string;
  baseUrl: string;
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
  if (merged) {
    if (p.pull_request?.user?.type === "Bot") return json(200, { ignored: "bot merge" });
    const locked = await markPlanLockMerged(hub, team.id, String(p.pull_request?.html_url ?? ""));
    const r = await handleMerged(hub, team, plan, pr, number);
    let urlChecks: Awaited<ReturnType<typeof runUrlChecks>> = [];
    try {
      urlChecks = await runUrlChecks(hub, team.id, { github: gh });
    } catch (e: any) {
      await hub.event(team.id, "url_check_error", { message: String(e?.message ?? e).slice(0, 200) });
    }
    return json(200, { merged: true, ...(locked ? { planLocked: true } : {}), ...r, ...(urlChecks.length ? { urlChecks: urlChecks.length } : {}) });
  }
  const result = checkDrift(plan, pr);
  await hub.db.query(
    `insert into drift_checks (team_id, repo, pr_number, head_sha, title, verdict, decision, confidence, reason, rating_token, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [team.id, repo, number, p.pull_request?.head?.sha ?? null, pr.title.slice(0, 200), result.verdict, null, "high", result.reason, randomBytes(12).toString("base64url"), iso()],
  );
  await hub.event(team.id, "drift_check", { verdict: result.verdict });
  let commented = false;
  if (shouldComment(result)) {
    await gh.upsertComment(repo, number, renderComment(result), [MARKER, LEGACY_MARKER]);
    commented = true;
  }
  return json(200, { verdict: result.verdict, commented });
}
