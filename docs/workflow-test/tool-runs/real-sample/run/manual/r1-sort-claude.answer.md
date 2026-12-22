```json
{
  "choices": [
    {
      "item_ids": ["I1", "I2"],
      "question": "How does the CLI handle an argument that starts with -- but is not --json, such as --help?",
      "steps": [2],
      "kind": "person",
      "options": [
        {
          "label": "Reject as bad usage",
          "decision": "Any argument that starts with -- other than --json is bad usage: print usage: slug TEXT to stderr, print nothing to stdout, and exit 2.",
          "changes": "Unknown flags never silently become slugs; scripts get a clear error."
        },
        {
          "label": "Treat as text",
          "decision": "Every argument other than --json is TEXT, so slug --help prints the slug help and exits 0.",
          "changes": "Only --json is special; a title that begins with -- still works."
        }
      ],
      "recommended": 0,
      "reason": "A flag-shaped argument is almost always a mistyped option, so rejecting it matches DEC-07's bad-usage rule."
    }
  ]
}
```
