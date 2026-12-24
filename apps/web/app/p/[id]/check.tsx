import { Hint } from "../../../components/hint";
import { Text } from "../../../components/text";

const List = ({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) =>
  items.length ? <><p><b>{title}</b></p>{ordered ? <ol>{items.map((x, i) => <li key={i}><Text>{x}</Text></li>)}</ol> : <ul>{items.map((x, i) => <li key={i}><Text>{x}</Text></li>)}</ul>}</> : null;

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
          <p><b>For:</b> <Text>{p.for_whom}</Text></p>
          <p><b>Problem it solves:</b> <Text>{p.problem}</Text></p>
          <List title="What people do with it" items={p.flows ?? []} ordered />
          <List title="Not building" items={p.out_of_scope ?? []} />
          <List title="onplan is assuming" items={p.assumptions ?? []} />
          <input type="hidden" name="intent_P1_ok" value="1" />
          <details><summary>Change something</summary><p><label>What's wrong or missing?<br /><textarea name="intent_P1_text" rows={3} /></label></p></details>
        </div>
        <h3>Examples</h3>
        <p className="mute">The finished product has to do each of these.</p>
        {draft.examples.map((e: any, i: number) => (
          <div key={e.id} className="card">
            <p className="mute"><Text>{e.flow}</Text>{KIND[e.kind] ? `, ${KIND[e.kind]}` : ""}</p>
            <p><b>Given:</b> <Text>{e.given}</Text></p>
            <p><b>Then:</b> <Text>{e.then}</Text></p>
            <input type="hidden" name={`intent_${e.id}_ok`} value="1" />
            <details>
              <summary>Change something<span className="sr"> in example {i + 1}</span></summary>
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
