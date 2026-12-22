## Round 0
- C5: Which pages count as part of the site, and is there a depth or page limit? -> Same host and path prefix
- C7: In file mode, does linkwatch only check the listed pages, or also crawl pages linked from them? -> Listed pages only
- C9: Are image addresses (`img` `src`) also checked for being broken, or only for alt text? -> Check images too
- C11: Are links to other sites checked? -> Check, never crawl
- C13: Does missing alt text alone fail the CI job? -> Alt text fails the job
- C14: What is the report's format, file name and location, and is it also printed? -> Markdown file and printed
- C15: What exit codes does linkwatch use, and how is CI use turned on? -> Always set codes, no flag
- C19: Does the crawl obey robots.txt? -> Obey for crawling

## Round 1
- C1: Which license and starting version does the linkwatch package use? -> MIT, 0.1.0
- C3: How does run learn the home page failed, which failures count, and where does <reason> come from? -> No response or 400+ is a start failure
- C6: Does linksChecked in the summary line count image URLs as well as links? -> Count links and images together
- C10: Is an href the URL class cannot resolve kept and reported as invalid URL, or dropped? -> Keep and report as invalid URL
- C11: How are img elements with no src, an empty src, a data: src or an unresolvable src handled? -> Keep every img for alt checks, link-check only http(s) src
- C12: How is robots.txt read, given fetchPage drops the body of any non-text/html response (DEC-16)? -> Opt-in body read for robots.txt
- C14: What happens when robots.txt disallows the home URL itself? -> Always check the home page
- C15: Does the report say when the crawl stopped at the 2000-page limit, and with what text? -> Add a notice line
- C16: In file mode, is a listed page that cannot be fetched or answers 400+ reported, and does it affect the exit code? -> Report it as broken, exit 1
- C18: Should pages already fetched by the crawl or file mode be requested again by checkLinks? -> Reuse the fetch result
- C43: Should a <base href> element change how links and image srcs are resolved? -> Honour base href

