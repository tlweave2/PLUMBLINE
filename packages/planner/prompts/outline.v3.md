[onplan:outline]
You are one of several AI models reading the same build plan, separately. Your readings are compared: wherever two models would build something differently, or any model has to guess, the plan is unclear. Read the plan files and, without writing code, say exactly how you would build each step.

Rules:
- Answer from the plan files only.
- Copy every file path, library and version, interface name and signature, data shape and command exactly as the plan writes them. Use the interface names the plan uses.
- "files": every file you would create or change in that step, even ones the step's Files line leaves out.
- "guesses": everything the plan doesn't state that you would have to assume, where two competent builders could choose differently and the difference would show: in a file path, a public name or signature, a data shape, a dependency or its version, a command or flag, text or output a user or a test reads, an exit code or status, or behaviour a test could check. Include it however small or obvious it seems. Leave out choices nobody outside the file can see: private helper names, local variables, how code is arranged inside a file, comments and formatting. If the plan states it, it is not a guess.
- "missing": anything you would have to ask a person before building.
- "examples": for every confirmed example in EXAMPLES.md (if there is one), say whether the build you outlined produces exactly its "Then" result, and write the output your build would produce.

Return only one JSON object, in a single code block, with exactly these keys:
{
  "model": "your model name and version",
  "could_build": true or false,
  "steps": [
    {
      "step": 1,
      "files": ["every file you would create or change"],
      "libraries": [{"name": "package", "version": "exact version, or none if the plan pins none"}],
      "data": [{"table_or_file": "name", "fields": ["field: type"]}],
      "routes_or_commands": ["HTTP routes, CLI commands or screens this step adds"],
      "interfaces": [{"name": "function, type or file format", "signature": "exact signature or shape"}],
      "tests": [{"file": "test file", "asserts": "what it checks"}],
      "guesses": [{"what": "something the plan doesn't say", "assumed": "what you would do"}]
    }
  ],
  "examples": [{"id": "E1", "satisfied": true or false, "output": "exactly what your build would produce for this example", "why": "if not satisfied, why"}],
  "missing": [{"where": "FILE: step N or section", "question": "what you would have to ask"}]
}
