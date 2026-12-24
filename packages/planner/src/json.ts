/** Pull the first JSON object or array out of a model's answer: a ```json block, or the outermost {...}. */
export function extractJson(text: string): unknown {
  const fence = /```(?:json)?\s*\n([\s\S]*?)\n```/g;
  let m: RegExpExecArray | null;
  const candidates: string[] = [];
  while ((m = fence.exec(text))) candidates.push(m[1]);
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
  let why = "";
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch (e) {
      why = `: ${(e as Error).message}`;
    }
  }
  throw new Error(`No JSON object found in the answer${why}`);
}
