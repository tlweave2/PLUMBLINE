import { formatSnapshot, generatePlan, generatedGaps, type Finding, type Llm } from "@plumbline/core";
import type { Hub, Team } from "./hub.js";
import { repoDefaultBranch, type GithubApi } from "./github.js";

export interface GenerateOptions {
  description?: string;
  /** Read the project's linked repo to ground the plan. */
  fromRepo?: boolean;
  github?: GithubApi;
  /** Replace an existing plan. Off by default so nobody loses edits. */
  overwrite?: boolean;
}

/** AI drafts BUILD.md for a project (from a description and/or its repo) and stores it. */
export async function generateProjectPlan(hub: Hub, team: Team, llm: Llm, o: GenerateOptions): Promise<{ attempts: number; gaps: Finding[] }> {
  const fresh = (await hub.teamById(team.id)) ?? team;
  if (fresh.planMd.trim() && !o.overwrite) throw new Error("This project already has a plan. Edit it, or choose to replace it.");
  let snapshot: string | undefined;
  if (o.fromRepo) {
    if (!fresh.repo) throw new Error("Link a GitHub repo (owner/name) to this project first");
    if (!o.github) throw new Error("GitHub access is not configured on this server");
    try {
      snapshot = formatSnapshot(await o.github.getRepoSnapshot(fresh.repo));
    } catch (e: any) {
      throw new Error(`Could not read ${fresh.repo}: ${e.message}. Is it public, or is the GitHub App installed on it?`);
    }
  }
  const { md, attempts } = await generatePlan(llm, { description: o.description, snapshot, today: hub.today() });
  await hub.pushPlan(fresh, md);
  await hub.event(fresh.id, "plan_generated", { fromRepo: !!o.fromRepo, attempts });
  return { attempts, gaps: generatedGaps(md) };
}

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
  const { md } = await hub.merged(fresh);
  const base = baseBranch ?? (await repoDefaultBranch(github, fresh.repo));
  const url = await github.proposePlanPr(fresh.repo, base, md, "Update BUILD.md from Plumbline", "Plumbline proposes this update to the shared plan after recent merges. Review it like any other change; nothing is applied until you merge.");
  await hub.event(fresh.id, "writeback_pr", { url });
  return url;
}
