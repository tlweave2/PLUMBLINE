#!/usr/bin/env bash
# Follows the README quick start in a clean clone and a clean project, as a stranger would, and times it.
set -euo pipefail
SRC="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
START=$(date +%s)
# copy the working tree (without build output) so uncommitted changes are tested too
mkdir "$W/plumbline"
tar -C "$SRC" --exclude=node_modules --exclude=dist --exclude=.next --exclude=.git --exclude=.plumbline -cf - . | tar -C "$W/plumbline" -xf -
(cd "$W/plumbline" && npm install --no-audit --no-fund >/dev/null 2>&1 && npm run build >/dev/null 2>&1)
mkdir "$W/project" && cd "$W/project"
CLI="node $W/plumbline/packages/mcp/dist/src/cli.js"
$CLI init "Stranger project"
$CLI doctor
$CLI status
node --input-type=module -e '
import { Client } from "'"$W"'/plumbline/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js";
import { StdioClientTransport } from "'"$W"'/plumbline/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js";
const c = new Client({name:"stranger",version:"0"});
await c.connect(new StdioClientTransport({command:"node",args:["'"$W"'/plumbline/packages/mcp/dist/src/cli.js"]}));
console.log((await c.listTools()).tools.map(t=>t.name).join(","));
console.log((await c.callTool({name:"log_change",arguments:{summary:"stranger smoke test"}})).content[0].text);
await c.close();'
grep -c "stranger smoke test" BUILD.md
echo "stranger setup finished in $(( $(date +%s) - START ))s"
