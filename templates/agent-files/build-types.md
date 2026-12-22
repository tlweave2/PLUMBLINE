# Extra sections by build type

The base templates fit any project. Add the block for each type that applies (a full-stack app takes both Web front end and Backend API).
Neither company publishes per-type templates, so this file is **our addition**, built on their shared rule: write down the commands, setup and checks an agent can't work out on its own [A2][O3]. The monorepo section is the exception and follows their nested-file guidance [A1][O1][O2].

Each type lists: what to add to AGENTS.md, what to add to SPEC.md, how Plumbline can detect the type, and what the checklist then requires (check ids refer to CHECKLIST.md).

---

## Web front end (React, Next.js, Vue, Svelte, static sites)
**Detect:** `package.json` with react / next / vue / svelte / vite / astro; `index.html`; `app/` or `pages/`.
**AGENTS.md add:**
```md
## Front end
- Dev server: `<cmd>` → http://localhost:<port>
- Production build: `<cmd>` (must pass before a step is done)
- UI check: open <page> and confirm <what>; screenshots go in <path> (or "no visual check").
- Styling: <Tailwind / CSS modules / ...>. Components live in `<path>`. Don't add a second UI library.
- Accessibility: <target, e.g. WCAG 2.1 AA>; run `<cmd>` if there's a checker.
- Browsers / devices to support: <list>
```
**SPEC.md add:** pages or screens list, design source (Figma link or "none"), accessibility target, supported browsers.
**Checklist requires:** T-WEB-1 dev and build commands present; T-WEB-2 a visual or end-to-end check is named, or "no visual check" is stated on purpose; T-WEB-3 accessibility target stated.

## Backend API / server
**Detect:** express / fastify / nest / hono, Django / Flask / FastAPI, Go `net/http`, Spring, Rails; `Dockerfile` with a port; `openapi.yaml`.
**AGENTS.md add:**
```md
## Server
- Start locally: `<cmd>` (port <n>). Health check: `curl localhost:<n>/health`
- Database: <engine>. Start it with `<cmd>`. Migrations: create `<cmd>`, apply `<cmd>`. Never edit an applied migration.
- Seed / test data: `<cmd>`
- API contract lives in `<openapi.yaml / schema path>`; update it with every endpoint change.
- Integration tests need: <env vars / running services>
- Auth: <how requests are authenticated>; never log tokens or personal data.
```
**SPEC.md add:** endpoint list or contract file, data model, auth model, rate limits, error format.
**Checklist requires:** T-API-1 start and health-check commands; T-API-2 migration commands if a database is used; T-API-3 contract file exists if SPEC lists endpoints; T-API-4 every env var the server reads is in `.env.example`.

## Full-stack app
Use **Web front end** + **Backend API**, plus:
```md
## Full stack
- Run everything: `<one cmd, e.g. docker compose up or npm run dev>`
- Which side owns validation: <client, server, both>. Shared types live in `<path>`.
```
**Checklist requires:** T-FS-1 a single "run everything" command or explicit two-terminal steps.

## Mobile (native Android / iOS, React Native, Capacitor, Flutter)
**Detect:** `build.gradle(.kts)` with `com.android.application`; `*.xcodeproj` / `Podfile`; `capacitor.config.*`; `app.json` (Expo); `pubspec.yaml`.
**AGENTS.md add:**
```md
## Mobile
- Build: `<cmd>` (debug) / `<cmd>` (release). Min SDK / iOS version: <n>. Target SDK: <n>.
- Run on emulator/simulator: `<cmd>`, device profile <name>.
- Install on a real device: `<cmd>` — asks the person first; agents never sideload without a yes.
- Logs: `<adb logcat -s Tag / xcrun simctl ...>`
- Signing keys and store credentials are never in the repo or in agent context.
- Anything that needs a real device, camera, GPS or store review ends with a checklist for a person.
- (Capacitor) After web changes: `npx cap sync <platform>`.
```
**SPEC.md add:** platforms and minimum versions, device features used (camera, GPS, Bluetooth), store or sideload distribution, offline behavior.
**Checklist requires:** T-MOB-1 build + emulator commands; T-MOB-2 min/target versions stated; T-MOB-3 a "needs a real device" section in PROGRESS.md when SPEC lists device features; T-MOB-4 no keystore, `google-services.json` with secrets, or provisioning profile committed.

## CLI tool
**Detect:** `bin` in `package.json`; `[project.scripts]` in `pyproject.toml`; `cmd/` in Go; `clap` / `cobra` / `click` / `commander`.
**AGENTS.md add:**
```md
## CLI
- Run from source: `<cmd> --help`
- Install locally: `<cmd>`
- Golden-output tests: `<cmd>`; update fixtures with `<cmd>` only when the change is intended.
- Exit codes: 0 ok, <n> <meaning>. Output that scripts parse (JSON mode) must not change shape without a version bump.
- Supported OSes / shells: <list>
```
**SPEC.md add:** command list with flags, exit codes, config file locations, output formats.
**Checklist requires:** T-CLI-1 run-from-source and `--help` commands; T-CLI-2 exit codes documented.

## Library / package
**Detect:** `package.json` with `main`/`exports` and no app framework; `pyproject.toml` / `setup.py` without an app entry; `Cargo.toml` `[lib]`; `*.gemspec`.
**AGENTS.md add:**
```md
## Library
- Public API lives in `<path>`; anything else is internal.
- Breaking changes need a major version bump and a CHANGELOG entry.
- Build the package: `<cmd>`. Check the packed contents: `<cmd, e.g. npm pack --dry-run>`
- Publishing is done by a person or CI only, never by an agent.
- Supported runtimes: <versions>. Test matrix: `<cmd>`
```
**SPEC.md add:** public API surface, versioning policy, supported runtimes.
**Checklist requires:** T-LIB-1 public API location stated; T-LIB-2 versioning/CHANGELOG rule; T-LIB-3 "agents don't publish" rule.

## Game (Unity, Godot, Unreal, web games)
**Detect:** `ProjectSettings/ProjectVersion.txt` (Unity); `project.godot`; `*.uproject`; phaser / three / pixi in `package.json`.
**AGENTS.md add:**
```md
## Game
- Engine and exact version: <Unity 6000.x / Godot 4.x>. Don't upgrade it.
- Open/run: <how>. Headless tests: `<cmd, e.g. Unity -batchmode -runTests>`
- Scenes, prefabs and binary assets: <which ones an agent may edit; prefer code changes over scene edits>.
- Large assets use Git LFS; don't commit build output (`Library/`, `Builds/`, `.godot/`).
- Playtest checklist for a person after each step: <what to try>.
- Target frame rate / platforms: <n fps on ...>
```
**SPEC.md add:** core loop, controls, target platforms and performance, art/audio sources and licenses.
**Checklist requires:** T-GAME-1 engine version pinned; T-GAME-2 headless test or playtest checklist; T-GAME-3 `.gitignore` covers engine build folders.

## Data / ML (training, notebooks, pipelines)
**Detect:** `*.ipynb`; `requirements.txt` with torch / tensorflow / sklearn / pandas; `dvc.yaml`; `mlflow`.
**AGENTS.md add:**
```md
## Data and models
- Environment: `<conda / uv / venv cmd>`; GPU needed? <yes/no>
- Data lives in `<path or bucket>`; never commit raw data or model weights. Get a small sample with `<cmd>`.
- Reproduce a run: `<cmd>` with seed <n>. Results go in `<path>`.
- Evaluation: `<cmd>`; a change counts only if <metric> on <dataset> is >= <baseline>.
- Notebooks are for exploration; shared code goes in `<src path>`.
- Personal or sensitive data: <rules>
```
**SPEC.md add:** datasets and their licenses, metrics and baseline, compute budget, privacy limits.
**Checklist requires:** T-ML-1 eval command and baseline number; T-ML-2 data location and "don't commit data/weights"; T-ML-3 seed or reproducibility note.

## AI agent / LLM app
**Detect:** `anthropic`, `openai`, `@anthropic-ai/*`, `langchain`, `ai` (Vercel) packages; `prompts/` folder; MCP server code.
**AGENTS.md add:**
```md
## AI features
- Model ids are set in `<config path>`, never hard-coded elsewhere.
- Prompts live in `<path>`; change them only with an eval run.
- Evals: `<cmd>` (uses a stand-in model by default; real model needs `<API_KEY_VAR>`).
- Tests never call a paid API; use the fake client in `<path>`.
- Tool calls that change the world (send, pay, delete) need a confirmation step in the app.
- Never log API keys, full prompts with user data, or model outputs containing personal data.
- Cost limit per run: <...>
```
**SPEC.md add:** what the model does and doesn't decide, tools it can call, eval set and pass bar, cost budget, safety limits.
**Checklist requires:** T-AI-1 eval command; T-AI-2 tests use a fake/stand-in model; T-AI-3 API key var in `.env.example`; T-AI-4 model ids in one config place.

## Hardware / device control (drones, robots, IoT)
**Detect:** DJI / MAVLink / ROS / serial / BLE libraries; SPEC mentions a physical device.
**AGENTS.md add:**
```md
## Hardware
- Agents never run code against the real device. Simulator: `<how>`.
- Safety limits live in `<file>`; agents don't edit it (enforced by a hook or CI).
- Every step that touches the device ends with a checklist for a person.
```
**Checklist requires:** T-HW-1 simulator or fake named; T-HW-2 protected safety file is enforced by a hook or CI, not just prose [A2].

## Monorepo (several apps or packages)
**Detect:** `workspaces` in `package.json`; `pnpm-workspace.yaml`; `turbo.json`; `nx.json`; several `package.json` / `go.mod` below root.
**What the guidance says:** put an `AGENTS.md` in each package; the closest one wins [O1][O2]. Claude loads nested `CLAUDE.md` when it works in that folder, after the root file [A1]. Codex caps all loaded files at 32 KiB combined [O2].
**Layout:**
```
AGENTS.md            # repo-wide: install, workspace commands, shared rules
CLAUDE.md            # @AGENTS.md
apps/web/AGENTS.md   # that app's commands and rules
apps/web/CLAUDE.md   # @AGENTS.md
packages/core/AGENTS.md
packages/core/CLAUDE.md
```
**Root AGENTS.md add:**
```md
## Workspace
- Package manager: <pnpm/npm/yarn>. Run one package's tests: `<cmd --filter name>`
- Package map: `<path>` — <one line each>
- Cross-package changes: <rule, e.g. change the shared package first, then its users>
```
**Checklist requires:** T-MONO-1 root file has workspace commands; T-MONO-2 each app/package with its own build has its own AGENTS.md (or the root file covers it by name); T-MONO-3 every nested AGENTS.md has a sibling CLAUDE.md with `@AGENTS.md` (once the root has a CLAUDE.md, Claude stops reading AGENTS.md files on its own [A1]); T-MONO-4 combined instruction size under 32 KiB on every path [O2].

## Infra / deploy (Docker, Compose, Coolify, Terraform, CI)
**Detect:** `Dockerfile`, `docker-compose.yml`, `*.tf`, `.github/workflows/`, `coolify` / `nixpacks.toml`, `fly.toml`, `vercel.json`.
**AGENTS.md add:**
```md
## Deploy
- Build the image: `<cmd>`. Run it locally: `<cmd>`
- Deploy target: <Coolify on VPS / Vercel / Fly / ...>; it deploys from branch `<branch>`.
- Deploys, production database changes and DNS changes are done by a person, never by an agent.
- Production env vars are set in <where>; `.env.example` lists every one.
- Infra changes: `<terraform plan>` only; a person runs apply.
- Rollback: <how>
```
**SPEC.md add:** environments (local, staging, prod), deploy branch, health check, backups.
**Checklist requires:** T-OPS-1 deploy branch and target stated; T-OPS-2 "agents don't deploy/apply" rule; T-OPS-3 env vars in the Dockerfile/compose/CI appear in `.env.example`; T-OPS-4 rollback note.
