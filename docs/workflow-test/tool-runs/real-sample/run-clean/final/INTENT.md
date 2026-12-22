# Intent

Confirmed by the person on 2026-12-22. Every requirement, decision and step traces to a sentence of the idea (S-numbers), a confirmed example (E-numbers) or a decision (DEC-numbers).

## Summary
- For: Developers and writers who need a URL slug from a title at the command line or in a script.
- Problem: Turning arbitrary title text into a clean lowercase hyphenated URL slug without hand editing or a dependency.
- Flow 1: Turn a title into a slug
- Flow 2: Print the slug as JSON
- Flow 3: Reject missing or empty input
- Not building: Reading from stdin
- Not building: Choosing which words to drop (stop words)
- Not building: Transliterating non-Latin scripts
- Not building: A web page or server
- Assumption: A slug lowercases the text, replaces each run of non-alphanumeric characters with one hyphen, and trims leading and trailing hyphens.
- Assumption: The argument order accepts the flags before or after the text, and --json goes to stdout with no other output.
- Assumption: Non-ASCII letters are treated as separators rather than transliterated, since the idea asks for no runtime dependencies.

## The idea, sentence by sentence

- S1: # Slug A command-line tool that turns a title into a URL slug.
- S2: Running `slug "Hello, World!"` prints `hello-world` to stdout and exits 0.
- S3: With no argument or an empty string it prints `usage: slug TEXT` to stderr and exits 2.
- S4: With `--json` it prints {"slug":"hello-world"} to stdout.
- S5: It must run on Node 22 with no runtime dependencies.
