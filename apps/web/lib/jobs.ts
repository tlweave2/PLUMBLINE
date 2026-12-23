import {
  registerJobHandler,
  runPlanStartJob,
  runPlanApplyJob,
  type Job,
  type Hub,
} from "@onplan/server";
import { githubFor } from "./services";

/** Register every background job kind the website enqueues. */
export function registerDefaultJobHandlers(hub: Hub): void {
  registerJobHandler("plan-run", async (job) => {
    const team = await hub.teamById(job.teamId);
    if (!team) throw new Error("Project not found");
    const r = await runPlanStartJob(hub, team.id, job.payload, { github: githubFor(team) });
    return r.message;
  });

  registerJobHandler("plan-apply", async (job) => {
    const team = await hub.teamById(job.teamId);
    if (!team) throw new Error("Project not found");
    const r = await runPlanApplyJob(hub, team.id, job.payload, { github: githubFor(team) });
    return r.message;
  });
}

export type { Job };
