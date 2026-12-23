import { jobLabel, jobMessage, type Job } from "@onplan/server";

/** The result of the last action, at the top of the page. "Working:" is left out because JobStatus shows the live state. */
export function Notice({ msg, err }: { msg?: string; err?: string }) {
  return (
    <>
      {err && <p role="alert" data-notice="err" className="card flag" style={{ color: "var(--warn)" }}>{err}</p>}
      {!err && msg && !msg.startsWith("Working:") && <p role="status" data-notice="msg" className="done">{msg}</p>}
    </>
  );
}

/** The project's current background job, or how the last one ended. The page reloads itself while one runs (see clientscript.ts). */
export function JobStatus({ job, active, quiet }: { job?: Job; active?: Job; quiet?: boolean }) {
  if (active)
    return (
      <>
        <noscript><meta httpEquiv="refresh" content="5" /></noscript>
        <div id="job-running" className="card">
          <b>Working: {jobLabel(active)}. This page refreshes by itself.</b>
          <div className="mute">Buttons are off until it finishes. It can take a few minutes.</div>
        </div>
        <p id="job-finished" hidden className="card flag">This step finished. <a href="?">Reload the page</a> to see it. Save anything you typed first.</p>
      </>
    );
  if (!job?.message) return null;
  if (job.status === "failed") return <p role="alert" data-notice="job" className="card flag">Error: {jobMessage(job)}</p>;
  return quiet ? null : <p className="done">{jobMessage(job)}</p>;
}
