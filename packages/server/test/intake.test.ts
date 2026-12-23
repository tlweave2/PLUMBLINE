import test, { after } from "node:test";
import assert from "node:assert/strict";
import {
  openPglite,
  migrate,
  Hub,
  validateUploads,
  saveUpload,
  getUpload,
  serveUpload,
  uploadPath,
  startDecisionChange,
  runPlanStartJob,
  runPlanApplyJob,
  lockPlanRun,
  activeRun,
  type GithubApi,
} from "../src/index.js";
import { fakeClient, type CallRequest, type ModelClient, type PlanConfig } from "@onplan/planner";

const dbs: { close(): Promise<void> }[] = [];
after(async () => { for (const d of dbs) await d.close(); });

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBP"), Buffer.from([1, 2])]);

async function hub(): Promise<Hub> {
  const db = await openPglite(); dbs.push(db); await migrate(db);
  return new Hub(db);
}

test("upload limits: type by first bytes, 2 MB each, 5 images and 8 MB total per project", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Uploads", "acme/uploads");
  const renamed = await validateUploads(h, team.id, [{ name: "notes.txt", bytes: PNG }]);
  assert.deepEqual(renamed.errors, []);
  assert.equal(renamed.accepted[0].mediaType, "image/png");
  assert.equal(renamed.accepted[0].sha256.length, 64);
  const fake = await validateUploads(h, team.id, [{ name: "fake.png", bytes: Buffer.from("not an image") }]);
  assert.ok(fake.errors.some((e) => /not a PNG, JPEG or WebP/.test(e)));
  const big = await validateUploads(h, team.id, [{ name: "big.png", bytes: Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]) }]);
  assert.ok(big.errors.some((e) => /larger than 2 MB/.test(e)));
  const six = await validateUploads(h, team.id, Array.from({ length: 6 }, (_, i) => ({ name: `${i}.png`, bytes: PNG })));
  assert.ok(six.errors.some((e) => /At most 5 images/.test(e)));
  for (let i = 0; i < 4; i++) {
    const bytes = Buffer.concat([PNG, Buffer.from([i])]);
    const ok = await validateUploads(h, team.id, [{ name: `${i}.png`, bytes }]);
    await saveUpload(h, team.id, "run_1", ok.accepted[0]);
  }
  const fifth = await validateUploads(h, team.id, [{ name: "j.jpg", bytes: JPEG }, { name: "w.webp", bytes: WEBP }]);
  assert.ok(fifth.errors.some((e) => /At most 5 images/.test(e)));
  // total cap: 4 x 2 MB is 8 MB, so any more is over (a separate project)
  const { team: team2 } = await h.createTeam("Total", "acme/total");
  const nearMax = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024 - PNG.length)]);
  for (let i = 0; i < 4; i++) {
    const bytes = Buffer.from(nearMax);
    bytes[PNG.length] = i;
    const v = await validateUploads(h, team2.id, [{ name: `${i}.png`, bytes }]);
    assert.deepEqual(v.errors, []);
    await saveUpload(h, team2.id, "run_2", v.accepted[0]);
  }
  const over = await validateUploads(h, team2.id, [{ name: "extra.png", bytes: PNG }]);
  assert.ok(over.errors.some((e) => /larger than 8 MB/.test(e)), over.errors.join(";"));
});

test("uploads are served only to project members with the sniffed type and nosniff headers", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Members", "acme/members");
  await h.db.query(`insert into users (id, email, pass_hash, created_at) values ('u_in','in@example.com','x','2026-12-01T00:00:00Z'), ('u_out','out@example.com','x','2026-12-01T00:00:00Z')`);
  await h.db.query(`insert into memberships (user_id, team_id, role) values ('u_in', $1, 'owner')`, [team.id]);
  const v = await validateUploads(h, team.id, [{ name: "renamed.txt", bytes: PNG }]);
  await saveUpload(h, team.id, "run_1", v.accepted[0]);
  const sha = v.accepted[0].sha256;
  assert.equal(uploadPath(sha), `upload:${sha}`);
  const up = await getUpload(h, team.id, sha);
  assert.equal(up?.mediaType, "image/png");
  const ok = await serveUpload(h, "u_in", team.id, sha);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "image/png");
  assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
  assert.equal(ok.headers.get("content-disposition"), "inline");
  assert.equal((await serveUpload(h, "u_out", team.id, sha)).status, 404);
  assert.equal((await serveUpload(h, "u_in", team.id, "0".repeat(64))).status, 404);
});

test("changing a decision refuses non-owners; the owner's run replaces the DEC and locking opens Plan: update 1", async () => {
  const h = await hub();
  const { team } = await h.createTeam("Decisions", "acme/dec");
  await h.db.query(`insert into users (id, email, pass_hash, created_at) values ('u_owner','o@example.com','x','2026-12-01T00:00:00Z'), ('u_member','m@example.com','x','2026-12-01T00:00:00Z')`);
  await h.db.query(`insert into memberships (user_id, team_id, role) values ('u_owner', $1, 'owner'), ('u_member', $1, 'member')`, [team.id]);
  const SPEC = `# demo spec

## Purpose
A command-line tool that counts words in a file.

## Requirements
- **R1** Prints the word count of a file — check: \`test/count.test.ts\`.

## Interfaces
- \`countWords(text: string): number\` in \`src/count.ts\`.

## Exact strings
- Output: "words: N".

## Data shapes
- \`Count\`: \`{ words: number }\`

## Edge cases and failure modes
- Empty file prints "words: 0".
`;
  const STEPS = `# Build steps

## Step 1: Count words
- **Goal:** \`countWords\` exists.
- **Covers:** R1
- **Decisions:** DEC-01
- **Files:** \`package.json\`, \`package-lock.json\`, \`.gitignore\`, \`tsconfig.json\`, \`src/count.ts\`, \`test/count.test.ts\`
- **Interfaces:** \`countWords(text: string): number\` in \`src/count.ts\`
- **Do:** write \`src/count.ts\` and its test.
- **Check:** \`npm test\` passes
- **Tests:** \`test/count.test.ts\`
- **Safe to repeat:** yes
- **Needs a person:** none
`;
  const DEC = "# Decisions\n\n- **DEC-01** Pin typescript 5.7.2. Why: The person picked it.\n";
  const gh = {
    async getFile(_r: string, p: string) { return p === "DECISIONS.md" ? DEC : p === "SPEC.md" ? SPEC : p === "BUILD_STEPS.md" ? STEPS : p === "AGENTS.md" ? "# demo\n\n## Commands\n- Test: `npm test`\n" : undefined; },
    async proposeFilesPr(_r: string, _b: string, files: Record<string, string | null>, title: string) { titles.push(title); prFiles.push(files); return `https://github.com/acme/dec/pull/${titles.length}`; },
  } as unknown as GithubApi;
  const titles: string[] = [];
  const prFiles: Record<string, string | null>[] = [];
  await assert.rejects(() => startDecisionChange(h, team, "u_member", "DEC-01", "Use Postgres", "scale", { github: gh }), /Only the project owner/);
  const { runId, item } = await startDecisionChange(h, team, "u_owner", "DEC-01", "Use typescript 5.6.3", "older toolchain", { github: gh });
  assert.match(item, /The person changed DEC-01 from "Pin typescript 5\.7\.2/);
  assert.equal((await activeRun(h.db, team.id))?.id, runId);

  const calls: CallRequest[] = [];
  const config: PlanConfig = {
    drafter: "a", sorter: "a", reviser: "a", generalizer: "a", outliners: ["a", "b"],
    models: [{ id: "a", api: "fake", pricePerMTok: { input: 1, output: 1 } }, { id: "b", api: "fake" }],
    maxRounds: 4, whenKeyMissing: "error", budgetUsd: 20,
  };
  const brain = (req: CallRequest): string => {
    calls.push(req);
    const tag = /^\[onplan:(\w+)\]/.exec(req.system)?.[1];
    if (tag === "sort") {
      const items = [...req.user.matchAll(/^- (I\d+) \[/gm)].map((m) => m[1]);
      return "```json\n" + JSON.stringify({ choices: [{ item_ids: items, question: "Apply the change?", steps: [1], topic: "other", kind: "person", options: [{ label: "Apply", decision: "Use typescript 5.6.3.", changes: "Changes the pin." }, { label: "Keep", decision: "Keep typescript 5.7.2.", changes: "No change." }], recommended: 0, reason: "The person asked." }] }) + "\n```";
    }
    if (tag === "revise") return "```json\n" + JSON.stringify({ spec_md: SPEC, build_steps_md: STEPS, agents_md: "# demo\n\n## Commands\n- Test: `npm test`\n", changes: [] }) + "\n```";
    if (tag === "outline") return "```json\n" + JSON.stringify({ model: "a", could_build: true, steps: [{ step: 1, files: ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/count.ts", "test/count.test.ts"], libraries: [], data: [], routes_or_commands: [], interfaces: [], tests: [], guesses: [] }], missing: [] }) + "\n```";
    if (tag === "generalize") return '```json\n{"additions":[]}\n```';
    throw new Error(`unexpected ${tag}`);
  };
  const clients: Record<string, ModelClient> = { a: fakeClient(config.models[0], brain), b: fakeClient(config.models[1], brain) };
  let r = await runPlanStartJob(h, team.id, { adopted: true }, { config, clients, env: {}, today: () => "2026-12-22", github: gh });
  assert.equal(r.phase, "answer", r.message);
  r = await runPlanApplyJob(h, team.id, { phase: "answer", values: { C1: "1" } }, { config, clients, env: {}, today: () => "2026-12-22", github: gh });
  assert.equal(r.phase, "done", r.message);
  const store = await h.db.query(`select body from plan_run_files where team_id = $1 and run_id = $2 and path = 'final/DECISIONS.md'`, [team.id, runId]);
  assert.match(store[0].body, /\*\*DEC-01\*\* Pin typescript 5\.7\.2\. Why: The person picked it\. \(replaced by DEC-02\)/);
  assert.match(store[0].body, /\*\*DEC-02\*\* Use typescript 5\.6\.3 \(replaces DEC-01\) Why: older toolchain/);
  await h.db.query(`insert into plan_locks (team_id, created_at, version, pr_url) values ($1,'2026-12-21T00:00:00Z',1,'https://github.com/acme/dec/pull/1')`, [team.id]);
  const locked = await lockPlanRun(h, team.id, gh);
  assert.match(locked.message, /stays unlocked until the pull request is merged/);
  assert.equal(titles[0], "Plan: update 1");
  assert.ok(prFiles[0][".github/workflows/onplan.yml"]);
});
