"use client";
import { useEffect, useState } from "react";

/** Asks where the plan is every 3 seconds and moves the page on when that changes. */
export function Waiting({ id, phase, job, label, spent, children }: { id: string; phase: string | null; job: number; label: string; spent?: string; children?: React.ReactNode }) {
  const [now, setNow] = useState(label);
  const [cost, setCost] = useState(spent);
  const [trouble, setTrouble] = useState("");
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const again = () => { if (!stopped) timer = setTimeout(check, 3000); };
    async function check() {
      try {
        const r = await fetch(`/api/projects/${id}/status`, { cache: "no-store" });
        if (r.status === 401 || r.status === 404) return location.replace(location.pathname); // the page explains it
        if (!r.ok) throw new Error(String(r.status));
        const s = await r.json();
        if (s.phase !== phase || s.job?.id !== job || !["queued", "running"].includes(s.job?.status)) return location.replace(location.pathname);
        setNow(s.job.label);
        setCost(s.spent ?? undefined);
        setTrouble("");
      } catch {
        setTrouble("Can't reach onplan right now. Trying again every few seconds; your plan is still being worked on.");
      }
      again();
    }
    again();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, phase, job]);
  return (
    <>
      <noscript><meta httpEquiv="refresh" content="5" /></noscript>
      <div className="card" role="status">
        <p><span className="spin" aria-hidden="true" /> <b>Working: {now}…</b></p>
        <p>This can take a few minutes. You can close the page and come back.</p>
        {cost && <p data-spent>AI spend on this plan so far: {cost}</p>}
      </div>
      {trouble && <p role="alert" className="card flag">{trouble}</p>}
      {children}
    </>
  );
}
