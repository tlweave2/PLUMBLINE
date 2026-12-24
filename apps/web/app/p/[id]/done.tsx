import type { State } from "@onplan/planner";
import { Text } from "../../../components/text";

/** The finished plan, before it is saved in a repo. */
export function Done({ stopped, exit, files, children }: {
  stopped: boolean; exit?: State["exit"]; files: Record<string, string>; children: React.ReactNode;
}) {
  // After the last set everything on that list has been answered. Older runs didn't say whose each item is.
  const open = stopped ? [] : exit?.leftovers ?? [];
  const forAgent = open.filter((l) => l.audience === "builder");
  const mine = open.filter((l) => l.audience !== "builder");
  return (
    <>
      <h2 className="step">The plan is ready</h2>
      {stopped && <p className="card flag">Your last answers are in the plan. onplan didn't look for new gaps after them, so your agent may still ask you something while it builds.</p>}
      {!stopped && /couldn't run/.test(exit?.reason ?? "") && <p className="card flag">{exit!.reason}</p>}
      {mine.length > 0 && <div className="card"><h3>Left for you</h3><ul>{mine.map((l, i) => <li key={i}><Text>{l.text}</Text></li>)}</ul></div>}
      {forAgent.length > 0 && <details className="card"><summary>Notes for your agent ({forAgent.length})</summary><p className="mute">Small building details the plan leaves to your agent.</p><ul>{forAgent.map((l, i) => <li key={i}><Text>{l.text}</Text></li>)}</ul></details>}
      <details className="card">
        <summary>The plan files ({Object.keys(files).length})</summary>
        {Object.entries(files).map(([name, text]) => <details key={name}><summary>{name}</summary><pre>{text}</pre></details>)}
      </details>
      {children}
    </>
  );
}
