```json
{
  "previews": [
    { "example": "E1", "output": "$ slug \"Hello, World!\"\nhello-world" },
    { "example": "E2", "output": "$ slug \"  Many   spaces -- and_symbols__here  \"\nmany-spaces-and-symbols-here" },
    { "example": "E3", "output": "$ slug \"!!\"\n" },
    { "example": "E4", "output": "$ slug --json \"Hello, World!\"\n{\"slug\":\"hello-world\"}" },
    { "example": "E5", "output": "$ slug \"Hello, World!\" --json\n{\"slug\":\"hello-world\"}" },
    { "example": "E6", "output": "$ slug --json \"!!\"\n{\"slug\":\"\"}" },
    { "example": "E7", "output": "$ slug\nusage: slug TEXT\n(exit 2, stderr)" },
    { "example": "E8", "output": "$ slug \"\"\nusage: slug TEXT\n(exit 2, stderr)" },
    { "example": "E9", "output": "$ slug --json\nusage: slug TEXT\n(exit 2, stderr)" }
  ]
}
```
