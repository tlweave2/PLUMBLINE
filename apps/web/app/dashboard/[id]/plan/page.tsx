import { notFound, redirect } from "next/navigation";
import { isMember, loadPlanSession, intakeForTeam } from "@plumbline/server";
import { getHub } from "../../../../lib/hub";
import { currentUser } from "../../../../lib/auth";
import { getLlm, githubFor } from "../../../../lib/services";

export const dynamic = "force-dynamic";

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const q = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/dashboard/${id}/plan`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const team = (await hub.teamById(id))!;
  const session = await loadPlanSession(hub, id);
  const questions = await intakeForTeam(hub, team, team.name, githubFor(team));
  const ai = !!getLlm();
  const state = session?.state ?? "intake";
  const saved = session?.answers ?? {};
  const groups = [...new Set(questions.map((x) => x.group))];

  return (
    <>
      <p className="mute"><a href={`/dashboard/${id}`}>← {team.name}</a></p>
      <h1>Plan with onplan</h1>
      {q.msg && <p className="done">{q.msg}</p>}
      {q.err && <p style={{ color: "var(--warn)" }}>{q.err}</p>}
      <p className="mute">State: {state}</p>

      <h2>Intake</h2>
      <form method="post" action={`/api/projects/${id}/plan-step`} className="card">
        <input type="hidden" name="step" value="intake" />
        <p><label>Description of the project<br /><textarea name="description" rows={3} defaultValue={team.name} style={{ width: "100%" }} /></label></p>
        {groups.map((g) => (
          <div key={g}>
            <h3>{g}</h3>
            {questions.filter((x) => x.group === g).map((x) => (
              <p key={x.id}>
                <label htmlFor={`q_${x.id}`}>{x.question} {x.default !== undefined && <span className="tag">default</span>}</label><br />
                <input id={`q_${x.id}`} name={`q_${x.id}`} defaultValue={saved[x.id]?.value ?? x.default ?? ""} style={{ width: "100%" }} />
              </p>
            ))}
          </div>
        ))}
        <button>Save intake</button>
      </form>

      <h2>Draft</h2>
      <div className="card">
        <p className="mute">The AI drafts SPEC.md, BUILD_STEPS.md and AGENTS.md from the intake answers.{ai ? "" : " Needs ANTHROPIC_API_KEY on this server."}</p>
        <form method="post" action={`/api/projects/${id}/plan-step`}>
          <input type="hidden" name="step" value="draft" />
          <button disabled={!ai}>Draft with AI</button>
        </form>
        {team.repo && (
          <form method="post" action={`/api/projects/${id}/plan-step`} style={{ marginTop: 8 }}>
            <input type="hidden" name="step" value="import" />
            <button className="ghost" disabled={!ai}>Import the existing plan from {team.repo}</button> <span className="mute">or keep using the intake above to start fresh.</span>
          </form>
        )}
        {Object.keys(session?.docs ?? {}).length > 0 && <p className="done">Draft documents ready: {Object.keys(session!.docs).join(", ")}</p>}
      </div>

      <h2>Choices</h2>
      <div className="card"><p className="mute">Open choices and the Decide screen appear here after the draft.</p></div>

      <h2>Check</h2>
      <div className="card"><p className="mute">The lint check and stranger read appear here after the choices are settled.</p></div>

      <h2>Lock</h2>
      <div className="card"><p className="mute">Locking sends the plan files to the repo as one pull request.</p></div>
    </>
  );
}
