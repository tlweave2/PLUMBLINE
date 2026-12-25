import { isClaudeImport } from "./agentfiles.js";
import type { AgentFinding, AgentLintInput } from "./agentlint.js";

function pkgDeps(manifests: Record<string, string>): { names: Set<string>; pkgs: { path: string; json: any }[] } {
  const names = new Set<string>();
  const pkgs: { path: string; json: any }[] = [];
  for (const [p, text] of Object.entries(manifests)) {
    if (!/(^|\/)package\.json$/.test(p)) continue;
    try {
      const json = JSON.parse(text);
      pkgs.push({ path: p, json });
      for (const k of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
        for (const n of Object.keys(json[k] ?? {})) names.add(n);
      }
    } catch {}
  }
  return { names, pkgs };
}

/** Build-type detection from templates/agent-files/build-types.md (DEC-27). */
export function detectBuildTypes(tree: string[], manifests: Record<string, string>): string[] {
  const all = new Set([...tree, ...Object.keys(manifests)]);
  const has = (re: RegExp) => [...all].some((p) => re.test(p));
  const manifestText = Object.values(manifests).join("\n");
  const { names, pkgs } = pkgDeps(manifests);
  const dep = (re: RegExp) => [...names].some((n) => re.test(n));
  const types: string[] = [];

  const web = dep(/^(react|next|vue|svelte|vite|astro)$/) || has(/(^|\/)index\.html$/) || has(/(^|\/)(app|pages)\/[^/]+\.(tsx?|jsx?|vue|svelte)$/);
  if (web) types.push("web");

  const api =
    dep(/^(express|fastify|@nestjs\/core|hono)$/) ||
    /\b(django|flask|fastapi)\b/i.test(manifestText) ||
    has(/(^|\/)go\.mod$/) && /\bnet\/http\b/.test(manifestText) ||
    /\bspring-boot\b/i.test(manifestText) ||
    /\brails\b/i.test(manifestText) ||
    (Object.keys(manifests).some((p) => /(^|\/)Dockerfile$/.test(p)) && /\bEXPOSE\s+\d+/i.test(manifestText)) ||
    has(/(^|\/)openapi\.ya?ml$/) ||
    // Next.js route handlers and a server workspace count as a backend in this repo (needed for onplan's own detection).
    has(/(^|\/)(app|pages)\/api\//) ||
    has(/(^|\/)packages\/server\//) ||
    dep(/^(pg|@electric-sql\/pglite)$/);
  if (api) types.push("api");

  if (web && api) types.push("fullstack");

  const mobile =
    (has(/(^|\/)build\.gradle(\.kts)?$/) && /com\.android\.application/.test(manifestText)) ||
    has(/\.xcodeproj(\/|$)/) || has(/(^|\/)Podfile$/) ||
    has(/(^|\/)capacitor\.config\./) ||
    (has(/(^|\/)app\.json$/) && /"expo"/.test(manifestText)) ||
    has(/(^|\/)pubspec\.yaml$/);
  if (mobile) types.push("mobile");

  const cli =
    pkgs.some((p) => p.json?.bin !== undefined) ||
    /\[project\.scripts\]/.test(manifestText) ||
    has(/(^|\/)cmd\//) ||
    dep(/^(clap|cobra|click|commander)$/);
  if (cli) types.push("cli");

  const pkgFramework = (p: { json: any }) =>
    Object.keys({ ...(p.json?.dependencies ?? {}), ...(p.json?.devDependencies ?? {}) }).some((n) => /^(react|next|vue|svelte|vite|astro|express|fastify|@nestjs\/core|hono)$/.test(n));
  const library =
    pkgs.some((p) => p.json && (p.json.main !== undefined || p.json.exports !== undefined) && !p.json.bin && !pkgFramework(p)) ||
    (has(/(^|\/)pyproject\.toml$/) || has(/(^|\/)setup\.py$/)) && !/\[project\.scripts\]/.test(manifestText) ||
    has(/(^|\/)Cargo\.toml$/) && /\[lib\]/.test(manifestText) ||
    has(/\.gemspec$/);
  if (library) types.push("library");

  const game =
    has(/(^|\/)ProjectSettings\/ProjectVersion\.txt$/) ||
    has(/(^|\/)project\.godot$/) ||
    has(/\.uproject$/) ||
    dep(/^(phaser|three|pixi\.js|pixi)$/);
  if (game) types.push("game");

  const data_ml =
    has(/\.ipynb$/) ||
    (has(/(^|\/)requirements\.txt$/) && /\b(torch|tensorflow|scikit-learn|sklearn|pandas)\b/i.test(manifestText)) ||
    has(/(^|\/)dvc\.yaml$/) ||
    /\bmlflow\b/i.test(manifestText) ||
    dep(/^(torch|tensorflow|sklearn|pandas|mlflow)$/);
  if (data_ml) types.push("data_ml");

  const ai =
    dep(/^(anthropic|openai|@anthropic-ai\/.*|langchain|ai)$/) ||
    has(/(^|\/)prompts\//) ||
    dep(/^@modelcontextprotocol\/sdk$/) ||
    has(/(^|\/)mcp\//);
  if (ai) types.push("ai");

  const hardware =
    dep(/^(dji|mavlink|ros|roslib|serialport|serialport|bluetooth|ble)$/i) ||
    /\b(mavlink|dji|roslib|bluetoothle|ble)\b/i.test(manifestText) ||
    (has(/(^|\/)requirements\.txt$/) && /\b(pymavlink|djitellopy|rclpy|pyserial|bleak)\b/i.test(manifestText));
  if (hardware) types.push("hardware");

  const monorepo =
    pkgs.some((p) => p.path === "package.json" && p.json?.workspaces !== undefined) ||
    has(/(^|\/)pnpm-workspace\.yaml$/) ||
    has(/(^|\/)turbo\.json$/) ||
    has(/(^|\/)nx\.json$/) ||
    pkgs.filter((p) => p.path !== "package.json").length >= 2 ||
    tree.filter((p) => /(^|\/)go\.mod$/.test(p)).length >= 2;
  if (monorepo) types.push("monorepo");

  const deploy =
    has(/(^|\/)Dockerfile$/) || has(/(^|\/)docker-compose\.ya?ml$/) || has(/\.tf$/) ||
    has(/(^|\/)\.github\/workflows\/(?!onplan\.yml$)/) || has(/(^|\/)coolify/) || has(/(^|\/)nixpacks\.toml$/) ||
    has(/(^|\/)fly\.toml$/) || has(/(^|\/)vercel\.json$/);
  if (deploy) types.push("deploy");

  return types;
}

function headingSection(agents: string, heading: string): string | undefined {
  const lines = agents.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^##\\s+${heading}\\s*$`, "i").test(l.trim()));
  if (start < 0) return undefined;
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join("\n");
}

function hasLine(sec: string | undefined, re: RegExp): boolean {
  return !!sec && sec.split(/\r?\n/).some((l) => re.test(l));
}

function cmdLine(sec: string | undefined, keyword: RegExp): boolean {
  return !!sec && sec.split(/\r?\n/).some((l) => keyword.test(l) && /`[^`]+`/.test(l));
}

function textLine(sec: string | undefined, keyword: RegExp): boolean {
  return !!sec && sec.split(/\r?\n/).some((l) => {
    const m = keyword.exec(l);
    return !!m && l.slice(m.index + m[0].length).replace(/[:\-–—\s*]+/g, "").length > 0;
  });
}

/** Build-type checks T-* from templates/agent-files/build-types.md (DEC-28). All are warn. */
export function buildTypeFindings(types: string[], input: AgentLintInput): AgentFinding[] {
  const out: AgentFinding[] = [];
  const add = (code: string, message: string) => out.push({ level: "warn", code, message, path: "AGENTS.md" });
  const agents = input.files["AGENTS.md"] ?? "";
  const files = input.files;
  const tree = input.tree;
  const all = [...new Set([...tree, ...Object.keys(files)])];
  const has = (re: RegExp) => all.some((p) => re.test(p));
  const spec = files["SPEC.md"] ?? "";
  const envExample = files[".env.example"] ?? "";
  const typeSet = new Set(types);

  if (typeSet.has("web")) {
    const s = headingSection(agents, "Front end");
    if (!cmdLine(s, /dev server/i) || !cmdLine(s, /production build/i)) add("T-WEB-1", "Under ## Front end, name the dev and production build commands in backticks.");
    if (!cmdLine(s, /UI check|visual check|end-to-end/i) && !hasLine(s, /no visual check/i)) add("T-WEB-2", "Under ## Front end, name the UI or end-to-end check (or state no visual check).");
    if (!textLine(s, /Accessibility/i)) add("T-WEB-3", "Under ## Front end, state the accessibility target.");
  }
  if (typeSet.has("api")) {
    const s = headingSection(agents, "Server");
    if (!cmdLine(s, /Start locally/i) || !hasLine(s, /health check/i)) add("T-API-1", "Under ## Server, name the start and health-check commands in backticks.");
    if (/\b(database|postgres|sqlite|mysql|mongo|pglite)\b/i.test(spec) && !(textLine(s, /Database/i) && cmdLine(s, /Database|Migrations/i))) add("T-API-2", "Under ## Server, name the database and migration commands in backticks.");
    if (/\b(endpoints?|api route|\/api\/)\b/i.test(spec) && !(textLine(s, /API contract/i) && hasLine(s, /API contract/i) && /`[^`]+`/.test(s ?? ""))) add("T-API-3", "Under ## Server, name the API contract file in backticks.");
    const envNames = new Set<string>();
    for (const [p, t] of Object.entries(files)) {
      if (!/\.(ts|tsx|js|mjs)$/.test(p) || /\.test\./.test(p)) continue;
      for (const m of t.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) envNames.add(m[1]);
    }
    const missing = [...envNames].filter((n) => !envExample.includes(`${n}=`) && !new RegExp(`^${n}=`, "m").test(envExample));
    if (envNames.size && missing.length) add("T-API-4", `List every env var the server reads in .env.example (missing: ${missing.join(", ")}).`);
  }
  if (typeSet.has("fullstack")) {
    const s = headingSection(agents, "Full stack");
    if (!cmdLine(s, /Run everything/i) && !hasLine(s, /two[- ]terminal/i)) add("T-FS-1", "Under ## Full stack, name one run-everything command or explicit two-terminal steps.");
  }
  if (typeSet.has("mobile")) {
    const s = headingSection(agents, "Mobile");
    if (!cmdLine(s, /^[-*\s]*Build\b/i) || !cmdLine(s, /emulator|simulator/i)) add("T-MOB-1", "Under ## Mobile, name the build and emulator/simulator commands in backticks.");
    if (!textLine(s, /Min SDK|Target SDK/i)) add("T-MOB-2", "Under ## Mobile, state the minimum and target versions.");
    if (/\b(camera|gps|bluetooth)\b/i.test(spec) && !/needs a real device/i.test(files["PROGRESS.md"] ?? "")) add("T-MOB-3", "Add a Needs a real device section to PROGRESS.md for the device features in SPEC.md.");
    if (has(/\.(keystore|jks|mobileprovision)$/) || has(/(^|\/)google-services\.json$/)) add("T-MOB-4", "Remove signing keys or google-services.json from the repo.");
  }
  if (typeSet.has("cli")) {
    const s = headingSection(agents, "CLI");
    if (!cmdLine(s, /Run from source/i) || !hasLine(s, /Run from source.*--help/i)) add("T-CLI-1", "Under ## CLI, name the run-from-source command with --help in backticks.");
    if (!textLine(s, /Exit codes/i)) add("T-CLI-2", "Under ## CLI, document the exit codes.");
  }
  if (typeSet.has("library")) {
    const s = headingSection(agents, "Library");
    if (!textLine(s, /Public API/i) || !hasLine(s, /Public API.*`[^`]+`/i)) add("T-LIB-1", "Under ## Library, state where the public API lives.");
    if (!textLine(s, /CHANGELOG|versioning/i)) add("T-LIB-2", "Under ## Library, state the versioning and CHANGELOG rule.");
    if (!textLine(s, /publish/i)) add("T-LIB-3", "Under ## Library, state that agents never publish.");
  }
  if (typeSet.has("game")) {
    const s = headingSection(agents, "Game");
    if (!textLine(s, /Engine/i) || !/Engine[^\n]*\d/i.test(s ?? "")) add("T-GAME-1", "Under ## Game, pin the engine and exact version.");
    if (!cmdLine(s, /Headless tests|Playtest checklist/i) && !hasLine(s, /Playtest checklist/i)) add("T-GAME-2", "Under ## Game, name the headless test command or a playtest checklist.");
    if (!/(Library\/|Builds\/|\.godot\/)/.test(files[".gitignore"] ?? "")) add("T-GAME-3", "Cover the engine build folders in .gitignore.");
  }
  if (typeSet.has("data_ml")) {
    const s = headingSection(agents, "Data and models");
    if (!(cmdLine(s, /Evaluation/i) && /\d/.test(s ?? ""))) add("T-ML-1", "Under ## Data and models, name the evaluation command and baseline number.");
    if (!(textLine(s, /Data lives/i) && /never commit/i.test(s ?? ""))) add("T-ML-2", "Under ## Data and models, say where data lives and never commit data or weights.");
    if (!textLine(s, /seed|Reproduce/i)) add("T-ML-3", "Under ## Data and models, add the seed or reproducibility note.");
  }
  if (typeSet.has("ai")) {
    const s = headingSection(agents, "AI features");
    if (!cmdLine(s, /Evals/i)) add("T-AI-1", "Under ## AI features, name the eval command in backticks.");
    if (!textLine(s, /fake|stand-in/i)) add("T-AI-2", "Under ## AI features, state that tests use a fake or stand-in model.");
    if (!/_?API_KEY\s*=/.test(envExample)) add("T-AI-3", "Add the API key variable to .env.example.");
    if (!textLine(s, /Model/i)) add("T-AI-4", "Under ## AI features, say where model ids are configured.");
  }
  if (typeSet.has("hardware")) {
    const s = headingSection(agents, "Hardware");
    if (!(textLine(s, /Simulator/i) && /`[^`]+`|fake/i.test(s ?? ""))) add("T-HW-1", "Under ## Hardware, name the simulator or fake.");
    if (!textLine(s, /Safety limits/i) || !/hook|CI/i.test(s ?? "") || !(has(/(^|\/)\.claude\/settings\.json$/) || has(/(^|\/)\.github\/workflows\//))) add("T-HW-2", "Enforce the protected safety file with a hook or CI and say so under ## Hardware.");
  }
  if (typeSet.has("monorepo")) {
    const s = headingSection(agents, "Workspace");
    if (!cmdLine(s, /Package manager/i) || !cmdLine(s, /Run one package's tests/i)) add("T-MONO-1", "Under ## Workspace, add the package manager and one-package test commands.");
    const nestedPkgs = all.filter((p) => /(^|\/)package\.json$/.test(p) && p !== "package.json" && !p.includes("node_modules"));
    for (const p of nestedPkgs) {
      const dir = p.slice(0, p.lastIndexOf("/"));
      if (!has(new RegExp(`^${dir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/AGENTS\\.md$`)) && !agents.includes(dir)) {
        add("T-MONO-2", `Add ${dir}/AGENTS.md or name ${dir} in the root AGENTS.md.`);
        break;
      }
    }
    if (files["CLAUDE.md"] !== undefined) {
      for (const p of all.filter((x) => /(^|\/)AGENTS\.md$/.test(x) && x !== "AGENTS.md")) {
        const dir = p.slice(0, p.lastIndexOf("/"));
        if (!isClaudeImport(files[`${dir}/CLAUDE.md`])) { add("T-MONO-3", `Add ${dir}/CLAUDE.md containing \`@AGENTS.md\`.`); break; }
      }
    }
    for (const p of all.filter((x) => /(^|\/)(AGENTS|CLAUDE)\.md$/.test(x))) {
      const dir = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      const total = all.filter((x) => /(^|\/)(AGENTS|CLAUDE)\.md$/.test(x) && (dir === "" || x.startsWith(dir + "/") || !x.includes("/"))).reduce((n, x) => n + Buffer.byteLength(files[x] ?? "", "utf8"), 0);
      if (total >= 32768) { add("T-MONO-4", "Keep the combined instruction files under 32 KiB on every path."); break; }
    }
  }
  if (typeSet.has("deploy")) {
    const s = headingSection(agents, "Deploy");
    if (!textLine(s, /Deploy target/i) || !hasLine(s, /branch/i)) add("T-OPS-1", "Under ## Deploy, state the deploy target and branch.");
    if (!hasLine(s, /person|never by an agent/i)) add("T-OPS-2", "Under ## Deploy, state that deploys and applies are done by a person, never an agent.");
    const envNames = new Set<string>();
    for (const [p, t] of Object.entries(files)) {
      if (/(^|\/)(Dockerfile|docker-compose\.ya?ml)$/.test(p) || /(^|\/)\.github\/workflows\//.test(p)) {
        for (const m of t.matchAll(/\$\{?([A-Z][A-Z0-9_]*)\}?/g)) envNames.add(m[1]);
      }
    }
    const missing = [...envNames].filter((n) => !new RegExp(`^${n}=`, "m").test(envExample));
    if (envNames.size && missing.length) add("T-OPS-3", `Add the deploy/CI env vars to .env.example (missing: ${missing.join(", ")}).`);
    if (!textLine(s, /Rollback/i)) add("T-OPS-4", "Under ## Deploy, add the rollback note.");
  }
  return out;
}
