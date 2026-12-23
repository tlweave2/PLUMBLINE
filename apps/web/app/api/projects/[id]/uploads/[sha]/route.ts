import { serveUpload } from "@onplan/server";
import { getHub } from "../../../../../../lib/hub";
import { currentUser } from "../../../../../../lib/auth";

export const dynamic = "force-dynamic";

/** Serve a plan upload only to members of its project. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; sha: string }> }) {
  const { id, sha } = await params;
  const user = await currentUser();
  if (!user) return new Response("Log in first", { status: 401 });
  return serveUpload(await getHub(), user.id, id, sha);
}
