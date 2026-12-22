## Round 0
- C10: What is the command grammar: no subcommand, `linkwatch check`, or `linkwatch scan`? -> No subcommand
- C13: Is the report plain text only, or plain text with a JSON option? -> Plain text only
- C14: Which exit code does each outcome give, and does missing alt text alone fail CI? -> Only broken links fail CI
- C19: Which HTML elements count as links to check? -> Anchors and image sources
- C20: What counts as a broken link, and which HTTP methods are sent? -> HEAD, then GET on failure
- C21: What counts as missing alt text? -> Absent attribute only
- C24: In site mode, which pages are crawled, and are external links checked? -> Same host, any path
- C25: In file mode, are only the listed pages checked, or does linkwatch also crawl pages they link to? -> Listed pages only
- C26: Does linkwatch read robots.txt? -> Ignore robots.txt
- C29: What are the limits (timeout, retries, concurrency, max pages, max response size)? -> Balanced

## Round 1
- C3: Should the package carry a license and a README before a person publishes it to npm? -> MIT license and a short README
- C31: How does the report show an image whose src is present but empty or only whitespace? -> Add an empty-src line
- C36: For a page reached through a redirect, which URL identifies it in the report and is used as the base for its links? -> Final URL everywhere
- C39: In site mode, in what order are pages crawled, what counts toward maxPages, and so which pages are parsed when the limit is reached? -> Breadth-first by level, parallel, cut in sorted order
- C41: What happens when the start page is HTML with a 2xx status but larger than maxResponseBytes? -> Start page error, exit 2
- C52: For a network failure, does `network error: <error>` show fetch's message `fetch failed` or the underlying cause? -> Underlying cause
- C66: Should the build add a CI workflow for the project's own tests? -> No CI file

