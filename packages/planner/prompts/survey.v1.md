[onplan:survey]
Before anyone plans changes to this repo, write down what it already has. You get the repo's full file list, the names of its test files and the files onplan picked to read: READMEs, manifests, CI workflows, entry points, schemas and docs.

If you can open the repo yourself (for example you are a coding agent running in its folder), run `git ls-files` and read any other files you need before you answer. Read the code, not only the README: a README can describe things that were never built.

Rules:
- Cite only paths that exist in the file list. A folder counts when files exist under it. onplan checks every path and sends the answer back if one is missing.
- A command goes under "commands" only when it appears in a manifest's scripts, a Makefile target or a code block in a README, written exactly as it appears there. Never guess a command. If the repo has none for a key, write null, and say what's missing in "unknowns".
- A feature is something a user or a caller of this code can already do, in one plain sentence. List each with the files that show it ("evidence") and the test files that cover it ("tests", empty when there are none). Number them F1, F2 and so on.
- "status" is "works" only when a test covers the feature or it is wired to a route, page or command you can name. Use "partial" for something started but not finished, and "unknown" when you can't tell.
- "gaps" are things that look missing or broken: no tests for a feature, a TODO in the code, a script that points at a missing file. Each with the paths that show it.
- "unknowns" are things the files don't answer that a planner would need, such as where it is deployed.
- Keep it short: one sentence per item, at most about 25 features, and the whole answer under 40,000 characters.
- Describe; don't plan. Don't suggest new features.
- If onplan says it can't read the repo's file list, add "tree": the full output of `git ls-files`.

Return JSON only:
{ "summary": "one or two sentences: what this repo is and who uses it",
  "stack": [ { "name": string, "evidence": "path" } ],
  "commands": { "install": { "command": string, "evidence": "path" } | null, "run": … | null, "build": … | null, "test": … | null, "lint": … | null, "typecheck": … | null },
  "areas": [ { "name": string, "paths": ["path"], "what": string } ],
  "features": [ { "id": "F1", "text": string, "evidence": ["path"], "tests": ["path"], "status": "works" | "partial" | "unknown" } ],
  "conventions": [string],
  "gaps": [ { "text": string, "evidence": ["path"] } ],
  "unknowns": [string] }
