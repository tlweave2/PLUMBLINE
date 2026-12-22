import test from "node:test";
import assert from "node:assert/strict";
import { anthropicLlm, type LlmUsage } from "../src/index.js";

function sseResponse(events: string[], status = 200): Response {
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(c) {
        for (const e of events) c.enqueue(enc.encode(e));
        c.close();
      },
    }),
    { status, headers: { "content-type": "text/event-stream" } },
  );
}

const data = (obj: unknown) => `data: ${JSON.stringify(obj)}\n\n`;

test("anthropicLlm streams the answer, sends max_tokens and reports usage", async () => {
  let sent: any;
  const fetchImpl: typeof fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    assert.ok(init?.signal, "an abort signal is passed");
    return sseResponse([
      data({ type: "message_start", message: { model: "claude-sonnet-5-6", usage: { input_tokens: 1200, output_tokens: 1 } } }),
      data({ type: "content_block_delta", delta: { type: "text_delta", text: "Hello " } }),
      data({ type: "content_block_delta", delta: { type: "text_delta", text: "world" } }),
      data({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 300 } }),
    ]);
  };
  const usage: LlmUsage[] = [];
  const llm = anthropicLlm({ apiKey: "k", model: "claude-sonnet-5-6", fetchImpl });
  const out = await llm("system", "user", { maxTokens: 32000, onUsage: (u) => usage.push(u) });
  assert.equal(out, "Hello world");
  assert.equal(sent.max_tokens, 32000);
  assert.equal(sent.stream, true);
  assert.deepEqual(usage, [{ model: "claude-sonnet-5-6", inputTokens: 1200, outputTokens: 300 }]);
});

test("anthropicLlm throws the max_tokens error when the answer is cut off", async () => {
  const fetchImpl: typeof fetch = async () =>
    sseResponse([
      data({ type: "message_start", message: { model: "claude-haiku-5-5", usage: { input_tokens: 10, output_tokens: 1 } } }),
      data({ type: "content_block_delta", delta: { type: "text_delta", text: "partial" } }),
      data({ type: "message_delta", delta: { stop_reason: "max_tokens" }, usage: { output_tokens: 8000 } }),
    ]);
  const llm = anthropicLlm({ apiKey: "k", fetchImpl });
  await assert.rejects(() => llm("system", "user", { maxTokens: 8000 }), /The AI ran out of room for this answer \(max_tokens 8000\)/);
});

test("anthropicLlm defaults max_tokens to 400 and accepts a JSON response", async () => {
  let sent: any;
  const fetchImpl: typeof fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return Response.json({ model: "claude-haiku-5-5", content: [{ type: "text", text: "ok" }], usage: { input_tokens: 5, output_tokens: 2 }, stop_reason: "end_turn" });
  };
  const usage: LlmUsage[] = [];
  const llm = anthropicLlm({ apiKey: "k", fetchImpl });
  assert.equal(await llm("s", "u", { onUsage: (u) => usage.push(u) }), "ok");
  assert.equal(sent.max_tokens, 400);
  assert.deepEqual(usage, [{ model: "claude-haiku-5-5", inputTokens: 5, outputTokens: 2 }]);
});
