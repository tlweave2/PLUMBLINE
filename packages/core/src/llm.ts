/** Token usage reported by a model call. */
export interface LlmUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/** One model call: system prompt + user content in, raw text out. Injectable so tests need no network. */
export type Llm = (
  system: string,
  user: string,
  opts?: { maxTokens?: number; onUsage?: (usage: LlmUsage) => void },
) => Promise<string>;

const TIMEOUT_MS = 10 * 60_000;

function parseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function anthropicLlm(opts: { apiKey: string; model?: string; baseUrl?: string; fetchImpl?: typeof fetch }): Llm {
  const f = opts.fetchImpl ?? fetch;
  const model = opts.model ?? "claude-haiku-5-5";
  return async (system, user, o) => {
    const maxTokens = o?.maxTokens ?? 400;
    let res: Response;
    try {
      res = await f(`${(opts.baseUrl ?? "https://api.anthropic.com").replace(/\/$/, "")}/v1/messages`, {
        method: "POST",
        headers: { "x-api-key": opts.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }], stream: true }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e: any) {
      if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new Error("The AI call timed out after 10 minutes");
      throw e;
    }
    if (!res.ok) throw new Error(`Anthropic API ${res.status}`);

    let text = "";
    let inputTokens = 0;
    let outputTokens = 0;
    let stopReason: string | null = null;
    let usedModel = model;
    const contentType = res.headers.get("content-type") ?? "";

    const take = (obj: any) => {
      if (!obj || typeof obj !== "object") return;
      if (obj.type === "message_start" && obj.message) {
        if (obj.message.model) usedModel = String(obj.message.model);
        const u = obj.message.usage ?? {};
        if (typeof u.input_tokens === "number") inputTokens = u.input_tokens;
        if (typeof u.output_tokens === "number") outputTokens = u.output_tokens;
        if (obj.message.stop_reason) stopReason = obj.message.stop_reason;
      } else if (obj.type === "content_block_delta") {
        if (typeof obj.delta?.text === "string") text += obj.delta.text;
      } else if (obj.type === "message_delta") {
        if (obj.delta?.stop_reason) stopReason = obj.delta.stop_reason;
        const u = obj.usage ?? {};
        if (typeof u.input_tokens === "number") inputTokens = u.input_tokens;
        if (typeof u.output_tokens === "number") outputTokens = u.output_tokens;
      } else if (obj.type === "error") {
        throw new Error(obj.error?.message ? `Anthropic stream error: ${obj.error.message}` : "Anthropic stream error");
      }
    };

    if (contentType.includes("text/event-stream") && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let dataLines: string[] = [];
      const dispatch = () => {
        if (!dataLines.length) return;
        const data = dataLines.join("\n");
        dataLines = [];
        take(parseJson(data));
      };
      const feed = (chunk: string) => {
        buffer += chunk;
        let i: number;
        while ((i = buffer.indexOf("\n")) >= 0) {
          let line = buffer.slice(0, i);
          buffer = buffer.slice(i + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line === "") dispatch();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        feed(decoder.decode(value, { stream: true }));
      }
      feed(decoder.decode());
      dispatch();
    } else {
      const body: any = await res.json();
      text = (body.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
      if (typeof body.usage?.input_tokens === "number") inputTokens = body.usage.input_tokens;
      if (typeof body.usage?.output_tokens === "number") outputTokens = body.usage.output_tokens;
      stopReason = body.stop_reason ?? null;
      if (body.model) usedModel = String(body.model);
    }

    if (stopReason === "max_tokens") throw new Error(`The AI ran out of room for this answer (max_tokens ${maxTokens})`);
    o?.onUsage?.({ model: usedModel, inputTokens, outputTokens });
    return text;
  };
}
