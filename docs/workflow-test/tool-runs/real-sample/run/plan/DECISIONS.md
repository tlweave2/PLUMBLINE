# Slug build decisions

Last reviewed: 2026-12-21

If a step needs a choice that isn't here, the agent doesn't make it: it marks the step blocked in PROGRESS.md with the question.

## Open questions (answer before the run)

None.

## Cross-cutting

- **DEC-01** Node 22, ESM (`"type": "module"`), TypeScript with `target` ES2022, `module` NodeNext, `moduleResolution` NodeNext, `rootDir` `.`, `outDir` `dist`, and `strict` true. Why: one build emits both `dist/src/cli.js` and `dist/test/*.test.js`.
- **DEC-02** `slugify(text)` lowercases ASCII letters, replaces every run of one or more characters outside `[a-z0-9]` with a single `-`, then removes leading and trailing `-`. Why: matches E1 to E3 and E6 with no dependencies.
- **DEC-03** The CLI grammar is `slug [--json] TEXT`: every `--json` argument is removed from `argv`, the remaining arguments must be exactly one non-empty string, and `--json` is accepted before or after `TEXT`. Why: S2 to S4 and E5.
- **DEC-04** Output: text mode writes `<slug>\n` to stdout; JSON mode writes `JSON.stringify({ slug }) + "\n"` to stdout; a usage error writes `usage: slug TEXT\n` to stderr and nothing to stdout. Exit code 0 on success, 2 on bad usage. Why: S2 to S4 and E1 to E9.
- **DEC-05** Tests use `node:test` and `node:assert/strict` in `test/*.test.ts`; `npm test` is `npm run build && node --test dist/test`. Why: Node 22 built-ins and the directory argument work on every shell.
- **DEC-06** Tests spawn the built CLI with `process.execPath` and `child_process.execFileSync`; there is no network and no fixture server. Why: pure function and local child process only.
- **DEC-07** No argument, an empty string, only `--json`, or more than one text argument each print the usage error and exit 2. Why: S3 and E7 to E9.
- **DEC-08** `package.json` version is `0.1.0`; there is no `--version` flag. Why: the idea asks for no version output.
- **DEC-09** `dependencies` is empty; `devDependencies` pins `typescript` at `5.7.2` and `@types/node` at `22.10.2` exactly, with `package-lock.json` committed and `npm ci` as the install command. Why: S5 and Q8 defaults.
- **DEC-10** Any character outside ASCII `[a-z0-9]` after lowercasing is a separator; non-ASCII letters are not transliterated. Why: no dependencies and the confirmed assumptions.

## Decided in round 1 (2026-12-22)

- **DEC-11** Any argument that starts with -- other than --json is bad usage: print usage: slug TEXT to stderr, print nothing to stdout, and exit 2. Why: The person picked "Reject as bad usage" (the recommended option). Unknown flags never silently become slugs; scripts get a clear error. Steps: 2.
