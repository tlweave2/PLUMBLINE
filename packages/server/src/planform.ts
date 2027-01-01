/**
 * The website's answer forms as the values answers.md takes. Every item arrives already answered (a hidden "ok",
 * "accept" or "dismiss", or a picked option); anything the person wrote or dropped wins over that.
 */
export type AnswerStep = "intent-answer" | "answer" | "preview-answer";
export const ANSWER_PHASE: Record<AnswerStep, string> = { "intent-answer": "intent_answer", answer: "answer", "preview-answer": "preview_answer" };
export const isAnswerStep = (s: string): s is AnswerStep => s in ANSWER_PHASE;

export interface FormAnswers {
  values: Record<string, string>;
  /** Take the proposed answer on every other non-sensitive choice. */
  acceptAllOther: boolean;
  /** The person ticked "Confirm these": take the proposed answer on the sensitive choices they left alone. */
  confirmSensitive: boolean;
  /** Why the form can't be sent yet, written for the page. */
  error?: string;
}

export function readAnswerForm(step: AnswerStep, f: URLSearchParams): FormAnswers {
  const values: Record<string, string> = {};
  const get = (k: string) => (f.get(k) ?? "").trim();
  const ids = new Set<string>();
  if (step === "intent-answer") {
    for (const k of f.keys()) { const m = /^intent_([A-Za-z0-9]+)_(ok|text|drop|wrong)$/.exec(k); if (m) ids.add(m[1]); }
    // A ticked Not right box on a What's there now line is a correction, with or without words.
    for (const id of ids) values[id] = f.get(`intent_${id}_drop`) === "1" ? "drop" : get(`intent_${id}_text`) || (f.get(`intent_${id}_wrong`) === "1" ? "not right" : f.get(`intent_${id}_ok`) === "1" ? "ok" : "");
  } else if (step === "preview-answer") {
    for (const k of f.keys()) { const m = /^preview_([A-Za-z0-9]+)(_text)?$/.exec(k); if (m) ids.add(m[1]); }
    for (const id of ids) values[id] = get(`preview_${id}_text`) || get(`preview_${id}`);
  } else {
    for (const k of f.keys()) { const m = /^(?:dismiss|accept|answer)_(C\d+)(?:_text)?$/.exec(k); if (m) ids.add(m[1]); }
    for (const id of ids) {
      const v = f.get(`dismiss_${id}`) === "1" ? "dismiss" : f.get(`accept_${id}`) === "accept" ? "accept" : get(`answer_${id}_text`) || get(`answer_${id}`);
      if (v) values[id] = v;
    }
  }
  const confirmSensitive = f.get("confirm_sensitive") === "1";
  const error = step === "answer" && f.get("has_sensitive") === "1" && !confirmSensitive ? "Not sent yet. Tick Confirm these first: those answers change cost, who it's for, or how it's built." : undefined;
  return { values, acceptAllOther: f.get("accept_all_other") === "1", confirmSensitive, error };
}
