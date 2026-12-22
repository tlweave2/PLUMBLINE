/** Runs once when the Next.js server starts: open the database and create or update tables. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getHub } = await import("./lib/hub");
  await getHub();
}
