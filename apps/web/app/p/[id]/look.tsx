import { renderLayoutHtml, type Preview } from "@onplan/planner";
import { Hint } from "../../../components/hint";
import { Text } from "../../../components/text";

function Ok({ id, name }: { id: string; name: string }) {
  return (
    <>
      <input type="hidden" name={`preview_${id}`} value="ok" />
      <details><summary>Change<span className="sr"> {name}</span></summary><p><label>What's off?<br /><textarea name={`preview_${id}_text`} rows={2} /></label></p></details>
    </>
  );
}

/** "E3" is how the plan files name it; a person sees "example 3". */
const label = (id: string) => `example ${id.replace(/^\D+/, "")}`;

export function Look({ action, preview, examples }: { action: string; preview: Preview; examples: { id: string; title: string }[] }) {
  const shown = new Set(preview.previews.map((p) => p.example));
  const titles = new Map(examples.map((e) => [e.id, e.title]));
  return (
    <>
      <h2 className="step">A first look</h2>
      <Hint step="look" />
      <form method="post" action={action}>
        <input type="hidden" name="step" value="preview-answer" />
        {(preview.screens ?? []).map((sc) => (
          <div key={sc.id} className="card">
            <h3><Text>{sc.name}</Text></h3>
            <div dangerouslySetInnerHTML={{ __html: renderLayoutHtml(sc.layout) }} />
            <Ok id={sc.id} name={sc.name} />
          </div>
        ))}
        {preview.previews.map((p) => (
          <div key={p.example} className="card">
            <h3><Text>{titles.get(p.example) || label(p.example)}</Text></h3>
            <pre>{p.output}</pre>
            <Ok id={p.example} name={label(p.example)} />
          </div>
        ))}
        {examples.filter((e) => !shown.has(e.id)).map((e) => (
          <div key={e.id} className="card">
            <h3><Text>{e.title || label(e.id)}</Text></h3>
            <p className="mute">onplan made no preview of this example. It is still in the plan.</p>
            <Ok id={e.id} name={label(e.id)} />
          </div>
        ))}
        <button>Continue</button>
      </form>
    </>
  );
}
