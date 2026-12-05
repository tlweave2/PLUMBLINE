const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

/** Atom feed so teammates can follow a project in any feed reader, no email service needed. */
export function renderAtom(name: string, pageUrl: string, feedUrl: string, items: { at: string; title: string; detail: string }[]): string {
  const updated = items[0]?.at ?? new Date().toISOString();
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<title>${esc(name)} · Plumbline</title>
<id>${esc(pageUrl)}</id>
<link href="${esc(pageUrl)}"/>
<link rel="self" href="${esc(feedUrl)}"/>
<updated>${esc(updated)}</updated>
${items.map((i, n) => `<entry><title>${esc(i.title)}</title><id>${esc(`${pageUrl}#${i.at}-${n}`)}</id><updated>${esc(i.at)}</updated><content type="text">${esc(i.detail)}</content></entry>`).join("\n")}
</feed>
`;
}
