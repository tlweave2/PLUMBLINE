# linkwatch build decisions

Last reviewed: 2026-12-19

If a step needs a choice that isn't here, the agent doesn't make it: it marks the step blocked in PROGRESS.md with the question.

## Open questions (answer before the run)

None.

## Decisions

- **DEC-01** Build and run commands: npm run build runs tsc to dist; the bin is dist/cli.js; npm test runs build then node --test dist/test. Why: Plain TypeScript setup with node:test.
- **DEC-02** Which HTML parser extracts links and images? node-html-parser. Why: City sites often have broken HTML; a lenient small parser fits and the default asks for a written reason, which this is.
- **DEC-03** HTTP client: Node 22's built-in fetch with AbortSignal.timeout. Why: No dependency.
- **DEC-04** Is an image with alt="" a problem? Only a missing alt attribute is a problem; alt="" is fine. Why: WCAG treats alt="" as correct for decorative images, so R3 as drafted would report correct markup.
- **DEC-05** What counts as the same site when crawling? Same host, ignoring a leading www.. Why: City sites mix www and bare links; subdomains are often separate systems.
- **DEC-06** Are links to other sites checked? Checked with one request each, never crawled. Why: Dead outbound links are among the most common complaints.
- **DEC-07** Does linkwatch obey robots.txt? Yes, skip disallowed pages and list them as skipped. Why: Polite by default; a team checking its own site can allow itself.
- **DEC-08** Request timeout: 10 seconds per request; a timeout counts as broken with reason "timeout". Why: Common, safe value.
- **DEC-09** How many requests at once: 4 at once per host. Why: Gentle on small city servers.
- **DEC-10** Redirects: Follow up to 5 redirects; the link is ok if the final answer is 2xx; more than 5 is broken with reason "too many redirects". Why: Standard browser-like behavior.
- **DEC-11** Which answers count as broken: Any 4xx or 5xx status, a network error or a timeout. 429 is retried once after 5 seconds before counting. Why: Matches what a visitor sees.
- **DEC-12** HTTP method: HEAD first; if the server answers 405 or 501, retry with GET. Why: Cheap, with a fallback for servers that refuse HEAD.
- **DEC-13** User-Agent: linkwatch/VERSION (+https://www.npmjs.com/package/linkwatch) Why: Lets site owners see who is calling.
- **DEC-14** Page limit: Stop after 1000 pages, change with --max-pages N, and say in the report that the limit was hit. Why: Prevents endless crawls on calendar pages.
- **DEC-15** Which exit code means broken links or missing alt text were found? 1 = problems found, 2 = bad usage, 3 = linkwatch itself failed. Why: Flow 3 needs CI to fail on problems, and a crash shouldn't look like a broken link.
- **DEC-16** Where does the report go? Standard output, plus --out FILE to write it to a file. Why: Covers both intake answers.
- **DEC-17** JSON report shape: {"startUrl":string,"pagesChecked":number,"brokenLinks":[{"page":string,"link":string,"status":number|null,"reason":string}],"missingAlt":[{"page":string,"src":string}],"skipped":[{"url":string,"reason":string}],"limitHit":boolean} Why: Everything the text report says, in one object.
- **DEC-18** Text report layout: A summary line, then a 'Broken links' section grouped by page, then a 'Missing alt text' section grouped by page, then 'Skipped'. Why: Grouped by page is how a team fixes things.
- **DEC-19** Fixture site for tests: A node:http server in test/fixtures/server.ts serving files from test/fixtures/site on a random port, plus routes for a 404, a redirect chain and a never-answering URL. Why: No network in tests.
