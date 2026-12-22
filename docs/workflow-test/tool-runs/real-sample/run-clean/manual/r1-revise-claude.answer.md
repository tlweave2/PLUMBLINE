```json
{
  "patches": [
    {
      "file": "SPEC.md",
      "find": "A missing argument, an empty string, only `--json`, or more than one text argument prints",
      "replace": "A missing argument, an empty string, only `--json`, an argument starting with `--` other than `--json`, or more than one text argument prints"
    },
    {
      "file": "SPEC.md",
      "find": "(E7, E8, E9, S3).",
      "replace": "(E7, E8, E9, S3, DEC-11)."
    },
    {
      "file": "BUILD_STEPS.md",
      "find": "- **Decisions:** DEC-03, DEC-04, DEC-05, DEC-06, DEC-07, DEC-08",
      "replace": "- **Decisions:** DEC-03, DEC-04, DEC-05, DEC-06, DEC-07, DEC-08, DEC-11"
    },
    {
      "file": "BUILD_STEPS.md",
      "find": "Implement `run` in `src/cli.ts` to parse `--json` anywhere in `argv`, take the single remaining argument as `TEXT`, call `slugify`",
      "replace": "Implement `run` in `src/cli.ts` to parse `--json` anywhere in `argv`, reject any other argument starting with `--` with the usage error and exit 2, take the single remaining argument as `TEXT`, call `slugify`"
    }
  ],
  "changes": [
    { "where": "SPEC.md: Requirements R3", "decision": "DEC-11", "what": "Unknown -- flags are bad usage." },
    { "where": "BUILD_STEPS.md: step 2", "decision": "DEC-11", "what": "Added DEC-11 to Decisions and Do." }
  ]
}
```
