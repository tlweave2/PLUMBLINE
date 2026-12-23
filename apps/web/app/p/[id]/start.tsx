import { IntakeFields } from "../../../components/intake";

/** For a project that has no plan yet. */
export function Start({ action, repo, ai }: { action: string; repo: string | null; ai: boolean }) {
  return (
    <>
      <h2 className="step">Start a plan</h2>
      <form method="post" action={action} encType="multipart/form-data" className="card">
        <input type="hidden" name="step" value="start" />
        <p><label htmlFor="idea"><b>What are you building, and for whom?</b></label></p>
        <p><textarea id="idea" name="idea" rows={5} placeholder="A to-do app for students who forget homework." /></p>
        {repo && <p><label><input type="checkbox" name="use_repo" value="1" /> Plan from what's already in {repo}</label></p>}
        <details><summary>More options</summary><IntakeFields /></details>
        <p><button disabled={!ai}>Start the plan</button>{!ai && <span className="mute"> AI is not set up on this server (ANTHROPIC_API_KEY).</span>}</p>
      </form>
    </>
  );
}
