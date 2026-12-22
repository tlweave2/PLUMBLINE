# Is this what you're building?

Read the summary and the examples. Nothing is drafted until you answer.

- Write ok to confirm, or write what's wrong in your own words; your words go into the plan as written.
- For an example, you can also write drop, or the correct result after "then".

Then run: npm run plan -- --apply --dir docs\workflow-test\tool-runs\real-sample\run-clean

## P1 Here's what you're building

**For:** Developers and writers who need a URL slug from a title at the command line or in a script.
**Problem it solves:** Turning arbitrary title text into a clean lowercase hyphenated URL slug without hand editing or a dependency.
**Main flows:**
1. Turn a title into a slug
2. Print the slug as JSON
3. Reject missing or empty input
**Not building:**
- Reading from stdin
- Choosing which words to drop (stop words)
- Transliterating non-Latin scripts
- A web page or server
**The 3 biggest assumptions:**
1. A slug lowercases the text, replaces each run of non-alphanumeric characters with one hyphen, and trims leading and trailing hyphens.
2. The argument order accepts the flags before or after the text, and --json goes to stdout with no other output.
3. Non-ASCII letters are treated as separators rather than transliterated, since the idea asks for no runtime dependencies.

Answer: ok

## E1 (normal) Turn a title into a slug

Given: slug "Hello, World!"
Then: stdout: hello-world\n, stderr: empty, exit code 0

Answer: ok

## E2 (edge) Turn a title into a slug

Given: slug "  Many   spaces -- and_symbols__here  "
Then: stdout: many-spaces-and-symbols-here\n, stderr: empty, exit code 0

Answer: ok

## E3 (edge) Turn a title into a slug

Given: slug "!!"
Then: stdout: \n (empty line), stderr: empty, exit code 0

Answer: ok

## E4 (normal) Print the slug as JSON

Given: slug --json "Hello, World!"
Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

Answer: ok

## E5 (normal) Print the slug as JSON

Given: slug "Hello, World!" --json
Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

Answer: ok

## E6 (edge) Print the slug as JSON

Given: slug --json "!!"
Then: stdout: {"slug":""}\n, stderr: empty, exit code 0

Answer: ok

## E7 (error) Reject missing or empty input

Given: slug
Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

Answer: ok

## E8 (error) Reject missing or empty input

Given: slug ""
Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

Answer: ok

## E9 (error) Reject missing or empty input

Given: slug --json
Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

Answer: ok
