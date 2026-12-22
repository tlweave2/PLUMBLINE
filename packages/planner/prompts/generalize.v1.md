[onplan:generalize]
Below are guesses and questions that AI models raised while outlining one project's plan, and the gap catalog: general questions every plan must answer. Turn the raised items into general questions that would have prevented them in any project of the same kind, and return only questions the catalog doesn't already ask in other words.

Rules:
- Write each question so it applies to any project: no project names, file names or product words.
- type: "common", or the build type it applies to (one of the catalog's type keys).
- id: short snake_case, unique.
- why: one line naming the kind of gap it prevents.
- Return an empty list if the catalog already covers everything.

Return JSON only: { "additions": [ { "type": string, "id": string, "question": string, "why": string } ] }
