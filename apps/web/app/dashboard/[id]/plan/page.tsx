import { notFound, redirect } from "next/navigation";
import { isMember, loadPlanSession, intakeForTeam, latestJob, jobLabel, spentThisMonth, budgetUsd } from "@onplan/server";
import { readEnv } from "@onplan/core";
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
  const secondModel = !!(readEnv("SECOND_BASE_URL") && readEnv("SECOND_API_KEY") && readEnv("SECOND_MODEL"));
  const state = session?.state ?? "intake";
  const job = await latestJob(hub, id);
  const active = job && (job.status === "queued" || job.status === "running") ? job : undefined;
  const busy = !!active;
  const spent = await spentThisMonth(hub, id);
  const budget = budgetUsd();
  const saved = session?.answers ?? {};
  const choices = (session?.choices ?? []) as any[];
  const gaps = (session?.gaps ?? []) as any[];
  const groups = [...new Set(questions.map((x) => x.group))];

  return (
    <>
      <p className="mute"><a href={`/dashboard/${id}`}>← {team.name}</a></p>
      <h1>Plan with onplan</h1>
      {active && <meta httpEquiv="refresh" content="5" />}
      {q.msg && <p className="done">{q.msg}</p>}
      {q.err && <p style={{ color: "var(--warn)" }}>{q.err}</p>}
      {active && <p className="card"><b>Working: {jobLabel(active)}. This page refreshes by itself.</b></p>}
      {job && !active && job.message && <p className={job.status === "failed" ? "card flag" : "done"}>{job.status === "failed" ? `Error: ${job.message}` : job.message}</p>}
      <p className="mute">State: {state} · AI spend this month: {"$" + spent.toFixed(2)} of {"$" + budget.toFixed(2)}</p>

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
        <button disabled={busy}>Save intake</button>
      </form>

      <h2>Draft</h2>
      <div className="card">
        <p className="mute">The AI drafts SPEC.md, BUILD_STEPS.md and AGENTS.md from the intake answers.{ai ? "" : " Needs ANTHROPIC_API_KEY on this server."}</p>
        <form method="post" action={`/api/projects/${id}/plan-step`}>
          <input type="hidden" name="step" value="draft" />
          <button disabled={busy || !ai}>Draft with AI</button>
        </form>
        {team.repo && (
          <form method="post" action={`/api/projects/${id}/plan-step`} style={{ marginTop: 8 }}>
            <input type="hidden" name="step" value="import" />
            <button className="ghost" disabled={busy || !ai}>Import the existing plan from {team.repo}</button> <span className="mute">or keep using the intake above to start fresh.</span>
          </form>
        )}
        {Object.keys(session?.docs ?? {}).length > 0 && <p className="done">Draft documents ready: {Object.keys(session!.docs).join(", ")}</p>}
      </div>

      <h2>Choices</h2>
      <div className="card">
        <form method="post" action={`/api/projects/${id}/plan-step`}>
          <input type="hidden" name="step" value="choices" />
          <button disabled={busy || !ai || !session?.docs["SPEC.md"]}>Find open choices</button> {!ai && <span className="mute">Needs ANTHROPIC_API_KEY</span>}
        </form>
        <form method="post" action={`/api/projects/${id}/plan-step`} style={{ marginTop: 8 }}>
          <input type="hidden" name="step" value="outline" />
          <button className="ghost" disabled={busy || !ai || !secondModel || !session?.docs["SPEC.md"]}>Outline with two models</button> {!secondModel && <span className="mute">Needs ONPLAN_SECOND_MODEL</span>}
        </form>
        {choices.length > 0 && (
          <form method="post" action={`/api/projects/${id}/plan-step`} style={{ marginTop: 12 }}>
            <input type="hidden" name="step" value="decide" />
            {choices.filter((c: any) => c.kind === "person").map((c: any) => (
              <div key={c.id} className="card">
                <p><b>{c.question}</b> <span className="tag">person</span></p>
                {(c.options ?? []).map((o: string, i: number) => (
                  <p key={i}><label><input type="radio" name={`answer_${c.id}`} value={String(i + 1)} /> {o}{c.recommended === i && <> <span className="tag">Recommended</span></>}</label></p>
                ))}
                <p><label>Or write your own answer<br /><input name={`answer_text_${c.id}`} style={{ width: "100%" }} /></label></p>
              </div>
            ))}
            {choices.filter((c: any) => c.kind !== "person").map((c: any) => (
              <div key={c.id} className="card">
                <p><b>{c.question}</b> <span className="tag">{c.kind}</span></p>
                {c.proposedDecision && <p className="mute">{c.proposedDecision}</p>}
                {c.kind === "not_a_choice" ? (
                  <p><label><input type="radio" name={`accept_${c.id}`} value="dismiss" /> Dismiss</label></p>
                ) : (
                  <p><label><input type="radio" name={`accept_${c.id}`} value="accept" /> Accept</label></p>
                )}
              </div>
            ))}
            <p><label><input type="checkbox" name="accept_all" value="1" /> Accept all of these (non-person choices)</label></p>
            <button disabled={busy}>Save decisions</button>
          </form>
        )}
      </div>

      <h2>Check</h2>
      <div className="card">
        <form method="post" action={`/api/projects/${id}/plan-step`}>
          <input type="hidden" name="step" value="check" />
          <button disabled={busy || !ai || !session?.docs["SPEC.md"]}>Check the plan</button> {!ai && <span className="mute">Needs ANTHROPIC_API_KEY</span>}
        </form>
        {gaps.length > 0 && (
          <div className="card flag">
            <b>Gaps to settle ({gaps.length})</b>
            <ul>{gaps.map((g: any, i: number) => <li key={i}><b>{g.where}</b>: {g.question}</li>)}</ul>
          </div>
        )}
        {state === "checked" && <p className="done">Check passed: no blocking findings and the plan can be built.</p>}
        <form method="post" action={`/api/projects/${id}/plan-step`} style={{ marginTop: 8 }}>
          <input type="hidden" name="step" value="acceptance" />
          <button className="ghost" disabled={busy || !ai || !session?.docs["BUILD_STEPS.md"]}>Write acceptance criteria and test stubs</button> {!ai && <span className="mute">Needs ANTHROPIC_API_KEY</span>}
        </form>
      </div>

      <h2>Lock</h2>
      <div className="card">
        <p className="mute">Locking sends the plan files to the repo as one pull request.</p>
        <form method="post" action={`/api/projects/${id}/plan-step`}>
          <input type="hidden" name="step" value="lock" />
          <button disabled={busy || state !== "checked"}>Lock the plan</button> {state !== "checked" && <span className="mute">Run the check first.</span>}
        </form>
        {Object.keys(session?.docs ?? {}).length > 0 && (
          <details style={{ marginTop: 10 }}>
            <summary>Plan files (downloadable text)</summary>
            {Object.entries(session!.docs).map(([name, text]) => (
              <div key={name}><p className="mute">{name}</p><pre>{text}</pre></div>
            ))}
          </details>
        )}
      </div>
    </>
  );
}
