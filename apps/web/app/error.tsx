"use client";

export default function PageError({ error }: { error: Error & { digest?: string } }) {
  return (
    <>
      <h1>This page didn't load</h1>
      <p role="alert">Something went wrong on the server. Nothing you saved before is lost.</p>
      <p><button type="button" onClick={() => location.reload()}>Try again</button> <a href="/dashboard">Your projects</a> · <a href="/">Home</a></p>
      {error.digest && <p className="mute">If it keeps happening, look for {error.digest} in the server log.</p>}
    </>
  );
}
