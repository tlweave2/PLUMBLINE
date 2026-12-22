# r0-intent-claude

Paste everything between the two lines into a fresh chat with claude-sonnet-5-5. Save its whole answer as:
r0-intent-claude.answer.md (in this folder). Then run the same plan command again.

---

## Instructions

[onplan:intent]
Before anyone plans this build, check that it is the product the person means. From the idea (or the existing plan) below, write:

1. A playback: who it's for, the problem it solves, the main flows (2 to 5, each one line: who does what and what they get), what's out of scope, and the 3 biggest assumptions you had to make to understand it. Use the idea's own words where it has them. An assumption is something the idea doesn't say that changes what gets built.
2. Concrete examples: for each main flow, 3 to 6 examples of "given this input, the person sees this output". Make them specific enough to test: real-looking inputs, and the actual output a person would see (sample report text, screen contents as text, the error message), including at least one error or edge case per flow. Where the idea doesn't say what the output looks like, write your best concrete guess; the person will correct it.

Don't plan, choose libraries or design code.

Return JSON only:
{ "playback": { "for_whom": string, "problem": string, "flows": [string], "out_of_scope": [string], "assumptions": [string, string, string] },
  "examples": [ { "id": "E1", "flow": "copied exactly from playback.flows", "kind": "normal" | "error" | "edge", "given": string, "then": string } ] }


## Input

## The idea, sentence by sentence
S1: # Slug A command-line tool that turns a title into a URL slug.
S2: Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0.
S3: With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2.
S4: With `--json` it prints {"slug":"hello-world"} to stdout.
S5: It must run on Node 22 with no runtime dependencies.

---
