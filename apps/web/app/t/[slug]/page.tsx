import { notFound } from "next/navigation";
import { progress } from "@plumbline/core";
import { DEMO_SLUG, ensureDemo } from "@plumbline/server";
import { getHub } from "../../../lib/hub";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hub = await getHub();
  if (slug === DEMO_SLUG) await ensureDemo(hub);
  const view = await hub.teamView(slug);
  if (!view) notFound();
  const { team, plan } = view;

  if (!plan)
    return (
      <>
        <h1>{team.name}</h1>
        <p className="mute">No plan yet. Run <code>plumbline-mcp push</code> from the repo.</p>
      </>
    );

  const p = progress(plan);
  return (
    <>
      {slug === DEMO_SLUG && <p className="card">This is a sample project, so you can see what a team sees. <a href="/login?mode=signup"><b>Start your own</b></a> in about two minutes.</p>}
      <p className="mute">{team.repo ? `${team.repo} · ` : ""}Plumbline</p>
      <h1>{team.name}</h1>
      <p>{plan.goal}</p>
      <div className="bar" role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${p.percent}%` }} /></div>
      <p className="mute">{p.done} of {p.total} milestones done</p>

      <h2>Milestones</h2>
      {plan.milestones.map((m) => (
        <div className="card" key={m.id}>
          <div className="row"><span className={m.done ? "done" : "mute"}>{m.done ? "✓" : "○"}</span><b>{m.id}</b> {m.title}{m.owner && <span className="tag">{m.owner}</span>}</div>
          {m.doneWhen && <div className="mute">Done when {m.doneWhen}</div>}
        </div>
      ))}

      {view.claims.length > 0 && (
        <>
          <h2>Who has what</h2>
          <ul>{view.claims.map((c) => <li key={c.milestone}><b>{c.milestone}</b> — {c.claimant}</li>)}</ul>
        </>
      )}
      {view.health.some((f) => f.level === "warn") && (
        <p className="mute">Plan health: {view.health.filter((f) => f.level === "warn").length} gap(s) the team still needs to fill.</p>
      )}

      <h2>Open questions</h2>
      {view.openQuestions.length ? (
        <ul>{view.openQuestions.map((q) => <li key={q.id}><b>{q.id}</b> {q.text} {q.raisedBy && <span className="mute">— {q.raisedBy}</span>}</li>)}</ul>
      ) : <p className="mute">None right now.</p>}

      <h2>Drift flags</h2>
      {view.driftFlags.length ? view.driftFlags.map((f, i) => (
        <div className="card flag" key={i}><b>{f.repo}#{f.pr_number}</b> {f.decision && <span className="tag">{f.decision}</span>}<div>{f.reason}</div></div>
      )) : <p className="mute">{view.checked ? `${view.checked} pull request${view.checked === 1 ? "" : "s"} checked, none flagged.` : "No pull request has been checked yet."}</p>}

      <h2>Latest agent work</h2>
      <p className="mute"><a href={`/t/${slug}/feed.xml`}>Follow this page as a feed</a></p>
      {view.byAuthor.length ? view.byAuthor.map((a) => (
        <div className="card" key={a.author}>
          <b>{a.author}</b>
          <ul>{a.entries.map((e, i) => <li key={i}>{e.milestone && <span className="tag">{e.milestone}</span>} {e.summary} <span className="mute">{e.time.slice(0, 10)}</span></li>)}</ul>
        </div>
      )) : <p className="mute">No agent has logged a change yet.</p>}

      <h2>Decisions</h2>
      <ul>{plan.decisions.map((d) => <li key={d.id}><b>{d.id}</b> {d.text}</li>)}</ul>
      <h2>Out of scope</h2>
      <ul>{plan.outOfScope.map((o, i) => <li key={i}>{o}</li>)}</ul>
      {team.planUpdatedAt && <p className="mute">Plan last pushed {team.planUpdatedAt.slice(0, 10)}.</p>}
    </>
  );
}
