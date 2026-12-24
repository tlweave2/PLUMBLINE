import { userText } from "@onplan/planner";

/** The id of an item in a plan a person wrote, such as D1. Ids onplan gave its own decisions and requirements stay out of sight. */
export const ItemId = ({ id }: { id: string }) => (/^(DEC-|R)\d+$/.test(id) ? null : <><b>{id}</b> </>);

/** Text a model wrote, for a person: code as code, spaces that matter visible, no internal ids. */
export function Text({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <span className="usertext">
      {userText(children).map((p, i) =>
        p.kind === "code" ? <code key={i}>{p.text}</code>
        : p.kind === "space" ? <span key={i} className="sp" title={p.text.length === 1 ? "a space" : `${p.text.length} spaces`}>{"\u2423".repeat(p.text.length)}</span>
        : p.text)}
    </span>
  );
}
