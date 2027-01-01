#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./config.js";
import { PlanRun, RunResult } from "./engine.js";
import { readSource } from "./source.js";
import { parseIntake } from "./intake.js";
import { checkRepo, findPlanFiles, formatFindings, parseProgress } from "./maintain.js";
import { loadCatalog, mergeAdditions, questionsFor, CatalogAddition } from "./catalog.js";
import { catalogFile } from "./paths.js";
import { listTree } from "./source.js";
import type { Item } from "./collect.js";

const USAGE = `onplan planning tool

  npm run plan -- <idea.md | repo folder> [--intake intake.md] [--want "what to change"] [--dir plans/NAME] [--config plan.config.json]
      Start a plan: draft it, then loop outlines and choices until the outlines agree.
  npm run plan -- --change DEC-12 "new decision" --why "reason" --dir plans/NAME
      Start a replan that replaces one locked decision (same loop as --replan).
  npm run plan -- --dir plans/NAME
      Continue a run (after pasting manual answers, or after raising maxRounds).
  npm run plan -- --apply --dir plans/NAME
      Read your answers file, write the decisions, revise the plan, outline again.
  npm run plan -- --status --dir plans/NAME
  npm run plan -- --upgrade-prompts --dir plans/NAME
      Switch a run to the newest prompt versions from its next call (recorded in the run log).
  npm run plan -- --merge-catalog --dir plans/NAME
      Add the run's proposed catalog questions to templates/agent-files/gap-catalog.json (then open a PR).
  npm run plan -- --write --dir plans/NAME
      Copy the finished plan files into the repo the run started from (commit them through a PR).
  npm run plan -- --check [repo folder] [--json]
      Maintain mode: does the code still match the locked plan? Exits 1 when they disagree.
  npm run plan -- --replan [repo folder] [--dir plans/NAME] [--recheck]
      Take new choices from a locked plan (blocked notes, drift, newer catalog questions) through the same loop.

Models are set in the config (default: Claude Sonnet 5.6 writes plans, Claude Haiku 5.5 and DeepSeek outline; keys from ANTHROPIC_API_KEY and DEEPSEEK_API_KEY).
A model whose key isn't set writes its prompts to files in the run's manual/ folder for you to paste.`;

interface Args {
  positional?: string;
  dir?: string;
  config?: string;
  catalog?: string;
  apply?: boolean;
  status?: boolean;
  check?: boolean;
  json?: boolean;
  replan?: boolean;
  recheck?: boolean;
  mergeCatalog?: boolean;
  write?: boolean;
  upgradePrompts?: boolean;
  intake?: string;
  want?: string;
  change?: string;
  why?: string;
  help?: boolean;
}

export function parseArgs(argv: string[]): Args {
  const a: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    const next = () => {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error(`${t} needs a value`);
      return v;
    };
    if (t === "--dir") a.dir = next();
    else if (t === "--config") a.config = next();
    else if (t === "--catalog") a.catalog = next();
    else if (t === "--apply") a.apply = true;
    else if (t === "--status") a.status = true;
    else if (t === "--check") a.check = true;
    else if (t === "--json") a.json = true;
    else if (t === "--replan") a.replan = true;
    else if (t === "--recheck") a.recheck = true;
    else if (t === "--merge-catalog") a.mergeCatalog = true;
    else if (t === "--write") a.write = true;
    else if (t === "--upgrade-prompts") a.upgradePrompts = true;
    else if (t === "--intake") a.intake = next();
    else if (t === "--want") a.want = next();
    else if (t === "--change") a.change = next();
    else if (t === "--why") a.why = next();
    else if (t === "--help" || t === "-h") a.help = true;
    else if (t.startsWith("--")) throw new Error(`Unknown option ${t}`);
    else if (a.positional) throw new Error(`Only one idea file or repo folder, got "${a.positional}" and "${t}"`);
    else a.positional = t;
  }
  return a;
}

function print(r: RunResult) {
  console.log(r.message);
  for (const f of r.files) console.log(`  ${path.relative(process.cwd(), f) || f}`);
}

const defaultDir = (input: string, suffix = "") => path.join("plans", `${path.basename(path.resolve(input)).replace(/\.[^.]+$/, "")}${suffix}`);

export async function main(argv: string[]): Promise<number> {
  let a: Args;
  try {
    a = parseArgs(argv);
  } catch (e) {
    console.error(`onplan: ${(e as Error).message}\n\n${USAGE}`);
    return 2;
  }
  if (a.help || (!a.positional && !a.dir && !a.check && !a.replan)) {
    console.log(USAGE);
    return a.help ? 0 : 2;
  }

  if (a.change) {
    const newDecision = a.positional;
    if (!newDecision) {
      console.error('onplan: --change needs the new decision in quotes after the DEC id, and --why "reason"');
      return 2;
    }
    if (!a.why) {
      console.error('onplan: --change needs --why "reason"');
      return 2;
    }
    const repo = ".";
    const found = findPlanFiles(repo);
    if (!found) {
      console.error(`onplan: no locked plan (SPEC.md and BUILD_STEPS.md) in ${repo}`);
      return 2;
    }
    const line = found.files["DECISIONS.md"].split("\n").find((l) => l.includes(`**${a.change}**`));
    if (!line) {
      console.error(`onplan: ${a.change} is not in DECISIONS.md`);
      return 2;
    }
    const oldText = line.replace(/^[-*]\s*/, "").replace(`**${a.change}**`, "").trim();
    const item = { source: "change" as const, models: [] as string[], text: `The person changed ${a.change} from "${oldText}" to "${newDecision}", because ${a.why}` };
    const dir = a.dir ?? defaultDir(repo, "-change");
    const run = PlanRun.adopt(dir, repo, found.files, listTree(repo), [item], { config: loadConfig(a.config), change: { from: a.change, to: newDecision, why: a.why } });
    print(await run.run());
    return 0;
  }

  if (a.check) {
    const repo = a.positional ?? ".";
    const { findings, summary } = checkRepo(repo);
    if (a.json) console.log(JSON.stringify({ summary, findings }, null, 2));
    else console.log(findings.length ? `${summary}\n${formatFindings(findings)}` : summary);
    return findings.length ? 1 : 0;
  }

  if (a.replan) {
    const repo = a.positional ?? ".";
    const found = findPlanFiles(repo);
    if (!found) {
      console.error(`onplan: no locked plan (SPEC.md and BUILD_STEPS.md) in ${repo}`);
      return 2;
    }
    const items: Omit<Item, "id">[] = [];
    if (found.progress) for (const b of parseProgress(found.progress).blocked) items.push({ source: "missing", models: ["PROGRESS.md"], text: b });
    for (const f of checkRepo(repo).findings.filter((x) => x.update !== "code" && x.check !== "blocked" && x.check !== "record")) items.push({ source: "lint", models: [], text: `${f.where}: ${f.text}` });
    if (a.recheck && found.record) {
      const rec = JSON.parse(found.record);
      const { catalog } = loadCatalog();
      for (const q of questionsFor(catalog, rec.buildTypes ?? Object.keys(catalog.types)).filter((q) => (q.added_in ?? 1) > (rec.catalogVersion ?? 1))) {
        items.push({ source: "catalog", models: [], text: `${q.question} (added to the catalog after this plan was made)` });
      }
    }
    if (!items.length) {
      console.log("Nothing to settle: no blocked notes, no plan-side disagreements, no newer catalog questions.");
      return 0;
    }
    const dir = a.dir ?? defaultDir(repo, "-replan");
    const run = PlanRun.adopt(dir, repo, found.files, listTree(repo), items, { config: loadConfig(a.config) });
    print(await run.run());
    return 0;
  }

  if (a.upgradePrompts) {
    if (!a.dir) {
      console.error("onplan: --upgrade-prompts needs --dir");
      return 2;
    }
    const changed = PlanRun.open(a.dir, {}).upgradePrompts();
    console.log(changed.length ? `From the next call on, this run uses: ${changed.join(", ")}` : "This run already uses the newest prompts.");
    return 0;
  }

  if (a.mergeCatalog || a.write || a.status) {
    if (!a.dir) {
      console.error("onplan: --dir is needed");
      return 2;
    }
    const run = PlanRun.open(a.dir, {});
    if (a.status) {
      console.log(fs.readFileSync(path.join(run.dir, "run-log.md"), "utf8"));
      return 0;
    }
    if (a.mergeCatalog) {
      const f = path.join(run.dir, "catalog-additions.json");
      if (!fs.existsSync(f)) {
        console.log("This run proposed no catalog questions.");
        return 0;
      }
      const { catalog } = loadCatalog();
      const r = mergeAdditions(catalog, JSON.parse(fs.readFileSync(f, "utf8")) as CatalogAddition[]);
      fs.writeFileSync(catalogFile, JSON.stringify(r.catalog, null, 2) + "\n");
      console.log(`Added ${r.added.length} question(s) to ${path.relative(process.cwd(), catalogFile)} (now version ${r.catalog.version}); skipped ${r.skipped.length} already covered. Review the diff, commit it on a branch, and open a pull request.`);
      return 0;
    }
    // --write
    if (run.state.phase !== "done" && run.state.phase !== "stopped") {
      console.error("onplan: the run isn't finished; there is no final plan to write yet");
      return 2;
    }
    if (run.state.source.kind === "idea") {
      console.error(`onplan: this run started from an idea file; copy ${path.join(run.dir, "final")} into the new repo yourself`);
      return 2;
    }
    const repo = run.state.source.path;
    const existing = findPlanFiles(repo)?.paths ?? {};
    for (const n of fs.readdirSync(path.join(run.dir, "final"))) {
      const target = path.join(repo, existing[n] ?? n);
      if (n === "PROGRESS.md" && fs.existsSync(target)) continue; // never overwrite real progress
      fs.copyFileSync(path.join(run.dir, "final", n), target);
      console.log(`wrote ${path.relative(process.cwd(), target)}`);
    }
    console.log("Commit these on a branch and open a pull request; the plan changes only through a reviewed PR.");
    return 0;
  }

  if (a.apply) {
    if (!a.dir) {
      console.error("onplan: --apply needs --dir");
      return 2;
    }
    const run = PlanRun.open(a.dir, {});
    print(await run.apply());
    return 0;
  }

  // Start, or continue an existing run.
  const dir = a.dir ?? defaultDir(a.positional!);
  if (fs.existsSync(path.join(dir, "state.json"))) {
    print(await PlanRun.open(dir, {}).resume());
    return 0;
  }
  if (!a.positional) {
    console.error(`onplan: no run in ${dir}; give an idea file or repo folder to start one`);
    return 2;
  }
  const source = await readSource(a.positional);
  if (a.intake) {
    const form = parseIntake(fs.readFileSync(a.intake, "utf8"));
    form.look.images = form.look.images.map((p) => (path.isAbsolute(p) ? p : path.resolve(path.dirname(a.intake!), p)));
    source.intake = form;
  }
  if (a.want !== undefined) {
    if (source.kind !== "repo") {
      console.error("onplan: --want is for a repo folder; an idea file already says what to build");
      return 2;
    }
    source.want = a.want;
  }
  const run = PlanRun.start(dir, source, { config: loadConfig(a.config), catalogFile: a.catalog });
  print(await run.run());
  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`onplan: ${(e as Error).message}`);
      process.exit(3);
    },
  );
}
