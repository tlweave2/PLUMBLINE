/** Model text made ready for a page: no internal ids, clean punctuation, code as code, and spaces that matter visible. */

export interface TextPart {
  kind: "text" | "code" | "space";
  text: string;
}

const ID = String.raw`(?:DEC-\d+|[RE]\d{1,3})`;
const RANGE = String.raw`${ID}(?:\s*(?:-|–|—|to|through)\s*${ID})?`;
const LIST = String.raw`${RANGE}(?:\s*(?:,|and|or|&|,\s*and)\s*${RANGE})*`;
/** Sentence ids (S1) are only removed next to other ids or in a list: "(S3)" alone can be Amazon's storage. */
const CITED = String.raw`(?:${ID}|S\d{1,3})`;
const CITED_LIST = String.raw`${CITED}(?:\s*(?:,|;|and|-|–|to)\s*${CITED})*`;

function withoutIds(s: string): string {
  const isCitation = (inner: string) => /DEC-\d|[RE]\d/.test(inner) || /S\d+\s*[,;–-]/.test(inner);
  let out = s
    .replace(new RegExp(String.raw`\s*[(\[](?:see |from |per |by )?(${CITED_LIST})[)\]]`, "gi"), (all, inner: string) => (isCitation(inner) && !/^\s*[(\[]R2[)\]]$/.test(all) ? "" : all))
    .replace(/^See DEC-\d+:\s*/, "");
  out = out.replace(new RegExp(String.raw`(\bCloudflare )?\b(${LIST})\b(?!\.\w)(?=( (?:bucket|storage))?)`, "g"), (all, cloud: string | undefined, ids: string, storage: string | undefined, at: number, whole: string) => {
    if (cloud || storage) return all;
    const kind = ids.startsWith("DEC") ? "decision" : ids.startsWith("R") ? "requirement" : "example";
    const many = ids.length > /^(DEC-\d+|[RE]\d+)/.exec(ids)![0].length;
    const before = whole.slice(0, at);
    const named = new RegExp(String.raw`\b(${kind}s?|requirements?|examples?|decisions?) $`, "i").test(before);
    if (named) return "";
    const words = kind === "decision" ? (many ? "earlier decisions" : "an earlier decision") : many ? `the ${kind}s` : `one of the ${kind}s`;
    return /(^|[.!?]\s+)$/.test(before) ? words.charAt(0).toUpperCase() + words.slice(1) : words;
  });
  return out.replace(/\b((?:requirement|example|decision)s?) (?=[ .,;:)]|$)/gi, "$1");
}

const punctuation = (s: string) =>
  s
    .replace(/([)\]}"'”’])\.,/g, "$1,")
    .replace(/(\b[\w-]+)\.,(?=\s+[a-z])/g, (all, w: string) => (/^(etc|e\.?g|i\.?e|vs|inc|ltd|co|corp|jr|sr|m|al|approx)$/i.test(w) ? all : `${w},`))
    .replace(/,\s*\.(?=\s|$)/g, ".");

/** Quoted text that starts or ends with a space, and runs of spaces inside a line: the spaces are the point. */
function spaces(s: string): TextPart[] {
  const out: TextPart[] = [];
  const marks: [number, number][] = [];
  for (const m of s.matchAll(/(?<![.!?:]) {2,}(?=\S)/g)) if (m.index > 0 && s[m.index - 1] !== "\n") marks.push([m.index, m.index + m[0].length]);
  for (const m of s.matchAll(/(?<=^|[\s([:,])(["'“‘])([^\n]*?)(["'”’])(?=$|[\s.,;:)\]!?])/g)) {
    const start = m.index + 1;
    const end = start + m[2].length;
    const lead = /^ +/.exec(m[2])?.[0].length ?? 0;
    const tail = /\S( +)$/.exec(m[2])?.[1].length ?? 0;
    if (lead) marks.push([start, start + lead]);
    if (tail) marks.push([end - tail, end]);
  }
  let at = 0;
  for (const [a, b] of marks.sort((x, y) => x[0] - y[0])) {
    if (a < at) continue;
    if (a > at) out.push({ kind: "text", text: s.slice(at, a) });
    out.push({ kind: "space", text: s.slice(a, b) });
    at = b;
  }
  if (at < s.length) out.push({ kind: "text", text: s.slice(at) });
  return out;
}

export function userText(raw: string): TextPart[] {
  const out: TextPart[] = [];
  // Odd pieces are what was between backticks; a backtick without a partner stays as it was typed.
  const pieces = raw.split(/```(?:\w*\n)?([\s\S]*?)```|`([^`\n]+)`/);
  for (let i = 0; i < pieces.length; i += 3) {
    if (pieces[i]) out.push(...spaces(punctuation(withoutIds(pieces[i]))));
    const code = pieces[i + 1] ?? pieces[i + 2];
    if (code !== undefined) out.push({ kind: "code", text: code.replace(/\n$/, "") });
  }
  return out;
}

/** The same text as one string, for places that can't hold markup. */
export const plainText = (raw: string) => userText(raw).map((p) => p.text).join("");
