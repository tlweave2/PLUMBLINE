import type { Hub } from "./hub.js";
import type { GithubApi } from "./github.js";

export interface RepoRef {
  owner: string;
  repo: string;
  installationId?: number;
}
export interface RepoState {
  defaultBranch: string;
  headSha: string;
  openPrs: number;
  stale: number;
  unmergeable: number;
  failingCi: number;
  drift: number;
  fetchedAt: string;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");
const STALE_MS = 7 * 86_400_000;
const CACHE_MS = 5 * 60_000;

function combineCi(runs: { status: string; conclusion: string | null }[]): "failing" | "pending" | "passing" | "none" {
  if (!runs.length) return "none";
  if (runs.some((r) => ["failure", "timed_out", "cancelled"].includes(String(r.conclusion ?? "")))) return "failing";
  if (runs.some((r) => String(r.status) !== "completed")) return "pending";
  return "passing";
}

/** Repo state from GitHub with a 5-minute cache; on errors the cached data is returned (DEC-41). */
export async function getRepoState(
  teamId: string,
  repo: RepoRef,
  deps: { hub: Hub; github: GithubApi; now?: Date; force?: boolean },
): Promise<RepoState> {
  const now = deps.now ?? deps.hub.now();
  const cachedRow = (await deps.hub.db.query(`select data, fetched_at from repo_state where team_id = $1`, [teamId]))[0];
  let cached: RepoState | undefined;
  if (cachedRow) {
    try { cached = JSON.parse(cachedRow.data); } catch {}
    if (cached && !deps.force && now.getTime() - Date.parse(cached.fetchedAt) < CACHE_MS) return cached;
  }
  const full = `${repo.owner}/${repo.repo}`;
  const gh = deps.github;
  try {
    if (!gh.getRepo || !gh.getBranchHead || !gh.listOpenPulls || !gh.getCheckRuns) throw new Error("GitHub client is missing repo reads");
    const meta = await gh.getRepo(full);
    const head = await gh.getBranchHead(full, meta.defaultBranch);
    const pulls = await gh.listOpenPulls(full);
    const recent = pulls.slice(0, 20);
    let stale = 0, unmergeable = 0, failingCi = 0, drift = 0;
    for (const pr of pulls) if (now.getTime() - Date.parse(pr.updatedAt) > STALE_MS) stale++;
    for (const pr of recent) {
      if (gh.getPullMeta) {
        const pm = await gh.getPullMeta(full, pr.number);
        if (pm.mergeableState === "dirty" || pm.mergeableState === "blocked") unmergeable++;
      }
      if (pr.headSha) {
        const ci = combineCi(await gh.getCheckRuns(full, pr.headSha));
        if (ci === "failing") failingCi++;
      }
      const d = (await deps.hub.db.query(`select verdict from drift_checks where team_id = $1 and pr_number = $2 order by id desc limit 1`, [teamId, pr.number]))[0];
      if (d && d.verdict !== "ok") drift++;
    }
    const state: RepoState = { defaultBranch: meta.defaultBranch, headSha: head.sha, openPrs: pulls.length, stale, unmergeable, failingCi, drift, fetchedAt: iso(now) };
    await deps.hub.db.query(
      `insert into repo_state (team_id, data, fetched_at) values ($1,$2,$3) on conflict (team_id) do update set data = $2, fetched_at = $3`,
      [teamId, JSON.stringify(state), state.fetchedAt],
    );
    return state;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

export async function readCachedRepoState(hub: Hub, teamId: string): Promise<RepoState | undefined> {
  const r = (await hub.db.query(`select data from repo_state where team_id = $1`, [teamId]))[0];
  if (!r) return undefined;
  try { return JSON.parse(r.data); } catch { return undefined; }
}
