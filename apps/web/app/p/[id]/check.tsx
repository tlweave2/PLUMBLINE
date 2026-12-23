import { Hint } from "../../../components/hint";

const List = ({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) =>
  items.length ? <><p><b>{title}</b></p>{ordered ? <ol>{items.map((x, i) => <li key={i}>{x}</li>)}</ol> : <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>}</> : null;

const KIND: Record<string, string> = { normal: "", error: "when it goes wrong", edge: "an unusual case" };

export function Check({ action, draft }: { action: string; draft: any }) {
  const p = draft.playback;
  return (
    <>
      <h2 className="step">Is this what you're building?</h2>
      <Hint step="check" />
      <form method="post" action={action}>
        <input type="hidden" name="step" value="intent-answer" />
        <div className="card">
          <h3>What you're building</h3>
          <p><b>For:</b> {p.for_whom}</p>
          <p><b>Problem it solves:</b> {p.problem}</p>
          <List title="What people do with it" items={p.flows ?? []} ordered />
          <List title="Not building" items={p.out_of_scope ?? []} />
          <List title="onplan is assuming" items={p.assumptions ?? []} />
          <input type="hidden" name="intent_P1_ok" value="1" />
          <details><summary>Change something</summary><p><label>What's wrong or missing?<br /><textarea name="intent_P1_text" rows={3} /></label></p></details>
        </div>
        <h3>Examples</h3>
        <p className="mute">The finished product has to do each of these.</p>
        {draft.examples.map((e: any) => (
          <div key={e.id} className="card">
            <p className="mute">{e.flow}{KIND[e.kind] ? `, ${KIND[e.kind]}` : ""}</p>
            <p><b>Given:</b> {e.given}</p>
            <p><b>Then:</b> {e.then}</p>
            <input type="hidden" name={`intent_${e.id}_ok`} value="1" />
            <details>
              <summary>Change something<span className="sr"> in example {e.id}</span></summary>
              <p><label>What should happen instead?<br /><textarea name={`intent_${e.id}_text`} rows={2} /></label></p>
              <p><label><input type="checkbox" name={`intent_${e.id}_drop`} value="1" /> Leave this example out</label></p>
            </details>
          </div>
        ))}
        <button>Looks right</button>
      </form>
    </>
  );
}
