import { notFound, redirect } from "next/navigation";
import { isMember, planLockState, planNow } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { currentUser } from "../../../lib/auth";
import { StepBar, stepFor } from "../../../components/stepbar";
import { Plan } from "./plan";
import { Build } from "./build";

export const dynamic = "force-dynamic";

/** One page per project: it shows the step the project is on. */
export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string; name?: string; plan?: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/p/${id}`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const now = await planNow(hub, id);
  const phase = now.view?.state.phase;
  const starting = phase === undefined && ["queued", "running"].includes(now.job?.status ?? "");
  const q = await searchParams;
  const team = (await hub.teamById(id))!;
  const working = ["queued", "running"].includes(now.job?.status ?? "") && now.job!.kind.startsWith("plan-");
  // A locked plan is being built. So is one made before there was a planner: it has a plan and no run.
  const planning = phase !== undefined && phase !== "done" && phase !== "stopped";
  const locked = !working && !planning && (now.view ? (await planLockState(hub, id, now.view.row)).state === "locked" : !!team.planMd.trim());
  const replan = q.plan === "new" && !working && !planning;
  return (
    <>
      <StepBar current={replan ? "Idea" : stepFor(starting ? "intent" : phase, locked)} />
      {locked && !replan ? <Build team={team} q={q} /> : <Plan id={id} user={user} now={now} q={q} replan={replan} />}
    </>
  );
}
