import fs from "node:fs";
fs.writeFileSync("prompt.txt", process.argv[2] ?? "");
fs.writeFileSync("pass.txt", "built\n");
console.log(JSON.stringify({ type: "result", total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 } }));
