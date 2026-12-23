/** Answers the draft took from the requirements catalog because the idea didn't settle them. */
export function Assumed({ items }: { items: any[] }) {
  const list = items.filter((c) => c.status === "answered" && c.question && c.answer && /^recommended/i.test(c.where ?? ""));
  if (!list.length) return null;
  return (
    <details className="card">
      <summary>What onplan assumed ({list.length})</summary>
      <p className="mute">Your idea didn't say, so the plan uses the usual answer. If one is wrong, start over and say it in your idea.</p>
      <ul>{list.map((c) => <li key={c.id}>{c.question}<br /><b>{c.answer}</b>{c.reason && <span className="mute"> {c.reason}</span>}</li>)}</ul>
    </details>
  );
}
