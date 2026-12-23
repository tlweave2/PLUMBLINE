import { isMember, type Hub } from "@onplan/server";
import { withError } from "./form";

/** A repo belongs to one project. If it already has one, where to send the person and what to tell them. */
export async function repoTaken(hub: Hub, userId: string, repo: string): Promise<string | undefined> {
  const team = await hub.teamByRepo(repo);
  if (!team) return undefined;
  if (await isMember(hub, userId, team.id)) return withError(`/dashboard/${team.id}`, `You already have a project for ${repo}. This is it, so no new one was made.`);
  return withError("/dashboard", `${repo} is already linked to another project on this server. Ask its owner for an invite, or create the project without a repo.`);
}
