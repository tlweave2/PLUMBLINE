```json
{
  "model": "deepseek-chat (manual stand-in)",
  "could_build": true,
  "steps": [
    {
      "step": 1,
      "files": ["package.json", "package-lock.json", ".gitignore", "tsconfig.json", "src/slug.ts", "test/slug.test.ts"],
      "libraries": [{ "name": "typescript", "version": "5.7.2" }, { "name": "@types/node", "version": "22.10.2" }],
      "data": [],
      "routes_or_commands": [],
      "interfaces": [{ "name": "slugify", "signature": "slugify(text: string): string" }],
      "tests": [{ "file": "test/slug.test.ts", "asserts": "E1, E2, E3, E6" }],
      "guesses": []
    },
    {
      "step": 2,
      "files": ["src/cli.ts", "test/cli.test.ts", "package.json"],
      "libraries": [],
      "data": [{ "table_or_file": "SlugResult", "fields": ["slug: string"] }],
      "routes_or_commands": ["slug [--json] TEXT"],
      "interfaces": [{ "name": "run", "signature": "run(argv: string[]): Promise<number>" }],
      "tests": [{ "file": "test/cli.test.ts", "asserts": "E1, E4, E5, E7, E8, E9" }],
      "guesses": [
        { "what": "How an argument that starts with -- but is not --json (such as --help) is handled", "assumed": "Rejected as bad usage: prints usage: slug TEXT to stderr, exit 2" }
      ]
    }
  ],
  "examples": [
    { "id": "E1", "satisfied": true, "output": "hello-world\\n, exit 0" },
    { "id": "E2", "satisfied": true, "output": "many-spaces-and-symbols-here\\n, exit 0" },
    { "id": "E3", "satisfied": true, "output": "\\n, exit 0" },
    { "id": "E4", "satisfied": true, "output": "{\"slug\":\"hello-world\"}\\n, exit 0" },
    { "id": "E5", "satisfied": true, "output": "{\"slug\":\"hello-world\"}\\n, exit 0" },
    { "id": "E6", "satisfied": true, "output": "{\"slug\":\"\"}\\n, exit 0" },
    { "id": "E7", "satisfied": true, "output": "usage: slug TEXT\\n on stderr, exit 2" },
    { "id": "E8", "satisfied": true, "output": "usage: slug TEXT\\n on stderr, exit 2" },
    { "id": "E9", "satisfied": true, "output": "usage: slug TEXT\\n on stderr, exit 2" }
  ],
  "missing": []
}
```
