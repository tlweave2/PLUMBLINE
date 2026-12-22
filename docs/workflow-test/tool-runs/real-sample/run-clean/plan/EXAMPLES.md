# Examples

Confirmed by the person. Each one is an acceptance test: some step's Tests line names its E-number, and the build is not done until it passes.

## E1 (normal) Turn a title into a slug
- Given: slug "Hello, World!"
- Then: stdout: hello-world\n, stderr: empty, exit code 0

## E2 (edge) Turn a title into a slug
- Given: slug "  Many   spaces -- and_symbols__here  "
- Then: stdout: many-spaces-and-symbols-here\n, stderr: empty, exit code 0

## E3 (edge) Turn a title into a slug
- Given: slug "!!"
- Then: stdout: \n (empty line), stderr: empty, exit code 0

## E4 (normal) Print the slug as JSON
- Given: slug --json "Hello, World!"
- Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

## E5 (normal) Print the slug as JSON
- Given: slug "Hello, World!" --json
- Then: stdout: {"slug":"hello-world"}\n, stderr: empty, exit code 0

## E6 (edge) Print the slug as JSON
- Given: slug --json "!!"
- Then: stdout: {"slug":""}\n, stderr: empty, exit code 0

## E7 (error) Reject missing or empty input
- Given: slug
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

## E8 (error) Reject missing or empty input
- Given: slug ""
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2

## E9 (error) Reject missing or empty input
- Given: slug --json
- Then: stdout: empty, stderr: usage: slug TEXT\n, exit code 2
