import { inviteInfo } from "@plumbline/server";
import { getHub } from "../../../lib/hub";
import { currentUser } from "../../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info = await inviteInfo(await getHub(), token);
  if (!info) return <><h1>Invite not valid</h1><p className="mute">This link is invalid, expired or already used. Ask the project owner for a new one.</p></>;
  const user = await currentUser();
  return (
    <>
      <h1>Join {info.teamName}</h1>
      <p>You've been invited to a Plumbline project: one shared plan for the team and its coding agents.</p>
      {user ? (
        <form method="post" action={`/api/invite/${token}`}><p className="mute">Joining as {user.email}.</p><button>Join project</button></form>
      ) : (
        <p><a href={`/login?mode=signup&next=${encodeURIComponent(`/invite/${token}`)}`}><button>Sign up to join</button></a> <a href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>I have an account</a></p>
      )}
    </>
  );
}
