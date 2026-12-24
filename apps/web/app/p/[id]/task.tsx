import { TASK_TITLE, type PlanTask } from "@onplan/server";
import { Hint } from "../../../components/hint";
import { WatchTask } from "./withai";

/** What the page is waiting for, as one string: it changes when the plan moves or an answer is refused. */
export const turnOf = (phase: string | null | undefined, task?: PlanTask) => (task ? `${task.id}:${task.errors.join("|")}` : phase ?? "");

/** The plan waits for the person's own AI: do the step with any AI by copy and paste, or connect one that does it alone. */
export function WithAI({ id, action, task, base }: { id: string; action: string; task: PlanTask; base: string }) {
  return (
    <>
      <h2 className="step">Plan with any AI</h2>
      <Hint step="task" />
      <WatchTask id={id} now={turnOf(undefined, task)} />
      {task.errors.length > 0 && (
        <div className="card flag">
          <p><b>The last answer wasn't accepted, so the plan hasn't moved.</b> Copy the prompt again: it now asks your AI to fix {task.errors.length === 1 ? "this" : "these"}.</p>
          <ul>{task.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      <div className="card">
        <h3>This step: {TASK_TITLE[task.step] ?? task.step}</h3>
        <p><button type="button" data-copy="ai-prompt">Copy the prompt</button></p>
        <details><summary>See the prompt</summary><pre id="ai-prompt">{task.prompt}</pre></details>
        {task.images.length > 0 && <p>Attach the {task.images.length === 1 ? "picture" : "pictures"} you gave onplan as well: {task.images.map((p, i) => <span key={p}>{i > 0 && ", "}<a href={`/api/projects/${id}/uploads/${p.replace(/^upload:/, "")}`} target="_blank" rel="noreferrer">picture {i + 1}</a></span>)}.</p>}
        <form method="post" action={action}>
          <input type="hidden" name="step" value="paste" />
          <input type="hidden" name="task_id" value={task.id} />
          <p><label htmlFor="result"><b>Paste your AI's whole answer</b></label></p>
          <p><textarea id="result" name="result" data-fresh rows={8} style={{ width: "100%", fontFamily: "ui-monospace,Menlo,monospace", fontSize: 13 }} /></p>
          <p><button>Check and continue</button></p>
        </form>
      </div>
      <div className="card">
        <h3>Or let your AI do the steps itself</h3>
        <p>Add onplan to Claude, or any AI that takes custom connectors, with this address. You log in here and choose this project. There is no key or token to copy.</p>
        <pre id="mcp-url">{`${base}/mcp`}</pre>
        <p><button type="button" className="ghost" data-copy="mcp-url">Copy the address</button></p>
        <p>Then say: <b>Plan with onplan.</b> It works through the steps and stops when a question is yours. This page follows along.</p>
      </div>
      <form method="post" action={action}><input type="hidden" name="step" value="start-over" /><p className="mute">Wrong idea? <button className="ghost">Start over</button></p></form>
    </>
  );
}
