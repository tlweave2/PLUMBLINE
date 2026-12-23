import { notFound, redirect } from "next/navigation";
import { isMember, planLockState, planNow } from "@onplan/server";
import { getHub } from "../../../lib/hub";
import { currentUser } from "../../../lib/auth";
import { StepBar, stepFor } from "../../../components/stepbar";
import { Plan } from "./plan";

export const dynamic = "force-dynamic";

/** One page per project: it shows the step the project is on. */
export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string; name?: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/p/${id}`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const now = await planNow(hub, id);
  const phase = now.view?.state.phase;
  const starting = phase === undefined && ["queued", "running"].includes(now.job?.status ?? "");
  const locked = (await planLockState(hub, id, now.view?.row.createdAt)).state === "locked";
  return (
    <>
      <StepBar current={stepFor(starting ? "intent" : phase, locked && (phase === undefined || phase === "done" || phase === "stopped"))} />
      <Plan id={id} user={user} now={now} q={await searchParams} />
    </>
  );
}
