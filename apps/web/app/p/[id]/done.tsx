import type { parseDecisions } from "@onplan/server";

export function Done({ action, id, repo, stopped, reason, leftovers, files, decisions, owner, locked }: {
  action: string; id: string; repo: string | null; stopped: boolean; reason?: string; leftovers?: string; files: Record<string, string>;
  decisions: ReturnType<typeof parseDecisions>; owner: boolean; locked: boolean;
}) {
  return (
    <>
      <h2 className="step">The plan is ready</h2>
      {stopped && <p className="card flag">{reason ?? "The plan reached its limit of rounds, so it wasn't checked once more."}</p>}
      {leftovers && <div className="card"><h3>Left for you</h3><pre>{leftovers}</pre></div>}
      <details className="card">
        <summary>The plan files ({Object.keys(files).length})</summary>
        {Object.entries(files).map(([name, text]) => <details key={name}><summary>{name}</summary><pre>{text}</pre></details>)}
      </details>
      <h2>Lock the plan</h2>
      <div className="card">
        <p>onplan sends the plan to {repo ?? "your repo"} as one pull request. The plan is locked when you merge it.</p>
        <form method="post" action={action}>
          <input type="hidden" name="step" value="lock" />
          <p><label><input type="checkbox" name="stop_hook" value="1" defaultChecked /> Block the agent from finishing while the check fails</label></p>
          <button disabled={!repo}>Lock the plan</button>
          {!repo && <span className="mute"> Link a GitHub repo first, under GitHub in <a href={`/dashboard/${id}`}>Project settings</a>.</span>}
        </form>
        {locked && <p className="done">The plan is locked.</p>}
      </div>
      {decisions.length > 0 && (
        <>
          <h2>Decisions</h2>
          <div className="card">
            <p className="mute">Changing one makes onplan update the plan and open a pull request. Nothing changes until you merge it.</p>
            {decisions.map((d) => (
              <details key={d.id}>
                <summary><b>{d.id}</b> {d.text}</summary>
                {owner ? (
                  <form method="post" action={action}>
                    <input type="hidden" name="step" value="change-decision" />
                    <input type="hidden" name="decision_id" value={d.id} />
                    <p><label>New decision<br /><textarea name="new_decision" rows={2} /></label></p>
                    <p><label>Reason<br /><input name="why" style={{ width: "100%" }} /></label></p>
                    <button>Change this decision</button>
                  </form>
                ) : <p className="mute">Only the project owner can change a decision.</p>}
              </details>
            ))}
          </div>
        </>
      )}
    </>
  );
}
