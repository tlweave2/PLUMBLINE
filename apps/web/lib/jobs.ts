import {
  registerJobHandler,
  runPlanStartJob,
  runPlanApplyJob,
  generateProjectPlan,
  startDesignDraft,
  answerDesignQuestions,
  approveDesign,
  firstReport,
  githubToken,
  githubWithToken,
  type Job,
  type Hub,
} from "@onplan/server";
import { getLlm, getPlanLlm, getSecondLlm, githubFor } from "./services";
import { sessionSecret } from "./auth";

const aiMissing = "AI plan generation needs ANTHROPIC_API_KEY on the server.";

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

  registerJobHandler("design-draft", async (job) => {
    const team = await hub.teamById(job.teamId);
    if (!team) throw new Error("Project not found");
    const llm = getLlm();
    if (!llm) throw new Error(aiMissing);
    const r = await startDesignDraft(hub, team, llm, {
      description: String(job.payload.description ?? ""),
      fromRepo: job.payload.fromRepo === true,
      github: githubFor(team),
      overwrite: job.payload.overwrite === true,
    });
    return r.questions.length
      ? `Design drafted (${r.design.length} item${r.design.length === 1 ? "" : "s"}). Answer ${r.questions.length} question${r.questions.length === 1 ? "" : "s"} before milestones are made.`
      : `Design drafted (${r.design.length} item${r.design.length === 1 ? "" : "s"}). Review it, then approve the Design to write milestones.`;
  });

  registerJobHandler("design-answer", async (job) => {
    const team = await hub.teamById(job.teamId);
    if (!team) throw new Error("Project not found");
    const llm = getLlm();
    if (!llm) throw new Error(aiMissing);
    const r = await answerDesignQuestions(hub, team, llm, String(job.payload.answers ?? ""));
    return r.questions.length
      ? `Design updated. ${r.questions.length} question${r.questions.length === 1 ? "" : "s"} still need an answer before milestones are made.`
      : "Design updated. Review it, then approve the Design to write milestones.";
  });

  registerJobHandler("design-approve", async (job) => {
    const team = await hub.teamById(job.teamId);
    if (!team) throw new Error("Project not found");
    const llm = getLlm();
    if (!llm) throw new Error(aiMissing);
    const r = await approveDesign(hub, team, llm);
    return `Design approved and plan written by AI${r.gaps.length ? ` (${r.gaps.length} gap${r.gaps.length === 1 ? "" : "s"} to fill in)` : ""}. Review it before you rely on it.`;
  });

  registerJobHandler("generate-plan", async (job) => {
    const team = await hub.teamById(job.teamId);
    if (!team) throw new Error("Project not found");
    const llm = getLlm();
    if (!llm) throw new Error(aiMissing);
    if (job.payload.quickstart === true) {
      const ut = typeof job.payload.userId === "string" ? await githubToken(hub, job.payload.userId, sessionSecret()) : undefined;
      const github = ut ? githubWithToken({ token: ut, apiUrl: process.env.GITHUB_API_URL }) : githubFor(team);
      await generateProjectPlan(hub, team, llm, { fromRepo: true, github });
      const r = await firstReport(hub, team, llm, github, 3);
      const report = r.checked ? `First drift report: ${r.checked} recent pull request${r.checked === 1 ? "" : "s"} checked, ${r.flagged} possible drift.` : `First drift report: ${r.note ?? "nothing to check yet"}.`;
      return `Plan written by AI from ${team.repo}. Review it before you rely on it. ${report}`;
    }
    const r = await generateProjectPlan(hub, team, llm, {
      description: String(job.payload.description ?? ""),
      fromRepo: job.payload.fromRepo === true,
      github: githubFor(team),
    });
    return `Plan written by AI${r.gaps.length ? ` (${r.gaps.length} gap${r.gaps.length === 1 ? "" : "s"} to fill in)` : ""}. Review it before you rely on it.`;
  });
}

export type { Job };
