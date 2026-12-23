import { notFound, redirect } from "next/navigation";
import { isMember, isOwner, loadPlanSession, latestJob, spentThisMonth, budgetUsd, activeRunView, getRunFile, listRunPaths, planModelInfo, isOldWorkflowSession, loadLockedDecisions, parseDecisions } from "@onplan/server";
import { SENSITIVE_TOPICS, renderLayoutHtml } from "@onplan/planner";
import { getHub } from "../../../../lib/hub";
import { currentUser } from "../../../../lib/auth";
import { JobStatus, Notice } from "../../../../components/notice";
import { githubFor } from "../../../../lib/services";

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
      <form method="post" action={ACTION(id)} encType="multipart/form-data" className="card">
        <input type="hidden" name="step" value="start" />
        <h3>Before the idea (all optional; write "you choose" where the decision is yours later)</h3>
        <fieldset>
          <legend>Users</legend>
          <p><label>Who they are<br /><input name="users_who" style={{ width: "100%" }} /></label></p>
          <p><label>How many<br /><input name="users_how_many" style={{ width: "100%" }} /></label></p>
          <p><label>How technical<br /><input name="users_technical" style={{ width: "100%" }} /></label></p>
        </fieldset>
        <p><label>Must have<br /><textarea name="must_have" rows={2} style={{ width: "100%" }} /></label></p>
        <p><label>Must not have<br /><textarea name="must_not_have" rows={2} style={{ width: "100%" }} /></label></p>
        <fieldset>
          <legend>Stack</legend>
          <p><label>Language<br /><input name="stack_language" placeholder="you choose" style={{ width: "100%" }} /></label></p>
          <p><label>Framework<br /><input name="stack_framework" placeholder="you choose" style={{ width: "100%" }} /></label></p>
          <p><label>Database<br /><input name="stack_database" placeholder="you choose" style={{ width: "100%" }} /></label></p>
        </fieldset>
        <p><label>Hosting (where it runs, or "you choose")<br /><input name="hosting" placeholder="you choose" style={{ width: "100%" }} /></label></p>
        <fieldset>
          <legend>Budget</legend>
          <p><label>Hosting per month<br /><input name="budget_hosting" style={{ width: "100%" }} /></label></p>
          <p><label>AI per month (when the idea uses AI)<br /><input name="budget_ai" style={{ width: "100%" }} /></label></p>
        </fieldset>
        <p><label>Look and feel: references as text ("like X")<br /><textarea name="look_references" rows={2} style={{ width: "100%" }} /></label></p>
        <p><label>Look and feel images (PNG, JPEG or WebP; up to 5, 2 MB each, 8 MB total)<br /><input type="file" name="images" accept="image/png,image/jpeg,image/webp" multiple /></label></p>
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
      <Notice msg={q.msg} err={q.err} />
      <JobStatus job={job} active={active} quiet={!!q.err || (!!q.msg && !q.msg.startsWith("Working:"))} />
      <p className="mute">AI spend this month: ${spent.toFixed(2)} of ${monthly.toFixed(2)}</p>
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
            const sensitive = SENSITIVE_TOPICS.includes(c.topic ?? "other");
            return (
              <div key={c.id} className="card">
                <p><b>{`${c.id} · ${c.question}`}</b> <span className="tag">{c.kind}</span>{c.topic && c.topic !== "other" && <> <span className="tag">{c.topic}</span></>}</p>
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
                    {sensitive ? (
                      <>
                        <p><label><input type="checkbox" name={`accept_${c.id}`} value="accept" /> Accept this default</label></p>
                        <p><label>Or write your own answer<br /><input name={`answer_${c.id}`} style={{ width: "100%" }} /></label></p>
                      </>
                    ) : (
                      <p><label>Answer (accept, or write your own)<br /><input name={`answer_${c.id}`} defaultValue="accept" style={{ width: "100%" }} /></label></p>
                    )}
                  </>
                )}
                {c.kind === "find_out" && (
                  <>
                    <p>To find out: {c.proposed_decision}{c.find_out_where ? ` Look in: ${c.find_out_where}` : ""}</p>
                    {sensitive && <p><label><input type="checkbox" name={`accept_${c.id}`} value="accept" /> Accept as an instruction to find out</label></p>}
                    <p><label>What did you find out?<br /><input name={`answer_${c.id}`} placeholder="The fact" defaultValue={sensitive ? undefined : "accept"} style={{ width: "100%" }} /></label></p>
                  </>
                )}
                {c.kind === "answered_by_plan" && (
                  <details open={sensitive}>
                    <summary>Already answered by the plan</summary>
                    <p>{c.proposed_decision}</p>
                    <p className="mute">{c.reason}</p>
                    {sensitive && <p><label><input type="checkbox" name={`accept_${c.id}`} value="accept" /> Keep the plan's answer</label></p>}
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
          <p><label><input type="checkbox" name="accept_all_other" value="1" /> Accept all other defaults (not the unticked stack, hosting, users, look or cost ones)</label></p>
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
          {(pv.screens ?? []).map((sc: any) => (
            <div key={sc.id} className="card">
              <h3>{`${sc.id} ${sc.name}`}</h3>
              <p className="mute">Rough layout, not the final style. Examples: {sc.examples?.join(", ")}</p>
              <div dangerouslySetInnerHTML={{ __html: renderLayoutHtml(sc.layout) }} />
              <p><label>Ok, or what's wrong?<br /><input name={`preview_${sc.id}`} placeholder="ok, or what's wrong" style={{ width: "100%" }} /></label></p>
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
    const owner = await isOwner(hub, user.id, id);
    let decisions: ReturnType<typeof parseDecisions> = [];
    try {
      const md = await loadLockedDecisions(hub, team, githubFor(team));
      if (md) decisions = parseDecisions(md);
    } catch {}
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
            <p><label><input type="checkbox" name="stop_hook" value="1" defaultChecked /> Block the agent from finishing while the check fails</label></p>
            <button disabled={busy || !team.repo}>Lock the plan</button>
            {!team.repo && <span className="mute"> Link a GitHub repo first, under GitHub on <a href={`/dashboard/${id}`}>the project page</a>.</span>}
          </form>
          {session?.state === "locked" && <p className="done">The plan is locked.</p>}
        </div>
        {decisions.length > 0 && (
          <>
            <h2>Decisions</h2>
            <div className="card">
              <p className="mute">Change a decision by starting a replan run; it opens a Plan: update PR and the plan stays as it is until that PR is merged.</p>
              {decisions.map((d) => (
                <details key={d.id}>
                  <summary><b>{d.id}</b> {d.text}</summary>
                  {owner ? (
                    <form method="post" action={ACTION(id)}>
                      <input type="hidden" name="step" value="change-decision" />
                      <input type="hidden" name="decision_id" value={d.id} />
                      <p><label>New decision<br /><textarea name="new_decision" rows={2} style={{ width: "100%" }} /></label></p>
                      <p><label>Reason<br /><input name="why" style={{ width: "100%" }} /></label></p>
                      <button disabled={busy}>Change this decision</button>
                    </form>
                  ) : (
                    <p className="mute">Only the project owner can change a decision.</p>
                  )}
                </details>
              ))}
            </div>
          </>
        )}
      </>
    );
  }

  return (
    <>
      {header}
      {summary}
      {newChoices}
      {!busy && (
        <div className="card">
          <p><b>This plan stopped partway.</b> <span className="mute">Your answers so far are kept. Try again picks up where it stopped.</span></p>
          <form method="post" action={ACTION(id)} style={{ display: "inline" }}><input type="hidden" name="step" value="resume" /><button disabled={!ai}>Try again</button></form>{" "}
          <form method="post" action={ACTION(id)} style={{ display: "inline" }}><input type="hidden" name="step" value="start-over" /><button className="ghost">Start over</button></form>
        </div>
      )}
    </>
  );
}
