import fs from "node:fs";
fs.writeFileSync("pass.txt", "built\n");
console.log(JSON.stringify({ type: "result", total_cost_usd: 0.0123, usage: { input_tokens: 100, output_tokens: 20 } }));
