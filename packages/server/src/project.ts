import type { Hub, Team } from "./hub.js";
import { repoDefaultBranch, type GithubApi } from "./github.js";

/**
 * Opt-in write-back: open a PR that puts the hosted plan into the repo's BUILD.md.
 * Never pushes to the default branch; a human merges the PR. Needs contents: write.
 */
/** Save the dashboard plan editor: in repo mode send a PR when possible, else save the hosted copy (DEC-40). */
export async function savePlan(hub: Hub, team: Team, md: string, github: GithubApi, baseBranch?: string): Promise<{ prUrl?: string; message: string }> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (fresh.sourceOfTruth === "repo" && fresh.repo && fresh.installationId && github.proposeFilesPr) {
    const base = baseBranch ?? (await repoDefaultBranch(github, fresh.repo));
    const url = await github.proposeFilesPr(fresh.repo, base, { "BUILD.md": md }, "Update BUILD.md from onplan", "onplan proposes this update to the shared plan. Review it like any other change; nothing is applied until you merge.");
    await hub.event(fresh.id, "plan_pr", { url });
    return { prUrl: url, message: `Opened a pull request: ${url}` };
  }
  const r = await hub.pushPlan(fresh, md);
  if (fresh.sourceOfTruth === "repo") return { message: "Saved here only: link a repo and give the App Contents: write to send this as a pull request" };
  return { message: `Plan saved (${r.imported.log} log entries and ${r.imported.questions} questions imported from it).` };
}

export async function writebackPlan(hub: Hub, team: Team, github: GithubApi, baseBranch?: string): Promise<string> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (!fresh.writeback) throw new Error("Write-back is off for this project");
  if (!fresh.repo) throw new Error("No GitHub repo linked");
  if (!fresh.planMd.trim()) throw new Error("This project has no plan yet. Write or generate one first.");
  const { md } = await hub.merged(fresh);
  const base = baseBranch ?? (await repoDefaultBranch(github, fresh.repo));
  const url = await github.proposePlanPr(fresh.repo, base, md, "Update BUILD.md from onplan", "onplan proposes this update to the shared plan after recent merges. Review it like any other change; nothing is applied until you merge.");
  await hub.event(fresh.id, "writeback_pr", { url });
  return url;
}
