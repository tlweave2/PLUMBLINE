# Choices for round 1

Fill in every "Answer:" line, then run:

    npm run plan -- --apply --dir docs\workflow-test\tool-runs\real-sample\run-clean

- Person choices: write the option number, or your own decision in a sentence.
- A pre-filled "accept" takes the proposed decision. Write your own sentence instead to change it.
- "dismiss" means it isn't a real choice; the same guess won't come back.
- Nothing is decided until you run --apply. The tool never picks for you.


## C1 [person] How does the CLI handle an argument that starts with -- but is not --json, such as --help?

Steps: 2
Raised by:
- guess (claude-outline): What `slug --help` does, since --help is not in the grammar (assumed: Treats --help as TEXT and prints the slug `help`, exit 0)
- guess (deepseek): How an argument that starts with -- but is not --json (such as --help) is handled (assumed: Rejected as bad usage: prints usage: slug TEXT to stderr, exit 2)

1. **Reject as bad usage:** Any argument that starts with -- other than --json is bad usage: print usage: slug TEXT to stderr, print nothing to stdout, and exit 2. Changes: Unknown flags never silently become slugs; scripts get a clear error.
2. **Treat as text:** Every argument other than --json is TEXT, so slug --help prints the slug help and exits 0. Changes: Only --json is special; a title that begins with -- still works.

Recommended: 1. A flag-shaped argument is almost always a mistyped option, so rejecting it matches DEC-07's bad-usage rule.

Answer: 1
