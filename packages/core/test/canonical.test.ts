import test from "node:test";
import assert from "node:assert/strict";
import { canonicalUrl } from "../src/index.js";

const env = { ONPLAN_PUBLIC_URL: "https://onplan.dev" };
const at = (host: string, extra: Record<string, string> = {}) => new Headers({ host, ...extra });

test("page views on another host go to the public address, with path and query", () => {
  assert.equal(canonicalUrl("GET", at("www.onplan.dev"), "/dashboard", "?msg=hi", env), "https://onplan.dev/dashboard?msg=hi");
  assert.equal(canonicalUrl("HEAD", at("internal:3000", { "x-forwarded-host": "www.onplan.dev" }), "/", "", env), "https://onplan.dev/");
  assert.equal(canonicalUrl("GET", at("onplan.dev"), "/dashboard", "", env), undefined);
  assert.equal(canonicalUrl("GET", at("internal:3000", { "x-forwarded-host": "onplan.dev" }), "/", "", env), undefined);
});

test("nothing is redirected when ONPLAN_PUBLIC_URL is unset or blank", () => {
  for (const e of [{}, { ONPLAN_PUBLIC_URL: "" }, { ONPLAN_PUBLIC_URL: "not a url" }]) assert.equal(canonicalUrl("GET", at("www.onplan.dev"), "/", "", e), undefined);
});

test("form posts, machine addresses and token requests are never redirected", () => {
  assert.equal(canonicalUrl("POST", at("www.onplan.dev"), "/api/projects", "", env), undefined);
  for (const p of ["/api/health", "/health", "/mcp", "/.well-known/oauth-authorization-server", "/oauth/authorize"]) assert.equal(canonicalUrl("GET", at("www.onplan.dev"), p, "", env), undefined, p);
  assert.equal(canonicalUrl("GET", at("www.onplan.dev", { authorization: "Bearer x" }), "/api/plan", "", env), undefined);
});
