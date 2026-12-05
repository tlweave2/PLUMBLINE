/** One model call: system prompt + user content in, raw text out. Injectable so tests need no network. */
export type Llm = (system: string, user: string, opts?: { maxTokens?: number }) => Promise<string>;

export function anthropicLlm(opts: { apiKey: string; model?: string; baseUrl?: string; fetchImpl?: typeof fetch }): Llm {
  const f = opts.fetchImpl ?? fetch;
  const model = opts.model ?? "claude-haiku-5-5";
  return async (system, user, o) => {
    const res = await f(`${(opts.baseUrl ?? "https://api.anthropic.com").replace(/\/$/, "")}/v1/messages`, {
      method: "POST",
      headers: { "x-api-key": opts.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: o?.maxTokens ?? 400, system, messages: [{ role: "user", content: user }] }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
    const body: any = await res.json();
    return (body.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  };
}
