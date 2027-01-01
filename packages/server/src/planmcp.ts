import type { PlanningBackend, PlanningReply } from "@onplan/mcp";
import type { Hub, Team } from "./hub.js";
import type { GithubApi } from "./github.js";
import type { Connection } from "./oauth.js";
import { moveConnection } from "./oauth.js";
import { createProject, nameFromIdea, parseRepoInput } from "./accounts.js";
import { activeRun } from "./runstore.js";
import { planStep, runPlanStartJob, submitTask, type PlanRunJobDeps, type PlanStep } from "./planrun.js";
import { TASK_TITLE, taskImages } from "./ownai.js";

/** The name a project has until it has an idea. */
export const NEW_PROJECT = "New project";
const MAX_PROJECTS_PER_HOUR = 20;
const WAIT_MS = 20_000;

/** The person's part of the plan, by planner phase. */
const PERSON: Record<string, { step: string; what: string }> = {
  intent_answer: { step: "Check", what: "read back what they're building and confirm the examples" },
  answer: { step: "Choices", what: "confirm or change the picked answers" },
  preview_answer: { step: "Look", what: "look at the example output and layouts" },
};

export interface PlanningOptions {
  baseUrl: string;
  /** How to read the project's repo, if it has one. */
  github?: (team: Team) => GithubApi;
  deps?: PlanRunJobDeps;
  waitMs?: number;
  /** Give the project the GitHub App's access to a repo the person can push to, as the Repo step does. */
  linkRepo?: (userId: string, teamId: string, repo: string) => Promise<void>;
}

const say = (text: string, structured: Record<string, unknown>, isError = false): PlanningReply => ({ text, structured, isError });

/** start_plan, next_task and submit_result for one signed-in connection. onplan makes no AI call for any of them. */
export function planningFor(hub: Hub, conn: Connection, opts: PlanningOptions): PlanningBackend {
  let team = conn.team;
  const page = () => `${opts.baseUrl}/p/${team.id}`;
  const deps = (): PlanRunJobDeps => ({ ...(opts.github ? { github: opts.github(team) } : {}), ...opts.deps });

  /** The step now. The person's answers are put in the plan by a short job, so wait for it a little. */
  const now = async (): Promise<PlanStep> => {
    const end = Date.now() + (opts.waitMs ?? WAIT_MS);
    for (;;) {
      const s = await planStep(hub, team.id, deps());
      if (s.state !== "working" || Date.now() > end) return s;
      await new Promise((r) => setTimeout(r, 400));
    }
  };

  const describe = (s: PlanStep): PlanningReply => {
    if (s.state === "task") return say(`Next: ${TASK_TITLE[s.task!.step] ?? s.task!.step}. Call next_task for the instructions.`, { state: "task", task_id: s.task!.id, step: s.task!.step });
    if (s.state === "person") {
      const p = PERSON[s.phase!];
      return say(`It's the person's turn, not yours. Ask them to open ${page()} and do the ${p.step} step: ${p.what}. Don't answer for them. When they say it's done, call next_task.`, { state: "person", step: p.step, url: page() });
    }
    if (s.state === "ready") return say(`The plan is finished. Ask the person to open ${page()} and pick where the code lives (the Repo step). There is nothing left for you to write.`, { state: "ready", step: "Repo", url: page() });
    if (s.state === "none") return say("This project has no plan yet. Call start_plan with the person's idea.", { state: "none" }, true);
    if (s.state === "stopped") return say(`This plan was started with onplan's own AI and stopped partway. The person can press Try again at ${page()}.`, { state: "stopped", url: page() }, true);
    return say("onplan is still putting the last answers in the plan. Call next_task again in a few seconds.", { state: "working" });
  };

  /** Link the repo the way the Repo step does, and check onplan can read it. Says why and links nothing when it can't. */
  const useRepo = async (repo: string): Promise<PlanningReply | undefined> => {
    const before = { repo: team.repo, installationId: team.installationId, secretSetAt: team.secretSetAt };
    if (!before.repo || before.repo.toLowerCase() !== repo.toLowerCase()) {
      try {
        await hub.setRepo(team.id, repo);
      } catch (e) {
        return say(`${e instanceof Error ? e.message : String(e)}. Nothing was started.`, { state: "refused", reason: "repo_taken" }, true);
      }
    }
    await opts.linkRepo?.(conn.userId, team.id, repo).catch(() => undefined);
    team = (await hub.teamById(team.id))!;
    try {
      const gh = opts.github?.(team);
      if (!gh) throw new Error("GitHub is not configured on this onplan server");
      if (gh.getRepo) await gh.getRepo(repo);
      else await gh.getRepoSnapshot(repo);
      return undefined;
    } catch (e) {
      // Put the project back as it was, so a repo onplan can't read is never left linked.
      await hub.db.query(`update teams set repo = $2, installation_id = $3, secret_set_at = $4 where id = $1`, [team.id, before.repo ?? null, before.installationId ?? null, before.secretSetAt ?? null]);
      team = (await hub.teamById(team.id))!;
      const why = e instanceof Error ? e.message : String(e);
      return say(
        `onplan can't read ${repo} (${why.slice(0, 160)}). Check the name, and that the person can push to it. For a private repo they give onplan's GitHub App access to it on the Repo step at ${page()}, then you call start_plan again. Nothing was started.`,
        { state: "refused", reason: "no_access", url: page() },
        true,
      );
    }
  };

  return {
    async start(idea, newProject, repoInput) {
      let repo: string | undefined;
      if (repoInput !== undefined) {
        repo = parseRepoInput(repoInput);
        if (!repo) return say(`"${repoInput.slice(0, 100)}" isn't a GitHub repo. Pass it as owner/name, for example octo/app, or as its github.com link. Nothing was started.`, { state: "refused", reason: "bad_repo" }, true);
      } else if (!idea.trim()) {
        return say("Pass the person's idea in their own words, or a repo to plan changes to. Nothing was started.", { state: "refused", reason: "no_idea" }, true);
      }
      if (await activeRun(hub.db, team.id) || team.planMd.trim()) {
        if (!newProject) return say(`"${team.name}" already has a plan: ${page()}. To go on with it, call next_task. If the person wants to plan something new, ask them, then call start_plan again with new_project set to true. That makes a new project, and this connection then works on that one.`, { state: "has_plan", url: page() }, true);
        const recent = await hub.db.query(`select count(*)::int n from teams t join memberships m on m.team_id = t.id where m.user_id = $1 and m.role = 'owner' and t.created_at > $2`, [conn.userId, new Date(hub.now().getTime() - 3_600_000).toISOString()]);
        if (Number(recent[0]?.n ?? 0) >= MAX_PROJECTS_PER_HOUR) return say("Too many projects created in the last hour. Try later.", { state: "refused" }, true);
        const made = await createProject(hub, conn.userId, (repo ? repo.split("/")[1] : nameFromIdea(idea)) || NEW_PROJECT);
        await moveConnection(hub, conn, made.team.id);
        team = made.team;
      } else if (repo && team.repo && team.repo.toLowerCase() !== repo.toLowerCase()) {
        return say(`"${team.name}" already uses ${team.repo}. To plan ${repo}, call start_plan again with new_project set to true. Nothing was started.`, { state: "refused", reason: "other_repo", url: page() }, true);
      } else if (team.name === NEW_PROJECT && (repo || nameFromIdea(idea))) {
        // A repo plan is named after its repo; the idea box only says what changes next.
        await hub.rename(team.id, repo ? repo.split("/")[1] : nameFromIdea(idea));
        team = (await hub.teamById(team.id))!;
      }
      if (repo) {
        const refused = await useRepo(repo);
        if (refused) return refused;
      }
      await runPlanStartJob(hub, team.id, { start: true, idea, ...(repo ? { useRepo: true } : {}) }, { ...deps(), own: true });
      const next = describe(await now());
      return say(`Started the plan for "${team.name}": ${page()}\n${next.text}`, { ...next.structured, project: team.name, url: page() });
    },
    async next() {
      const s = await now();
      if (s.state !== "task") return describe(s);
      const t = s.task!;
      const images = await taskImages(hub, team.id, t);
      return {
        text: `Task ${t.id}: ${TASK_TITLE[t.step] ?? t.step}\n\nDo what the instructions below ask, then call submit_result with task_id "${t.id}" and your whole answer as result. onplan checks it and says what to fix if something is missing.\n\n---\n\n${t.prompt}`,
        structured: { state: "task", task_id: t.id, step: t.step, slots: t.slots, problems: t.errors, url: page() },
        images,
      };
    },
    async submit(taskId, result) {
      const r = await submitTask(hub, team.id, taskId, result, deps());
      if (!r.accepted) return say(`Not accepted; the plan hasn't moved. Fix ${r.errors.length === 1 ? "this" : "these"} and call submit_result again with the whole corrected answer:\n${r.errors.map((e) => `- ${e}`).join("\n")}`, { accepted: false, task_id: taskId, problems: r.errors }, true);
      const next = describe(await now());
      return say(`Accepted. ${next.text}`, { accepted: true, ...next.structured });
    },
  };
}
