import { budgetUsd, getRunFile, isOldWorkflowSession, isOwner, jobLabel, jobMessage, listRunPaths, loadLockedDecisions, loadPlanSession, parseDecisions, planModelInfo, type planNow, spentThisMonth, type User } from "@onplan/server";
import { exampleIds } from "@onplan/planner";
import { getHub } from "../../../lib/hub";
import { githubFor } from "../../../lib/services";
import { Notice } from "../../../components/notice";
import { Assumed } from "../../../components/assumed";
import { Hint } from "../../../components/hint";
import { Start } from "./start";
import { Waiting } from "./waiting";
import { Check } from "./check";
import { Choices } from "./choices";
import { Look } from "./look";
import { Done } from "./done";
import { RepoStep } from "./repo";

/** Why finished plans are open again: a pull request brought up a new choice, or the person changed a decision. */
function NewChoices({ items }: { items: any[] }) {
  const changed = items.filter((i) => /^The person changed DEC-\d+/.test(i.text ?? ""));
  if (changed.length) return <div className="card flag">{changed.map((i, x) => <p key={x}>{i.text}</p>)}</div>;
  const prs = [...new Set(items.map((i) => /PR #(\d+)/.exec(i.text ?? "")?.[1]).filter(Boolean))];
  if (!prs.length) return null;
  return (
    <div className="card flag">
      {prs.map((n) => <div key={n}><b>New choices from PR #{n}</b><ul>{items.filter((i) => (i.text ?? "").includes(`PR #${n}`)).map((i, x) => <li key={x}>{i.text}</li>)}</ul></div>)}
    </div>
  );
}

/** The step a project's plan is on. The page has already checked that the user is a member. */
export async function Plan({ id, user, now: { job, view }, q }: { id: string; now: Awaited<ReturnType<typeof planNow>>; user: User; q: { msg?: string; err?: string; name?: string } }) {
  const hub = await getHub();
  const team = (await hub.teamById(id))!;
  const session = await loadPlanSession(hub, id);
  const action = `/api/projects/${id}/plan-step`;
  const ai = !!process.env.ANTHROPIC_API_KEY;
  const info = planModelInfo();
  const month = `$${(await spentThisMonth(hub, id)).toFixed(2)} of $${budgetUsd().toFixed(2)} this month`;
  const state = view?.state;
  const phase: string | undefined = state?.phase;
  const file = (path: string) => getRunFile(hub, id, path);
  const json = async (path: string) => { const t = await file(path); return t ? JSON.parse(t) : undefined; };

  let step: React.ReactNode;
  if (job && (job.status === "queued" || job.status === "running")) {
    step = <Waiting id={id} phase={phase ?? null} job={job.id} label={jobLabel(job)}><Hint step="waiting" next={`onplan is ${jobLabel(job)}.`} /></Waiting>;
  } else if (!view) {
    const old = isOldWorkflowSession(false, session ?? undefined) && session ? Object.entries(session.docs ?? {}) : undefined;
    step = (
      <>
        {old && <p className="card flag">This plan was made the old way. Start a new one below.</p>}
        {old && old.length > 0 && <details className="card"><summary>Old plan files</summary>{old.map(([name, text]) => <div key={name}><p className="mute">{name}</p><pre>{text}</pre></div>)}</details>}
        <Start action={action} repo={team.repo} ai={ai} />
      </>
    );
  } else if (phase === "intent_answer") {
    step = <Check action={action} draft={await json("intent/intent-draft.json")} />;
  } else if (phase === "answer") {
    step = <Choices action={action} round={state.round} last={!!state.lastAnswers} choices={(await json(`rounds/${String(state.round).padStart(2, "0")}/choices.json`)) ?? []} />;
  } else if (phase === "preview_answer") {
    const md = (await file("plan/EXAMPLES.md")) ?? "";
    const examples = exampleIds(md).map((e) => ({ id: e, title: new RegExp(`^## ${e}\\b(?: \\(\\w+\\))?(.*)$`, "m").exec(md)?.[1].trim() ?? "" }));
    step = <Look action={action} preview={(await json("preview/preview.json")) ?? { previews: [] }} examples={examples} />;
  } else if (phase === "done" || phase === "stopped") {
    const files: Record<string, string> = {};
    for (const p of await listRunPaths(hub, id, "final/")) if (p !== "final/LEFTOVERS.md") files[p.replace(/^final\//, "")] = (await file(p)) ?? "";
    let decisions: ReturnType<typeof parseDecisions> = [];
    let decisionsError = "";
    try {
      const md = await loadLockedDecisions(hub, team, githubFor(team));
      if (md) decisions = parseDecisions(md);
    } catch (e) {
      decisionsError = e instanceof Error ? e.message : String(e);
      console.error(`[plan] decisions for ${id}: ${decisionsError}`);
    }
    step = (
      <>
        <Done action={action} stopped={phase === "stopped"} reason={state.exit?.reason} leftovers={await file("final/LEFTOVERS.md")} files={files} decisions={decisions} owner={await isOwner(hub, user.id, id)}>
          <RepoStep action={action} team={team} user={user} runCreatedAt={view.row.createdAt} refusedName={q.name} />
        </Done>
        {decisionsError && <p className="card flag">Couldn't read the decisions: {decisionsError}. Reload the page to try again.</p>}
      </>
    );
  } else {
    step = (
      <div className="card">
        <p><b>This plan stopped partway.</b> Your answers so far are kept. Try again picks up where it stopped.</p>
        <form method="post" action={action} style={{ display: "inline" }}><input type="hidden" name="step" value="resume" /><button disabled={!ai}>Try again</button></form>{" "}
        <form method="post" action={action} style={{ display: "inline" }}><input type="hidden" name="step" value="start-over" /><button className="ghost">Start over</button></form>
      </div>
    );
  }

  const assumed = view && ["answer", "done", "stopped"].includes(phase ?? "") ? await json("rounds/00/draft-catalog.json") : undefined;

  return (
    <>
      <h1>{team.name}</h1>
      <Notice msg={q.msg} err={q.err} />
      {!q.err && job?.status === "failed" && job.message && <p role="alert" data-notice="job" className="card flag">Error: {jobMessage(job)}</p>}
      <NewChoices items={(view && (await json("rounds/00/items.json"))) || []} />
      {step}
      <Assumed items={assumed ?? []} />
      <p className="mute small">
        {`AI spend: ${view ? `$${view.row.spentUsd.toFixed(2)} of $${info.budgetUsd.toFixed(2)} on this plan, ` : ""}${month}. Models: drafter ${info.planModel}, outliner ${info.outlineModel}${info.secondModel ? `, second ${info.secondModel}` : ""}.${view && info.note ? ` ${info.note}` : ""} `}<a href={`/dashboard/${id}`}>Project settings</a>
      </p>
    </>
  );
}
