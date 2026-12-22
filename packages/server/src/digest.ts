import { lintPlan, type LogEntry } from "@plumbline/core";
import type { Hub, Team } from "./hub.js";

export const SLACK_PREFIXES = ["https://hooks.slack.com/services/", "https://hooks.slack.com/workflows/", "https://hooks.slack.com/triggers/"];

/** Only post to Slack incoming webhooks (or prefixes the operator allows), so a project cannot aim us at internal hosts. */
export const validWebhook = (url: string, extra: string[] = []) => [...SLACK_PREFIXES, ...extra].some((p) => url.startsWith(p)) && url.length < 400;

export interface DigestDeps {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  /** Email goes out through Resend (https://resend.com); both are needed to send email. */
  resendKey?: string;
  from?: string;
  resendUrl?: string;
  extraWebhookPrefixes?: string[];
}

export interface Digest { subject: string; text: string; quiet: boolean }

/** What moved, what drifted, who is waiting. Plain facts from the plan and log: no model call, so it can never invent anything. */
export async function buildDigest(hub: Hub, team: Team, since: Date, baseUrl: string): Promise<Digest> {
  const { plan } = await hub.merged(team);
  const sinceIso = since.toISOString();
  const moved: LogEntry[] = plan.log.filter((e) => e.time >= sinceIso);
  const done = plan.milestones.filter((m) => m.done).length;
  const flags = await hub.db.query(
    `select repo, pr_number, title, decision, reason from drift_checks where team_id = $1 and verdict <> 'ok' and verdict <> 'skipped' and created_at >= $2 order by id desc limit 5`,
    [team.id, sinceIso],
  );
  const waiting = plan.questions.filter((q) => q.status === "open");
  const claims = await hub.activeClaims(team.id);
  const gaps = lintPlan(plan, hub.now()).filter((f) => f.level === "warn");
  const agentCheck = await hub.latestAgentCheck(team.id);
  const agentBlocks = (agentCheck?.findings ?? []).filter((f) => f.level === "block").length;
  const prevDigest = (await hub.db.query(`select meta from events where team_id = $1 and type = 'digest' order by id desc limit 1`, [team.id]))[0];
  let prevBlocks = 0;
  try { prevBlocks = Number(JSON.parse(prevDigest?.meta ?? "{}").agentBlocks ?? 0); } catch {}
  const newAgentBlocks = Math.max(0, agentBlocks - prevBlocks);

  const lines: string[] = [`${team.name}: ${done}/${plan.milestones.length} milestones done`];
  if (moved.length) {
    const by = new Map<string, LogEntry[]>();
    for (const e of moved) by.set(e.author, [...(by.get(e.author) ?? []), e]);
    lines.push("", `What moved (${moved.length} change${moved.length === 1 ? "" : "s"}):`);
    for (const [who, es] of by) lines.push(`- ${who}: ${es.map((e) => `${e.milestone ? e.milestone + " " : ""}${e.summary}`).slice(0, 3).join("; ")}`);
  }
  if (claims.length) lines.push("", "In progress:", ...claims.map((c) => `- ${c.milestone}: ${c.claimant}`));
  if (flags.length) lines.push("", `Possible drift (${flags.length}):`, ...flags.map((f: any) => `- ${f.repo}#${f.pr_number} ${f.title ?? ""}: ${f.decision ?? "check"} — ${String(f.reason).slice(0, 140)}`));
  if (waiting.length) lines.push("", "Waiting on an answer:", ...waiting.slice(0, 5).map((q) => `- ${q.id} (${q.raisedBy ?? "someone"}): ${q.text.slice(0, 140)}`));
  if (gaps.length) lines.push("", `Plan gaps: ${gaps.length} (open the project page to see them)`);
  if (newAgentBlocks > 0) lines.push("", `Agent files: ${newAgentBlocks} new blocking problems`);
  lines.push("", `${baseUrl.replace(/\/$/, "")}/t/${team.slug}`);
  const quiet = !moved.length && !flags.length && !waiting.length && !gaps.length && newAgentBlocks === 0;
  const subject = `${team.name}: ${moved.length ? `${moved.length} change${moved.length === 1 ? "" : "s"}` : "quiet day"}${flags.length ? `, ${flags.length} to review` : ""}`;
  return { subject, text: lines.join("\n"), quiet };
}

export interface SendResult { sent: string[]; errors: string[]; skipped?: string }

/** Send one project's digest to its Slack webhook and/or its members' email. `force` ignores the once-a-day rule and the quiet-day skip. */
export async function sendDigest(hub: Hub, team: Team, deps: DigestDeps, force = false): Promise<SendResult> {
  const out: SendResult = { sent: [], errors: [] };
  const wantsSlack = !!team.digestSlack && validWebhook(team.digestSlack, deps.extraWebhookPrefixes);
  const wantsEmail = team.digestEmail && !!deps.resendKey && !!deps.from;
  if (!wantsSlack && !wantsEmail) return { ...out, skipped: "no digest channel is set up" };
  const now = hub.now();
  if (!force && team.lastDigestAt && now.getTime() - Date.parse(team.lastDigestAt) < 20 * 3600_000) return { ...out, skipped: "already sent in the last 20 hours" };
  const since = new Date(team.lastDigestAt && !force ? Date.parse(team.lastDigestAt) : now.getTime() - 24 * 3600_000);
  const d = await buildDigest(hub, team, since, deps.baseUrl);
  if (d.quiet && !force) return { ...out, skipped: "nothing to report" };
  const f = deps.fetchImpl ?? fetch;

  if (wantsSlack) {
    try {
      const r = await f(team.digestSlack!, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: `*${d.subject}*\n${d.text}` }) });
      r.ok ? out.sent.push("slack") : out.errors.push(`slack answered ${r.status}`);
    } catch (e: any) {
      out.errors.push(`slack: ${e.message}`);
    }
  }
  if (wantsEmail) {
    const to = (await hub.db.query(`select u.email from memberships m join users u on u.id = m.user_id where m.team_id = $1`, [team.id]))
      .map((r: any) => r.email as string).filter((e) => !e.endsWith("@users.noreply.github.com"));
    if (to.length) {
      try {
        const r = await f(deps.resendUrl ?? "https://api.resend.com/emails", {
          method: "POST",
          headers: { authorization: `Bearer ${deps.resendKey}`, "content-type": "application/json" },
          body: JSON.stringify({ from: deps.from, to, subject: d.subject, text: d.text }),
        });
        r.ok ? out.sent.push("email") : out.errors.push(`email answered ${r.status}`);
      } catch (e: any) {
        out.errors.push(`email: ${e.message}`);
      }
    } else out.errors.push("email: no member has an address we can mail");
  }
  if (out.sent.length) await hub.markDigestSent(team.id, now.toISOString().replace(/\.\d+Z$/, "Z"));
  const blocks = ((await hub.latestAgentCheck(team.id))?.findings ?? []).filter((f) => f.level === "block").length;
  await hub.event(team.id, "digest", { sent: out.sent, errors: out.errors.length, agentBlocks: blocks });
  return out;
}

/** For a daily cron: every project with a digest channel. */
export async function sendAllDigests(hub: Hub, deps: DigestDeps): Promise<{ team: string; result: SendResult }[]> {
  const rows = await hub.db.query(`select id from teams where digest_slack is not null or digest_email = 1`);
  const out: { team: string; result: SendResult }[] = [];
  for (const r of rows) {
    const team = await hub.teamById(r.id);
    if (team) out.push({ team: team.name, result: await sendDigest(hub, team, deps) });
  }
  return out;
}
