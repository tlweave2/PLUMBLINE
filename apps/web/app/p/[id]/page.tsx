import { notFound, redirect } from "next/navigation";
import { activeJob, activeRunView, isMember, loadPlanSession } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { currentUser } from "../../../lib/auth";
import { StepBar, stepFor } from "../../../components/stepbar";
import { Plan } from "./plan";

export const dynamic = "force-dynamic";

/** One page per project: it shows the step the project is on. */
export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/p/${id}`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const phase = (await activeRunView(hub, id))?.state.phase;
  const starting = phase === undefined && !!(await activeJob(hub, id));
  const locked = (await loadPlanSession(hub, id))?.state === "locked";
  return (
    <>
      <StepBar current={stepFor(starting ? "intent" : phase, locked && (phase === undefined || phase === "done" || phase === "stopped"))} />
      <Plan id={id} user={user} q={await searchParams} />
    </>
  );
}
