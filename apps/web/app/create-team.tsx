"use client";
import { useState } from "react";

export default function CreateTeam() {
  const [out, setOut] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const f = new FormData(e.currentTarget);
    const res = await fetch("/api/teams", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.get("name"), repo: f.get("repo") }) });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) return setErr(body.error ?? "Something went wrong");
    setOut(body);
  }

  if (out)
    return (
      <div className="card">
        <p><b>{out.team.name}</b> is ready. Save the token now; it is shown once.</p>
        <p>Team page (read-only, share freely): <a href={out.pageUrl}>{out.pageUrl}</a></p>
        <p>Add to each teammate's Claude Code:</p>
        <pre>{out.setup.claudeCode}</pre>
        <p>Then, from your repo:</p>
        <pre>{out.setup.push}</pre>
      </div>
    );

  return (
    <form onSubmit={submit} className="card">
      <p><input name="name" placeholder="Team or project name" required maxLength={80} style={{ width: "100%" }} /></p>
      <p><input name="repo" placeholder="GitHub repo, e.g. acme/app (optional)" style={{ width: "100%" }} /></p>
      <button disabled={busy}>{busy ? "Creating…" : "Create team"}</button>
      {err && <p style={{ color: "var(--warn)" }}>{err}</p>}
    </form>
  );
}
