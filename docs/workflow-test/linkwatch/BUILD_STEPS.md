# Build steps

Spec: SPEC.md. Decisions: DECISIONS.md. Status: PROGRESS.md. Work one step at a time.

## Step 1: Project skeleton and CLI parsing
- **Goal:** `linkwatch check URL` and `linkwatch check --file urls.txt` parse and print usage on bad input.
- **Covers:** R4, R6
- **Decisions:** DEC-01
- **Files:** `package.json`, `tsconfig.json`, `src/cli.ts`, `test/cli.test.ts`
- **Do:** set up a TypeScript package with a `linkwatch` bin and parse the two forms of the `check` command. Bad usage exits 2.
- **Check:** `npm test` → cli tests pass
- **Tests:** `test/cli.test.ts`
- **Safe to repeat:** yes
- **Needs a person:** none

## Step 2: Fetch and parse one page
- **Goal:** given a URL, get its links and images with their alt text.
- **Covers:** R1, R3
- **Decisions:** DEC-02, DEC-03, DEC-04, DEC-19
- **Files:** `src/page.ts`, `test/page.test.ts`, `test/fixtures/site/`
- **Do:** fetch a page and extract every link and image, exactly as the decisions listed say.
- **Check:** `npm test` → page tests pass against the fixture site
- **Tests:** `test/page.test.ts`
- **Safe to repeat:** yes
- **Needs a person:** none

## Step 3: Crawl the site and check links
- **Goal:** every same-site page is visited once and every link is checked.
- **Covers:** R1, R2
- **Decisions:** DEC-03, DEC-05, DEC-06, DEC-07, DEC-08, DEC-09, DEC-10, DEC-11, DEC-12, DEC-13, DEC-14, DEC-19
- **Files:** `src/crawl.ts`, `test/crawl.test.ts`
- **Do:** crawl from the start URL and check each link, exactly as the decisions listed say.
- **Check:** `npm test` → crawl tests pass, including a 404 and an unreachable host
- **Tests:** `test/crawl.test.ts`
- **Safe to repeat:** yes
- **Needs a person:** none

## Step 4: Report and exit code
- **Goal:** the text and JSON reports and the exit code.
- **Covers:** R2, R3, R5, R6
- **Decisions:** DEC-04, DEC-15, DEC-16, DEC-17, DEC-18, DEC-19
- **Files:** `src/report.ts`, `test/report.test.ts`
- **Do:** print the report and exit, exactly as the decisions listed say.
- **Check:** `npm test` → report tests pass
- **Tests:** `test/report.test.ts`
- **Safe to repeat:** yes
- **Needs a person:** none
