/**
 * The site's only browser script. Forms work without it. It:
 * - shows "Working…" on a pressed button and ignores a second press,
 * - puts typed text back when a form is refused, a data-keep button was pressed or the session ended (kept in this tab only, never passwords or files;
 *   a data-fresh field stays empty after a refusal, because the next answer replaces the whole text),
 * - tells the server a one-time secret (agent token, invite link) has been shown, so it is not shown again,
 * - copies the text a data-copy button points at,
 * - reloads a page while a job runs, unless something has been typed on it.
 */
export const clientScript = `(function(){
var KEY="onplan-form",dirty=false;
function each(l,f){Array.prototype.forEach.call(l,f)}
function same(f){return Array.prototype.filter.call(document.forms,function(x){return x.getAttribute("action")===f.getAttribute("action")})}
function skip(el){return !el.name||el.type==="password"||el.type==="file"||el.type==="hidden"||el.tagName==="BUTTON"}
function tick(el){return el.type==="checkbox"||el.type==="radio"}
function store(v){try{v?sessionStorage.setItem(KEY,JSON.stringify(v)):sessionStorage.removeItem(KEY)}catch(e){}}
function load(){try{return JSON.parse(sessionStorage.getItem(KEY)||"null")}catch(e){return null}}
function save(f,b){var a=f.getAttribute("action")||"";if(a==="/api/auth/logout")return store(null);if(a.indexOf("/api/auth/")===0)return;
var v=[];each(f.elements,function(el){if(!skip(el))v.push([el.name,tick(el)?el.value:"",tick(el)?el.checked:el.value])});
store({action:a,index:same(f).indexOf(f),at:Date.now(),values:v,keep:!!(b&&b.getAttribute("data-keep"))})}
function restore(){var s=load();if(!s)return;if(Date.now()-s.at>18e5)return store(null);
if(location.pathname==="/login"){s.login=true;return store(s)}
if(!s.login&&!s.keep&&!new URLSearchParams(location.search).get("err"))return store(null);
var f=Array.prototype.filter.call(document.forms,function(x){return x.getAttribute("action")===s.action})[s.index];if(!f)return;
s.values.forEach(function(v){each(f.elements,function(el){if(el.name!==v[0]||skip(el)||(!s.login&&el.hasAttribute("data-fresh")))return;if(!tick(el)&&v[2]&&el.closest("details"))el.closest("details").open=true;if(tick(el)){if(el.value===v[1])el.checked=v[2]}else el.value=v[2]})});
store(null)}
function idle(f){f.removeAttribute("data-busy");each(f.querySelectorAll("button[data-label]"),function(b){b.textContent=b.getAttribute("data-label");b.removeAttribute("data-label");b.disabled=false})}
document.addEventListener("submit",function(e){var f=e.target;if(e.defaultPrevented)return;
if(f.getAttribute("data-busy")){e.preventDefault();return}
f.setAttribute("data-busy","1");var b=e.submitter||f.querySelector("button");save(f,b);
setTimeout(function(){if(b){b.setAttribute("data-label",b.textContent);b.textContent="Working\\u2026";b.disabled=true}},0);
setTimeout(function(){idle(f)},9e4)});
window.addEventListener("pageshow",function(e){if(e.persisted)each(document.querySelectorAll("form[data-busy]"),idle)});
document.addEventListener("input",function(){dirty=true});
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-copy]");if(!b)return;var t=document.getElementById(b.getAttribute("data-copy")),l=b.textContent;
function said(m){b.textContent=m;setTimeout(function(){b.textContent=l},2000)}
function pick(){var r=document.createRange();r.selectNodeContents(t);var s=getSelection();s.removeAllRanges();s.addRange(r);said("Selected. Press Ctrl+C or Cmd+C")}
if(navigator.clipboard)navigator.clipboard.writeText(t.textContent).then(function(){said("Copied")},pick);else pick()});
var ID="job-"+"running";
function poll(){if(!document.getElementById(ID))return;
fetch(location.pathname,{headers:{accept:"text/html"}}).then(function(r){return r.ok?r.text():""}).then(function(t){
if(t&&t.indexOf('id="'+ID+'"')<0){if(!dirty&&!document.querySelector("form[data-busy]"))return location.replace(location.pathname);
document.getElementById(ID).hidden=true;document.getElementById("job-finished").hidden=false;return}
setTimeout(poll,3000)}).catch(function(){setTimeout(poll,5000)})}
function shown(){each(document.querySelectorAll("[data-shown]"),function(el){fetch(el.getAttribute("data-shown"),{method:"POST",keepalive:true}).catch(function(){})})}
function start(){restore();shown();setTimeout(poll,3000)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();`;
