import type { Hub } from "./hub.js";

export interface Metrics {
  asOf: string;
  teamsCreated: number;
  teamsInstalled: number; // GitHub App installs
  weeklyActiveTeams: number;
  logEntriesPerActiveTeam: number | null;
  pullRequestsChecked: number;
  flagsRated: number;
  usefulFlagRate: number | null; // thumbs up / rated
  week4Retention: { eligible: number; retained: number };
}

const day = 86_400_000;
const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");
const n = (rows: any[], k = "n") => Number(rows[0]?.[k] ?? 0);

/** Every number in the plan's measuring table, as one query each. */
export async function metrics(hub: Hub, now = new Date()): Promise<Metrics> {
  const weekAgo = iso(new Date(now.getTime() - 7 * day));
  const db = hub.db;
  const active = `type in ('log_change','drift_check')`;

  const teamsCreated = n(await db.query(`select count(*)::int n from teams`));
  const teamsInstalled = n(await db.query(`select count(*)::int n from installs`));
  const weekly = n(await db.query(`select count(distinct team_id)::int n from events where ${active} and team_id is not null and at >= $1`, [weekAgo]));
  const logs = n(await db.query(`select count(*)::int n from events where type = 'log_change' and at >= $1`, [weekAgo]));
  const prs = n(await db.query(`select count(*)::int n from drift_checks where verdict <> 'skipped'`));
  const rated = n(await db.query(`select count(*)::int n from drift_checks where rating is not null`));
  const up = n(await db.query(`select count(*)::int n from drift_checks where rating = 1`));

  // eligible: created >= 28 days ago; retained: any activity at least 28 days after creation
  const cutoff = iso(new Date(now.getTime() - 28 * day));
  const eligible = n(await db.query(`select count(*)::int n from teams where created_at <= $1`, [cutoff]));
  const retained = n(await db.query(
    `select count(distinct t.id)::int n from teams t join events e on e.team_id = t.id
     where t.created_at <= $1 and e.type in ('log_change','drift_check')
       and e.at >= to_char(to_timestamp(t.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') + interval '28 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
    [cutoff],
  ));

  return {
    asOf: iso(now),
    teamsCreated,
    teamsInstalled,
    weeklyActiveTeams: weekly,
    logEntriesPerActiveTeam: weekly ? Math.round((logs / weekly) * 10) / 10 : null,
    pullRequestsChecked: prs,
    flagsRated: rated,
    usefulFlagRate: rated ? Math.round((up / rated) * 100) / 100 : null,
    week4Retention: { eligible, retained },
  };
}

/** The plan's end-of-January targets, so the report can show progress against them. */
export const TARGETS = {
  teamsInstalled: 10,
  weeklyActiveTeams: 5,
  logEntriesPerActiveTeam: 10,
  pullRequestsChecked: 100,
  usefulFlagRate: 0.6,
  week4Retention: "3 of the first 5",
} as const;

export function metricsMarkdown(m: Metrics): string {
  const pct = (x: number | null) => (x === null ? "n/a" : `${Math.round(x * 100)}%`);
  return `| Metric | Now | Target (end of January) |
| --- | --- | --- |
| Teams installed (GitHub App) | ${m.teamsInstalled} (${m.teamsCreated} teams created) | ${TARGETS.teamsInstalled} |
| Weekly active teams | ${m.weeklyActiveTeams} | ${TARGETS.weeklyActiveTeams} |
| Agent log entries per active team (7 days) | ${m.logEntriesPerActiveTeam ?? "n/a"} | ${TARGETS.logEntriesPerActiveTeam}+ |
| Pull requests checked | ${m.pullRequestsChecked} | ${TARGETS.pullRequestsChecked} |
| Useful flags (thumbs up of rated) | ${pct(m.usefulFlagRate)} of ${m.flagsRated} rated | ${pct(TARGETS.usefulFlagRate)} or better |
| Week-4 retention | ${m.week4Retention.retained} of ${m.week4Retention.eligible} eligible | ${TARGETS.week4Retention} |
`;
}
