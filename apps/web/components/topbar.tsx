import type { User } from "@onplan/server";
import { currentUser } from "../lib/auth";

export async function TopBar() {
  let user: User | undefined;
  try {
    user = await currentUser();
  } catch (e) {
    // The page itself reports the problem; the bar must not take it down first.
    console.error(`[error] top bar: ${e instanceof Error ? e.message : String(e)}`);
  }
  return (
    <header className="top">
      <nav aria-label="Main">
        <a href="/" className="brand">onplan</a>
        {user && <a href="/dashboard">Projects</a>}
        <a href="/help">How it works</a>
        <span className="grow" />
        {user ? (
          <form method="post" action="/api/auth/logout"><span className="mute">{user.email} </span><button className="ghost">Log out</button></form>
        ) : <a href="/login">Log in</a>}
      </nav>
    </header>
  );
}
