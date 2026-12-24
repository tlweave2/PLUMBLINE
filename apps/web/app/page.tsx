import { Notice } from "../components/notice";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ err?: string; msg?: string }> }) {
  const q = await searchParams;
  return (
    <>
      <h1>onplan turns your idea into a build plan</h1>
      <p>Coding agents follow the plan, and onplan checks that they do.</p>
      <Notice msg={q.msg} err={q.err} />
      <form method="post" action="/api/start" className="card">
        <p><label htmlFor="idea"><b>What are you building, and for whom?</b></label></p>
        <p><textarea id="idea" name="idea" rows={4} maxLength={2000} required style={{ width: "100%" }} placeholder="A to-do app for students who forget homework." /></p>
        <button>Start</button>
      </form>
      <p><a href="/demo">See a live demo</a> · <a href="/help">How it works</a></p>
      <p className="mute">Free and open source. <a href="https://github.com/tlweave2/PLUMBLINE">Source on GitHub</a></p>
    </>
  );
}
