# linkwatch spec

Last reviewed: 2026-12-19

## Purpose

Small city and nonprofit web teams must keep their sites working and accessible, and usually find broken links or images without alt text only after someone complains. linkwatch is a command-line tool that crawls a whole site from its home URL, or checks a list of URLs, and writes a report of broken links and images missing alt text that the team can act on, including in CI.

## Users and main flows
1. A web team member runs `linkwatch check URL` → gets a report of broken links and images missing alt text across the site.
2. A web team member runs `linkwatch check --file urls.txt` → gets the same report for just those pages.
3. A CI job runs linkwatch → the job fails when anything broken is found.

## Requirements
- **R1** Crawls every page on the same site as the starting URL and checks every link and image on each page — check: test against a local fixture site with known pages.
- **R2** Reports each broken link with the page it was found on and the status or error — check: fixture site with a 404 and an unreachable host.
- **R3** Reports each image with no alt attribute, with its page; `alt=""` is correct for decorative images and is not reported (DEC-04) — check: fixture page with three images: one without alt, one with alt="", one with text.
- **R4** Checks only the URLs in a file when `--file` is given — check: test with a file of two URLs.
- **R5** Prints a plain text report by default and JSON with `--json` — check: snapshot of both outputs for the fixture site.
- **R6** Exits so that CI fails when anything broken is found — check: run against the fixture site and read the exit code.

## Out of scope
- Fixing pages.
- A web dashboard.
- Pages rendered by JavaScript.
- Accessibility checks beyond alt text.

## Decisions
- **D1** (2026-12-19) TypeScript on Node 22 — because the person chose it.
- **D2** (2026-12-19) No new libraries beyond the framework without a written reason — because it was the default and the person kept it. The detailed choices are in DECISIONS.md.

## Tech stack
- Language and framework: TypeScript on Node 22.
- Data: none; it writes a report file.
- Hosting and deploy target: runs on the user's machine or in CI; published to npm by a person.
- Key libraries: node-html-parser (DEC-02); Node's built-in fetch.

## Interfaces
- `linkwatch check URL`
- `linkwatch check --file urls.txt`
- Output: plain text to standard output by default, `--json` for the JSON shape in DEC-17, `--out FILE` to write it to a file (DEC-16).
- Exit codes: 0 nothing found, 1 problems found, 2 bad usage, 3 linkwatch itself failed (DEC-15).

## Edge cases and failure modes
- A host that doesn't answer → broken with reason "timeout" (DEC-08).
- Redirects → followed as DEC-10 says.
- Links to other sites → checked once, never crawled (DEC-06). Same-site rule: DEC-05. robots.txt: DEC-07.

## Security and privacy
- No secrets are needed. It only makes GET requests to the URLs it finds.

## Open questions
- None yet.
