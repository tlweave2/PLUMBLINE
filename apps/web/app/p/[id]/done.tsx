import type { parseDecisions } from "@onplan/server";

export function Done({ action, stopped, reason, leftovers, files, decisions, owner, children }: {
  action: string; stopped: boolean; reason?: string; leftovers?: string; files: Record<string, string>;
  decisions: ReturnType<typeof parseDecisions>; owner: boolean; children: React.ReactNode;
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
      {children}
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
