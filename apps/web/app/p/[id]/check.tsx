import { Hint } from "../../../components/hint";
import { Text } from "../../../components/text";

const List = ({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) =>
  items.length ? <><p><b>{title}</b></p>{ordered ? <ol>{items.map((x, i) => <li key={i}><Text>{x}</Text></li>)}</ol> : <ul>{items.map((x, i) => <li key={i}><Text>{x}</Text></li>)}</ul>}</> : null;

const KIND: Record<string, string> = { normal: "", error: "when it goes wrong", edge: "an unusual case" };

export function Check({ action, draft, learned, forget }: { action: string; draft: any; learned?: any[]; forget?: string }) {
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
          {draft.existing ? <List title="What you want next" items={p.next ?? []} /> : null}
          <input type="hidden" name="intent_P1_ok" value="1" />
          <details><summary>Change something</summary><p><label>What's wrong or missing?<br /><textarea name="intent_P1_text" rows={3} /></label></p></details>
        </div>
        {draft.askNext ? (
          <div className="card">
            <h3><label htmlFor="intent_N1_text">What should change first?</label></h3>
            <p className="mute">You didn't say what you want next, so the plan starts from your answer.</p>
            <p><textarea id="intent_N1_text" name="intent_N1_text" rows={3} required /></p>
          </div>
        ) : null}
        {draft.taste?.length ? (
          <div className="card">
            <h3>Your calls</h3>
            <p className="mute">These settle the look and feel up front, so you don't have to steer the plan later. Each one is set to the answer onplan suggests; change any you'd do differently.</p>
            {draft.taste.map((t: any) => (
              <div key={t.id}>
                <p><b><Text>{t.question}</Text></b><br /><Text>{t.suggested}</Text><br /><span className="mute"><Text>{t.why}</Text></span></p>
                <input type="hidden" name={`intent_${t.id}_ok`} value="1" />
                <details>
                  <summary>Change this<span className="sr">: {t.question}</span></summary>
                  {(t.options ?? []).length ? <p className="mute">Other answers: <Text>{t.options.join("; ")}</Text></p> : null}
                  <p><label>Your answer<br /><textarea name={`intent_${t.id}_text`} rows={2} /></label></p>
                </details>
              </div>
            ))}
          </div>
        ) : null}
        {draft.existing ? (
          <div className="card">
            <h3>What's there now</h3>
            <p className="mute">Read from your repo. Tick anything that's wrong; the plan then won't count on it.</p>
            {draft.verified === false ? <p className="mute">Not checked against GitHub: onplan couldn't read the repo, so these were checked against the file list your AI sent.</p> : null}
            <ul>
              {draft.existing.map((f: any) => (
                <li key={f.id}>
                  <Text>{f.text}</Text>{f.status === "works" ? null : <span className="mute"> ({f.status === "partial" ? "partly built" : "not sure it works"})</span>}
                  <input type="hidden" name={`intent_${f.id}_ok`} value="1" />
                  <br /><label><input type="checkbox" name={`intent_${f.id}_wrong`} value="1" /> Not right<span className="sr">: {f.text}</span></label>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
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
      {learned?.length && forget ? (
        <div className="card">
          <p className="mute">onplan used {learned.length} thing{learned.length === 1 ? "" : "s"} it learned from your earlier plans: the picks you changed and what those plans missed at first.</p>
          <details>
            <summary>See what it learned</summary>
            <ul>{learned.map((l: any, i: number) => <li key={i}><Text>{l.kind === "cover" ? `${l.topic}: ${l.text}` : l.topic === "playback" ? l.text : `${l.topic} ${l.text}`}</Text></li>)}</ul>
            <form method="post" action={forget}><button className="secondary">Forget what onplan learned</button></form>
            <p className="mute">Forgetting applies from your next plan on.</p>
          </details>
        </div>
      ) : null}
    </>
  );
}
