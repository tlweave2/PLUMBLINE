import { ghAuth } from "../../lib/services";
import { Notice } from "../../components/notice";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string; error?: string; err?: string }> }) {
  const q = await searchParams;
  const signup = q.mode === "signup";
  return (
    <>
      <h1>{signup ? "Create your account" : "Log in"}</h1>
      <Notice err={q.err ?? q.error} />
      {ghAuth() && (
        <p><a href={`/api/auth/github?next=${encodeURIComponent(q.next ?? "/dashboard")}`}><button type="button">Continue with GitHub</button></a> <span className="mute">or use email below</span></p>
      )}
      <form method="post" action={`/api/auth/${signup ? "signup" : "login"}`} className="card">
        <input type="hidden" name="next" value={q.next ?? "/dashboard"} />
        <p><input name="email" type="email" placeholder="Email" required autoComplete="email" style={{ width: "100%" }} /></p>
        <p><input name="password" type="password" placeholder={signup ? "Password (10+ characters)" : "Password"} required minLength={signup ? 10 : 1} autoComplete={signup ? "new-password" : "current-password"} style={{ width: "100%" }} /></p>
        <button>{signup ? "Sign up" : "Log in"}</button>
      </form>
      <p className="mute">
        {signup ? <>Have an account? <a href={`/login?next=${encodeURIComponent(q.next ?? "/dashboard")}`}>Log in</a></> : <>New here? <a href={`/login?mode=signup&next=${encodeURIComponent(q.next ?? "/dashboard")}`}>Create an account</a></>}
      </p>
    </>
  );
}
