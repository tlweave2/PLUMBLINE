import { activeJob, createDbStore, enqueueJob, runPlanStartJob, saveRunMeta, serverAiOn, saveUpload, uploadPath, validateUploads, type Hub, type Team } from "@onplan/server";
import { normaliseIntake, type IntakeForm } from "@onplan/planner";
import { rateLimit } from "./ratelimit";
import { githubFor } from "./services";

/** A form post as text fields plus the images sent with it. */
export async function readPlanForm(req: Request): Promise<{ f: URLSearchParams; files: File[] }> {
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) return { f: new URLSearchParams(await req.text()), files: [] };
  const f = new URLSearchParams();
  const files: File[] = [];
  for (const [k, v] of (await req.formData()).entries()) {
    if (typeof v === "string") f.append(k, v);
    else if (k === "images" && v.size > 0) files.push(v as File);
  }
  return { f, files };
}

/** Start the planner on a project: a background job when onplan's own AI plans, else straight to the first step for the person's AI. Throws an Error written for the page when it can't. */
export async function startPlan(hub: Hub, team: Team, p: { idea: string; useRepo: boolean; f: URLSearchParams; files: File[] }) {
  if (!p.idea && !p.useRepo) throw new Error("Write the idea first.");
  if (p.useRepo && !team.repo) throw new Error("Link a GitHub repo first.");
  if (await activeJob(hub, team.id)) throw new Error("A plan step is already running for this project.");
  const get = (k: string) => p.f.get(k) ?? "";
  const intake: IntakeForm = normaliseIntake({
    users: { who: get("users_who"), howMany: get("users_how_many"), technical: get("users_technical") },
    mustHave: get("must_have"),
    mustNotHave: get("must_not_have"),
    stack: { language: get("stack_language"), framework: get("stack_framework"), database: get("stack_database") },
    hosting: get("hosting"),
    budget: { hostingPerMonth: get("budget_hosting"), aiPerMonth: get("budget_ai") },
    look: { references: get("look_references"), images: [] },
  });
  let uploads: Awaited<ReturnType<typeof validateUploads>>["accepted"] = [];
  if (p.files.length) {
    if (!rateLimit(`plan-upload:${team.id}`, 10, 60_000)) throw new Error("Too many image uploads. Try again later.");
    const checked = await validateUploads(hub, team.id, await Promise.all(p.files.map(async (file) => ({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }))));
    if (checked.errors.length) throw new Error(checked.errors.join(" "));
    uploads = checked.accepted;
  }
  const store = await createDbStore(hub.db, team.id);
  try {
    for (const u of uploads) await saveUpload(hub, team.id, store.runId, u);
    intake.look.images = uploads.map((u) => uploadPath(u.sha256));
    const payload = { start: true, runId: store.runId, idea: p.idea, useRepo: p.useRepo, intake };
    if (serverAiOn()) return await enqueueJob(hub, team.id, "plan-run", payload);
    await runPlanStartJob(hub, team.id, payload, { github: githubFor(team) });
  } catch (e) {
    await saveRunMeta(hub.db, team.id, store.runId, { phase: "intent", round: 0, spentUsd: 0, status: "archived" }).catch(() => {});
    throw e;
  }
}
