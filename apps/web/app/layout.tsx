import type { ReactNode } from "react";
import { clientScript } from "../lib/clientscript";
import { TopBar } from "../components/topbar";

export const dynamic = "force-dynamic";
export const metadata = { title: "onplan", description: "A shared build plan for small teams and their coding agents." };

const css = `
:root{color-scheme:light dark;--bg:#fafaf8;--fg:#1c1c1a;--mute:#6b6b66;--line:#e3e2dc;--card:#fff;--accent:#2f6f5e;--warn:#b4561a}
@media (prefers-color-scheme:dark){:root{--bg:#161614;--fg:#ecebe6;--mute:#9a9992;--line:#2c2c29;--card:#1e1e1b;--accent:#6fbfa8;--warn:#e0894f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 20px 80px}h1{font-size:1.9rem;margin:.2em 0}h2{font-size:1.05rem;margin:2em 0 .6em;text-transform:uppercase;letter-spacing:.05em;color:var(--mute)}
a{color:var(--accent)}code,pre{font:13px ui-monospace,Menlo,monospace}pre{background:var(--card);border:1px solid var(--line);padding:12px;border-radius:8px;overflow:auto}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:10px 0}
.card>p,.card label{margin:.45em 0}.card>h3{margin:.2em 0}
.bar{height:10px;background:var(--line);border-radius:6px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--accent)}
.row{display:flex;gap:10px;align-items:baseline}.mute{color:var(--mute)}.tag{font-size:.8rem;border:1px solid var(--line);border-radius:999px;padding:1px 8px;color:var(--mute)}
.done{color:var(--accent)}.top{border-bottom:1px solid var(--line)}.top nav{max-width:760px;margin:0 auto;padding:10px 20px;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center}.top .grow{flex:1}.brand{font-weight:700;color:var(--fg);text-decoration:none}
.steps{display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;margin:0 0 20px}.steps li{margin:0;padding:3px 12px;border:1px solid var(--line);border-radius:999px;color:var(--mute);font-size:.9rem}.steps .past{color:var(--accent);border-color:var(--accent)}.steps .now{background:var(--accent);border-color:var(--accent);color:var(--bg);font-weight:600}
textarea{width:100%}label input[type=checkbox],label input[type=radio]{padding:0}h2.step{font-size:1.35rem;text-transform:none;letter-spacing:0;color:var(--fg);margin:.8em 0 .4em}.small{font-size:.85rem;margin-top:2.5em}.hint p{margin:.2em 0}.hint{margin:0 0 16px}.group{border-left:3px solid var(--accent);padding-left:14px}.spin{display:inline-block;width:14px;height:14px;border:2px solid var(--line);border-top-color:var(--accent);border-radius:50%;animation:spin 1s linear infinite;vertical-align:-2px}@keyframes spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.spin{animation:none}}
fieldset.card{border:1px solid var(--line)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}.cards .card{margin:0}.cards p{margin:.3em 0 0}.usertext{white-space:pre-line}.usertext code{white-space:pre-wrap}.sp{color:var(--mute)}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}summary{cursor:pointer}h3{font-size:1rem;margin:1.4em 0 .2em}fieldset{border:1px solid var(--line);border-radius:8px;margin:10px 0}select{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}.flag{border-left:3px solid var(--warn)}ul{padding-left:1.1em}li{margin:.35em 0}
textarea{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}.btn{display:inline-block;padding:10px 18px;border-radius:8px;background:var(--accent);color:#fff;text-decoration:none}button.ghost{background:transparent;color:var(--fg);border-color:var(--line)}button:disabled{opacity:.5;cursor:not-allowed}input,button{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}button{background:var(--accent);color:#fff;border-color:var(--accent);cursor:pointer}
`;

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><style dangerouslySetInnerHTML={{ __html: css }} /></head>
      <body><TopBar /><main>{children}</main><script dangerouslySetInnerHTML={{ __html: clientScript }} /></body>
    </html>
  );
}
