/** Runs once when the Next.js server starts: open the database, create or update tables and start the job worker. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getHub } = await import("./lib/hub");
  const { startJobWorker } = await import("@onplan/server");
  const { registerDefaultJobHandlers } = await import("./lib/jobs");
  const hub = await getHub();
  const g = globalThis as unknown as { __onplanWorker?: boolean };
  if (g.__onplanWorker) return;
  g.__onplanWorker = true;
  registerDefaultJobHandlers(hub);
  startJobWorker(hub);
}
