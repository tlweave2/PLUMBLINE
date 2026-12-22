```json
{
  "playback": {
    "for_whom": "Developers and writers who need a URL slug from a title at the command line or in a script.",
    "problem": "Turning arbitrary title text into a clean lowercase hyphenated URL slug without hand editing or a dependency.",
    "flows": [
      "Turn a title into a slug",
      "Print the slug as JSON",
      "Reject missing or empty input"
    ],
    "out_of_scope": [
      "Reading from stdin",
      "Choosing which words to drop (stop words)",
      "Transliterating non-Latin scripts",
      "A web page or server"
    ],
    "assumptions": [
      "A slug lowercases the text, replaces each run of non-alphanumeric characters with one hyphen, and trims leading and trailing hyphens.",
      "The argument order accepts the flags before or after the text, and --json goes to stdout with no other output.",
      "Non-ASCII letters are treated as separators rather than transliterated, since the idea asks for no runtime dependencies."
    ]
  },
  "examples": [
    { "id": "E1", "flow": "Turn a title into a slug", "kind": "normal", "given": "slug \"Hello, World!\"", "then": "stdout: hello-world\\n, stderr: empty, exit code 0" },
    { "id": "E2", "flow": "Turn a title into a slug", "kind": "edge", "given": "slug \"  Many   spaces -- and_symbols__here  \"", "then": "stdout: many-spaces-and-symbols-here\\n, stderr: empty, exit code 0" },
    { "id": "E3", "flow": "Turn a title into a slug", "kind": "edge", "given": "slug \"!!\"", "then": "stdout: \\n (empty line), stderr: empty, exit code 0" },
    { "id": "E4", "flow": "Print the slug as JSON", "kind": "normal", "given": "slug --json \"Hello, World!\"", "then": "stdout: {\"slug\":\"hello-world\"}\\n, stderr: empty, exit code 0" },
    { "id": "E5", "flow": "Print the slug as JSON", "kind": "normal", "given": "slug \"Hello, World!\" --json", "then": "stdout: {\"slug\":\"hello-world\"}\\n, stderr: empty, exit code 0" },
    { "id": "E6", "flow": "Print the slug as JSON", "kind": "edge", "given": "slug --json \"!!\"", "then": "stdout: {\"slug\":\"\"}\\n, stderr: empty, exit code 0" },
    { "id": "E7", "flow": "Reject missing or empty input", "kind": "error", "given": "slug", "then": "stdout: empty, stderr: usage: slug TEXT\\n, exit code 2" },
    { "id": "E8", "flow": "Reject missing or empty input", "kind": "error", "given": "slug \"\"", "then": "stdout: empty, stderr: usage: slug TEXT\\n, exit code 2" },
    { "id": "E9", "flow": "Reject missing or empty input", "kind": "error", "given": "slug --json", "then": "stdout: empty, stderr: usage: slug TEXT\\n, exit code 2" }
  ]
}
```
