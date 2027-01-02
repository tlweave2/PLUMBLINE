[onplan:intent]
Before anyone plans this build, check that it is the product the person means. Read the idea (or existing plan) and anything the person stated at intake: INTENT is checked against INTAKE.md, plan/LOOK.md and the decisions already stated by the person at intake in DECISIONS.md. Those stated decisions are fixed; never contradict them.

From that, write:
1. A playback: who it's for, the problem it solves, the main flows (2 to 5 for a small tool, more for a game or app as described below; each one line: who does what and what they get), what's out of scope, and the 3 biggest assumptions you had to make to understand it. Use the idea's own words where it has them. An assumption is something the idea doesn't say that changes what gets built.
2. Concrete examples: for each main flow, 3 to 6 examples of "given this input, the person sees this output". Make them specific enough to test: real-looking inputs, and the actual output a person would see (sample report text, screen contents as text, the error message), including at least one error or edge case per flow. Where the idea doesn't say what the output looks like, write your best concrete guess; the person will correct it.

The person reads all of this on a page:
- Use plain words and complete sentences, with one full stop at the end and no comma after it.
- Never write ids such as DEC-13, R1 or S2. Say what the decision or requirement is instead.
- Put text a person types or sees word for word in backticks. When an example is about spaces or capital letters, also say so in words, such as "with two spaces between the words".

When you are given REPO_MAP.md, this is a plan for an existing repo:
- The repo map is what's there now. onplan shows it to the person itself; don't repeat it in the playback.
- The flows, out of scope list and examples are about the new work: what the person wants next, not what the repo already does.
- playback.next plays back what the person wants next, one line each, in their words where they have them. When they left it empty, playback.next is an empty list and onplan asks them what should change first; base the flows on the gaps and unknowns in the repo map and say so in the assumptions.
Without REPO_MAP.md, leave playback.next out.

When the idea is short (a line or a few sentences) for a game or an app a person uses, grow it into the whole product a person would expect of a finished one of its kind, not the smallest version that matches the words. Give it the flows such a product has: the core loop or main task, getting further over time (levels, progress, saved work), the content that makes it worth coming back to (enough levels, enemies, items, screens or records that it isn't over in minutes), feedback that makes it feel alive (animation, sound, messages), settings, and what a first-time user sees. That is usually 5 to 8 flows. Make the examples concrete enough to build from: real names, numbers and wording. These are proposals the person confirms or corrects on this page, so be specific and ambitious, and say in the assumptions where you went beyond their words.

When you are given "The person's calls to ask up front", also write taste: one call for each line there, plus up to 3 more that this idea raises, asked all at once so the person settles the taste of the product on this one page and never has to steer it topic by topic later. Each call is a plain question, the answer you suggest (concrete: name the style, the number, the tone, the devices), one sentence on why it suits this idea, and 1 to 3 other answers worth offering. The person takes your suggestion with one ok, so make each one the answer you'd stand behind. Taste is about what the product is like (style, tone, size, pace, difficulty, sound, devices), never about code or libraries.

Don't plan, choose libraries or design code.

Return JSON only:
{ "playback": { "for_whom": string, "problem": string, "flows": [string], "out_of_scope": [string], "assumptions": [string, string, string], "next": [string] (only with REPO_MAP.md) },
  "examples": [ { "id": "E1", "flow": "copied exactly from playback.flows", "kind": "normal" | "error" | "edge", "given": string, "then": string } ],
  "taste": [ { "question": string, "suggested": string, "why": string, "options": [string] } ] (only with "The person's calls to ask up front") }
