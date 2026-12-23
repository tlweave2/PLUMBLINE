import type { ReactNode } from "react";
import { clientScript } from "../lib/clientscript";

export const metadata = { title: "onplan", description: "A shared build plan for small teams and their coding agents." };

const css = `
:root{color-scheme:light dark;--bg:#fafaf8;--fg:#1c1c1a;--mute:#6b6b66;--line:#e3e2dc;--card:#fff;--accent:#2f6f5e;--warn:#b4561a}
@media (prefers-color-scheme:dark){:root{--bg:#161614;--fg:#ecebe6;--mute:#9a9992;--line:#2c2c29;--card:#1e1e1b;--accent:#6fbfa8;--warn:#e0894f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 20px 80px}h1{font-size:1.9rem;margin:.2em 0}h2{font-size:1.05rem;margin:2em 0 .6em;text-transform:uppercase;letter-spacing:.05em;color:var(--mute)}
a{color:var(--accent)}code,pre{font:13px ui-monospace,Menlo,monospace}pre{background:var(--card);border:1px solid var(--line);padding:12px;border-radius:8px;overflow:auto}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:10px 0}
.bar{height:10px;background:var(--line);border-radius:6px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--accent)}
.row{display:flex;gap:10px;align-items:baseline}.mute{color:var(--mute)}.tag{font-size:.8rem;border:1px solid var(--line);border-radius:999px;padding:1px 8px;color:var(--mute)}
.done{color:var(--accent)}.flag{border-left:3px solid var(--warn)}ul{padding-left:1.1em}li{margin:.35em 0}
textarea{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}button.ghost{background:transparent;color:var(--fg);border-color:var(--line)}button:disabled{opacity:.5;cursor:not-allowed}input,button{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}button{background:var(--accent);color:#fff;border-color:var(--accent);cursor:pointer}
`;

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><style dangerouslySetInnerHTML={{ __html: css }} /></head>
      <body><main>{children}</main><script dangerouslySetInnerHTML={{ __html: clientScript }} /></body>
    </html>
  );
}
