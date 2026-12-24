import type { Choice } from "@onplan/planner";
import { SENSITIVE_TOPICS, isOpen, plainText } from "@onplan/planner";
import { Hint } from "../../../components/hint";
import { Text } from "../../../components/text";

const Why = ({ children }: { children?: string }) => (children ? <p className="mute">Why: <Text>{children}</Text></p> : null);

function Own({ c, label = "Change", open }: { c: Choice; label?: string; open?: boolean }) {
  return (
    <details open={open}>
      <summary>{label}<span className="sr"> the answer to: {plainText(c.question)}</span></summary>
      <p><label>Your own answer<br /><textarea name={`answer_${c.id}_text`} rows={2} /></label></p>
    </details>
  );
}

/** One question. It arrives answered, unless onplan has nothing to suggest. */
function Question({ c, sensitive }: { c: Choice; sensitive?: boolean }) {
  if (c.kind === "person") {
    const options = c.options ?? [];
    if (!options.length)
      return (
        <div className="card flag">
          <p><b><Text>{c.question}</Text></b></p>
          <p className="mute">onplan has no answer to suggest for this one.</p>
          <p><label>Your answer<br /><textarea name={`answer_${c.id}_text`} rows={2} required /></label></p>
        </div>
      );
    return (
      <fieldset className="card">
        <legend className="sr">{plainText(c.question)}</legend>
        <p aria-hidden="true"><b><Text>{c.question}</Text></b></p>
        {options.map((o, i) => (
          <p key={i}><label><input type="radio" name={`answer_${c.id}`} value={String(i + 1)} defaultChecked={c.recommended === i} /> <b><Text>{o.label}</Text></b>{c.recommended === i && <> <span className="tag">Recommended</span></>}<br /><Text>{o.decision}</Text> <span className="mute"><Text>{o.changes}</Text></span></label></p>
        ))}
        <Why>{c.reason}</Why>
        <Own c={c} label="Something else" />
      </fieldset>
    );
  }
  return (
    <div className="card">
      <p><b><Text>{c.question}</Text></b></p>
      <p>We picked: <Text>{c.kind === "find_out" ? `look this up while building. ${c.proposed_decision}${c.find_out_where ? ` Look in: ${c.find_out_where}` : ""}` : c.proposed_decision}</Text></p>
      <Why>{c.reason}</Why>
      {!sensitive && <input type="hidden" name={`answer_${c.id}`} value="accept" />}
      <Own c={c} />
    </div>
  );
}

export function Choices({ action, choices, set, last }: { action: string; choices: Choice[]; set: number; last: boolean }) {
  const open = choices.filter(isOpen);
  const settled = choices.filter((c) => !isOpen(c));
  const sensitive = open.filter((c) => SENSITIVE_TOPICS.includes(c.topic ?? "other"));
  const rest = open.filter((c) => !sensitive.includes(c));
  return (
    <>
      <h2 className="step">{`Set ${set}: ${open.length} question${open.length === 1 ? "" : "s"}`}</h2>
      <Hint step="choices" next={last ? "This is the last set. The plan is finished with these answers." : undefined} />
      <form method="post" action={action}>
        <input type="hidden" name="step" value="answer" />
        {sensitive.length > 0 && (
          <section className="group">
            <h3>These change cost, who it's for, or how it's built</h3>
            <input type="hidden" name="has_sensitive" value="1" />
            {sensitive.map((c) => <Question key={c.id} c={c} sensitive />)}
            <p><label><input type="checkbox" name="confirm_sensitive" value="1" required /> <b>Confirm these</b></label></p>
          </section>
        )}
        {rest.length > 0 && (
          <section>
            <h3>Everything else</h3>
            {rest.map((c) => <Question key={c.id} c={c} />)}
          </section>
        )}
        {settled.length > 0 && (
          <details className="card">
            <summary>Already settled ({settled.length})</summary>
            <p className="mute">These came up, but the plan already answers them or they don't matter. Nothing to do.</p>
            {settled.map((c) => (
              <div key={c.id}>
                <p><b><Text>{c.question}</Text></b><br /><Text>{c.kind === "answered_by_plan" ? c.proposed_decision : c.reason}</Text></p>
                <input type="hidden" name={`answer_${c.id}`} value="dismiss" />
                <Own c={c} label="Answer it anyway" />
              </div>
            ))}
          </details>
        )}
        <p><button>Accept and continue</button></p>
      </form>
    </>
  );
}
