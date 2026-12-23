import { notFound, redirect } from "next/navigation";
import { isMember, loadPlanSession, latestJob, jobLabel, spentThisMonth, budgetUsd, activeRunView, getRunFile, listRunPaths, planModelInfo, isOldWorkflowSession } from "@onplan/server";
import { getHub } from "../../../../lib/hub";
import { currentUser } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

const ACTION = (id: string) => `/api/projects/${id}/plan-step`;

function Summary({ state, spend, budget }: { state: any; spend: number; budget: number }) {
  const info = planModelInfo();
  const rounds = (state.rounds ?? []).map((r: any) => `round ${r.round}: ${r.items} item${r.items === 1 ? "" : "s"}`).join(", ") || "none yet";
  return (
    <div className="card">
      <p><b>{`Round ${state.round}`}</b> · {`Items per round: ${rounds}`}</p>
      <p className="mute">{`Spend on this run: $${spend.toFixed(2)} of $${budget.toFixed(2)} · Models: drafter ${info.planModel}, outliner ${info.outlineModel}${info.secondModel ? `, second ${info.secondModel}` : ""}`}</p>
      {info.note && <p className="mute">{info.note}</p>}
    </div>
  );
}

function NewChoices({ items }: { items: any[] }) {
  const prs = [...new Set(items.map((i) => /PR #(\d+)/.exec(i.text ?? "")?.[1]).filter(Boolean))];
  if (!prs.length) return null;
  return (
    <div className="card flag">
      {prs.map((n) => (
        <div key={n}>
          <b>New choices from PR #{n}</b>
          <ul>{items.filter((i) => (i.text ?? "").includes(`PR #${n}`)).map((i, idx) => <li key={idx}>{i.text}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const q = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/dashboard/${id}/plan`);
  const hub = await getHub();
  if (!(await isMember(hub, user.id, id))) notFound();
  const team = (await hub.teamById(id))!;
  const view = await activeRunView(hub, id);
  const session = await loadPlanSession(hub, id);
  const job = await latestJob(hub, id);
  const active = job && (job.status === "queued" || job.status === "running") ? job : undefined;
  const busy = !!active;
  const spent = await spentThisMonth(hub, id);
  const monthly = budgetUsd();
  const info = planModelInfo();
  const ai = !!process.env.ANTHROPIC_API_KEY;
  const startForm = (
    <>
      <h2>Start a plan</h2>
      <form method="post" action={ACTION(id)} className="card">
        <input type="hidden" name="step" value="start" />
        <p>
          <label htmlFor="idea">Describe the idea<br />
            <textarea id="idea" name="idea" rows={5} style={{ width: "100%" }} placeholder="A command-line tool that counts words in a file." />
          </label>
        </p>
        {team.repo && (
          <p><label><input type="checkbox" name="use_repo" value="1" /> Use the linked repo {team.repo}</label></p>
        )}
        <button disabled={busy || !ai}>Start the plan</button>
        {!ai && <span className="mute"> Needs ANTHROPIC_API_KEY on this server.</span>}
      </form>
    </>
  );

  const header = (
    <>
      <p className="mute"><a href={`/dashboard/${id}`}>← {team.name}</a></p>
      <h1>Plan with onplan</h1>
      {active && <meta httpEquiv="refresh" content="5" />}
      {q.msg && <p className="done">{q.msg}</p>}
      {q.err && <p className="card flag" style={{ color: "var(--warn)" }}>{q.err}</p>}
      {active && <p className="card"><b>Working: {jobLabel(active)}. This page refreshes by itself.</b></p>}
      {job && !active && job.message && <p className={job.status === "failed" ? "card flag" : "done"}>{job.status === "failed" ? `Error: ${job.message}` : job.message}</p>}
      <p className="mute mute">AI spend this month: ${spent.toFixed(2)} of ${monthly.toFixed(2)}</p>
    </>
  );

  if (!view) {
    const oldDocs = session ? Object.entries(session.docs ?? {}) : [];
    return (
      <>
        {header}
        {isOldWorkflowSession(false, session ?? undefined) && session && (
          <>
            <p className="card flag">This plan used the old workflow. Start a new run.</p>
            {oldDocs.length > 0 && (
              <details className="card">
                <summary>Old plan files (readable)</summary>
                {oldDocs.map(([name, text]) => (
                  <div key={name}><p className="mute">{name}</p><pre>{text}</pre></div>
                ))}
              </details>
            )}
          </>
        )}
        {startForm}
      </>
    );
  }

  const state = view.state;
  const phase: string = state.phase;
  const roundDir = `rounds/${String(state.round).padStart(2, "0")}`;
  const itemsRaw = await getRunFile(hub, id, "rounds/00/items.json");
  let round0Items: any[] = [];
  try { round0Items = itemsRaw ? JSON.parse(itemsRaw) : []; } catch {}
  const newChoices = <NewChoices items={round0Items} />;
  const summary = <Summary state={state} spend={view.row.spentUsd} budget={info.budgetUsd} />;

  if (phase === "intent_answer") {
    const draftRaw = await getRunFile(hub, id, "intent/intent-draft.json");
    const draft = draftRaw ? JSON.parse(draftRaw) : undefined;
    if (!draft) return <>{header}{summary}<p className="card flag">No intent draft found in this run.</p></>;
    const p = draft.playback;
    return (
      <>
        {header}
        {summary}
        {newChoices}
        <h2>Is this what you're building?</h2>
        <form method="post" action={ACTION(id)}>
          <input type="hidden" name="step" value="intent-answer" />
          <div className="card">
            <h3>P1 Here's what you're building</h3>
            <p><b>For:</b> {p.for_whom}</p>
            <p><b>Problem it solves:</b> {p.problem}</p>
            <p><b>Main flows:</b></p>
            <ol>{p.flows.map((f: string, i: number) => <li key={i}>{f}</li>)}</ol>
            <p><b>Not building:</b></p>
            <ul>{(p.out_of_scope ?? []).map((o: string, i: number) => <li key={i}>{o}</li>)}</ul>
            <p><b>The 3 biggest assumptions:</b></p>
            <ol>{(p.assumptions ?? []).map((a: string, i: number) => <li key={i}>{a}</li>)}</ol>
            <label><input type="checkbox" name="intent_P1_ok" value="1" /> This is right</label>
            <p><label>Or write a correction<br /><textarea name="intent_P1_text" rows={2} style={{ width: "100%" }} /></label></p>
          </div>
          {draft.examples.map((e: any) => (
            <div key={e.id} className="card">
              <h3>{e.id} ({e.kind}) {e.flow}</h3>
              <p><b>Given:</b> {e.given}</p>
              <p><b>Then:</b> {e.then}</p>
              <label><input type="checkbox" name={`intent_${e.id}_ok`} value="1" /> This is right</label>
              <p><label>Or correct it (or write drop)<br /><textarea name={`intent_${e.id}_text`} rows={2} style={{ width: "100%" }} /></label></p>
            </div>
          ))}
          <button disabled={busy}>Send answers</button>
        </form>
      </>
    );
  }

  if (phase === "answer") {
    const choicesRaw = await getRunFile(hub, id, `${roundDir}/choices.json`);
    const itemsRoundRaw = await getRunFile(hub, id, `${roundDir}/items.json`);
    const choices: any[] = choicesRaw ? JSON.parse(choicesRaw) : [];
    const items: any[] = itemsRoundRaw ? JSON.parse(itemsRoundRaw) : [];
    const byId = new Map(items.map((i) => [i.id, i]));
    return (
      <>
        {header}
        {summary}
        {newChoices}
        <h2>{`Round ${state.round}: your choices`}</h2>
        {state.lastAnswers && <p className="card flag">This is the last round (maxRounds reached): after these answers, the plan is finished without another outline check.</p>}
        <form method="post" action={ACTION(id)}>
          <input type="hidden" name="step" value="answer" />
          {choices.map((c) => {
            const raised = (c.item_ids ?? []).map((iid: string) => byId.get(iid)).filter(Boolean);
            return (
              <div key={c.id} className="card">
                <p><b>{`${c.id} · ${c.question}`}</b> <span className="tag">{c.kind}</span></p>
                {raised.length > 0 && <p className="mute">Raised by: {raised.map((i: any) => i.text).join("; ")}</p>}
                {c.kind === "person" && (
                  <>
                    {(c.options ?? []).map((o: any, i: number) => (
                      <p key={i}><label><input type="radio" name={`answer_${c.id}`} value={String(i + 1)} /> {o.label}: {o.decision} <span className="mute">Changes: {o.changes}</span>{c.recommended === i && <> <span className="tag">Recommended</span></>}</label></p>
                    ))}
                    {typeof c.recommended === "number" && c.options?.[c.recommended] && <p className="mute">Recommended: {c.recommended + 1}. {c.reason}</p>}
                    <p><label>My own answer<br /><textarea name={`answer_${c.id}_text`} rows={2} style={{ width: "100%" }} /></label></p>
                  </>
                )}
                {c.kind === "default" && (
                  <>
                    <p>Proposed: {c.proposed_decision}</p>
                    {c.reason && <p className="mute">Why: {c.reason}</p>}
                    <p><label>Answer (accept, or write your own)<br /><input name={`answer_${c.id}`} defaultValue="accept" style={{ width: "100%" }} /></label></p>
                  </>
                )}
                {c.kind === "find_out" && (
                  <>
                    <p>To find out: {c.proposed_decision}{c.find_out_where ? ` Look in: ${c.find_out_where}` : ""}</p>
                    <p><label>What did you find out?<br /><input name={`answer_${c.id}`} placeholder="The fact" style={{ width: "100%" }} /></label></p>
                  </>
                )}
                {c.kind === "answered_by_plan" && (
                  <details>
                    <summary>Already answered by the plan</summary>
                    <p>{c.proposed_decision}</p>
                    <p className="mute">{c.reason}</p>
                    <p><label><input type="checkbox" name={`dismiss_${c.id}`} value="1" /> Dismiss (not a real choice)</label></p>
                  </details>
                )}
                {c.kind === "not_a_choice" && (
                  <details>
                    <summary>Not a choice: {c.reason}</summary>
                    <p><label><input type="checkbox" name={`dismiss_${c.id}`} value="1" defaultChecked /> Dismiss</label></p>
                  </details>
                )}
              </div>
            );
          })}
          <button disabled={busy}>Send answers</button>
        </form>
      </>
    );
  }

  if (phase === "preview_answer") {
    const pvRaw = await getRunFile(hub, id, "preview/preview.json");
    const pv = pvRaw ? JSON.parse(pvRaw) : { previews: [] };
    return (
      <>
        {header}
        {summary}
        {newChoices}
        <h2>Last look before the plan is done</h2>
        <p className="mute">Each block shows a confirmed example as the planned build will produce it. Write ok, or what's wrong.</p>
        <form method="post" action={ACTION(id)}>
          <input type="hidden" name="step" value="preview-answer" />
          {(pv.previews ?? []).map((pr: any) => (
            <div key={pr.example} className="card">
              <h3>{pr.example}</h3>
              <pre>{pr.output}</pre>
              <p><label>Ok, or what's wrong?<br /><input name={`preview_${pr.example}`} placeholder="ok, or what's wrong" style={{ width: "100%" }} /></label></p>
            </div>
          ))}
          <button disabled={busy}>Send answers</button>
        </form>
      </>
    );
  }

  if (phase === "done" || phase === "stopped") {
    const paths = await listRunPaths(hub, id, "final/");
    const finalFiles: Record<string, string> = {};
    for (const p of paths) {
      if (p === "final/LEFTOVERS.md") continue;
      finalFiles[p.replace(/^final\//, "")] = (await getRunFile(hub, id, p)) ?? "";
    }
    const leftovers = await getRunFile(hub, id, "final/LEFTOVERS.md");
    return (
      <>
        {header}
        {summary}
        {newChoices}
        <h2>{phase === "done" ? "The outlines agree" : "Stopped at the round limit"}</h2>
        <p className="card">{state.exit?.reason ?? "The run finished."}</p>
        {leftovers && (
          <div className="card">
            <h3>Left for you</h3>
            <pre>{leftovers}</pre>
          </div>
        )}
        <div className="card">
          <h3>Final files</h3>
          {Object.entries(finalFiles).map(([name, text]) => (
            <details key={name}>
              <summary>{name}</summary>
              <pre>{text}</pre>
            </details>
          ))}
        </div>
        <h2>Lock</h2>
        <div className="card">
          <p className="mute">Locking sends the final plan files to {team.repo ?? "the linked repo"} as one pull request. The plan stays unlocked until that pull request is merged.</p>
          <form method="post" action={ACTION(id)}>
            <input type="hidden" name="step" value="lock" />
            <button disabled={busy || !team.repo}>Lock the plan</button>
            {!team.repo && <span className="mute"> Link a GitHub repo first.</span>}
          </form>
          {session?.state === "locked" && <p className="done">The plan is locked.</p>}
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {summary}
      {newChoices}
      <p className="card">The run is at phase {phase}. <a href={`/dashboard/${id}/plan`}>Refresh</a></p>
    </>
  );
}
