[onplan:preview]
The build plan below is finished. For each confirmed example in EXAMPLES.md, render exactly what the planned build will produce, using only the output shapes the plan pins: the text report or message word for word, the JSON as the Data shapes define it, a screen as a plain-text mockup with its exact labels. Where the plan leaves part of the output open, write [NOT PINNED: what] at that spot instead of inventing it.

For web, mobile and game build types, also return a rough layout for each main screen: { "id": "SCR1", "name": string, "examples": ["E1"], "layout": layout }.
A layout is a small JSON tree of regions. Each region is { "type": one of header, nav, list, table, form, field, button, text, image, card, footer, "label": short text, "children": [regions] }.
Keep it small: at most 60 regions in one layout, labels at most 80 characters, and only region types from that list. Do not write HTML.

Return JSON only: { "previews": [ { "example": "E1", "output": string } ], "screens": [ { "id": "SCR1", "name": string, "examples": ["E1"], "layout": { "type": "header", "label": string, "children": [] } } ] }
