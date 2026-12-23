/** The finished plan, before it is saved in a repo. */
export function Done({ stopped, reason, leftovers, files, children }: {
  stopped: boolean; reason?: string; leftovers?: string; files: Record<string, string>; children: React.ReactNode;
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
    </>
  );
}
