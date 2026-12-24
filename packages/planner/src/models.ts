import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";

/** One model, as the config names it. */
export interface ModelSpec {
  /** Short name used in file names and the run log, for example "claude" or "deepseek". */
  id: string;
  /** "anthropic" covers Claude and any Anthropic-format endpoint (DeepSeek's included). */
  api: "anthropic" | "manual" | "fake";
  model?: string;
  baseUrl?: string;
  /** Environment variable that holds the key. The tool never reads a key from anywhere else. */
  keyEnv?: string;
  /** Output cap per call (thinking counts toward it on models that think). */
  maxTokens?: number;
  /** Thinking depth on Claude models; lower costs less. */
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  /** Dollars per million tokens, for the run log's cost tally. Leave out if unknown. */
  pricePerMTok?: { input: number; output: number };
}

export interface CallResult {
  text: string;
  /** Token counts reported by the API; absent for manual answers. */
  usage?: { input: number; output: number };
}

/** A call that failed after the model had already answered: its tokens still cost money. */
export class ModelCallError extends Error {
  constructor(message: string, public usage?: { input: number; output: number }) {
    super(message);
  }
}

export interface CallImage {
  /** Where the image came from (a file path on the CLI, or upload:<sha256> on the website). */
  path: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  /** Base64 image bytes, sent to the model and never written to the call record. */
  data: string;
  sha256: string;
}

export interface CallRequest {
  /** Stable id for this call within the run, for example "r1-outline-claude". */
  callId: string;
  system: string;
  user: string;
  images?: CallImage[];
  /** The catalog questions this answer has to fill, for the draft. */
  slots?: string[];
}

export interface ModelClient {
  spec: ModelSpec;
  /** Answers come from the person's own AI, one at a time: a bad one is refused with its errors, and nothing is saved. */
  relay?: boolean;
  call(req: CallRequest): Promise<CallResult>;
}

/** Thrown when a manual model has no answer yet; the engine stops and lists the prompt files. */
export class NeedsManualAnswer extends Error {
  constructor(public promptFile: string, public answerFile: string) {
    super(`Waiting for a pasted answer: ${answerFile}`);
  }
}

export function anthropicClient(spec: ModelSpec, apiKey: string): ModelClient {
  const client = new Anthropic({ apiKey, ...(spec.baseUrl ? { baseURL: spec.baseUrl } : {}) });
  const official = !spec.baseUrl || /api\.anthropic\.com/.test(spec.baseUrl);
  return {
    spec,
    async call(req) {
      const content = req.images?.length
        ? [
            ...req.images.map((im) => ({ type: "image", source: { type: "base64", media_type: im.mediaType, data: im.data } })),
            { type: "text", text: req.user },
          ]
        : req.user;
      const params: any = {
        model: spec.model ?? "claude-sonnet-5-6",
        max_tokens: spec.maxTokens ?? 64000,
        system: req.system,
        messages: [{ role: "user", content }],
      };
      let message: any;
      if (official) {
        // Effort set explicitly (Opus 5.5 defaults to medium); server-side fallback if a safety classifier declines.
        params.output_config = { effort: spec.effort ?? "high" };
        params.betas = ["server-side-fallback-2026-07-01"];
        params.fallbacks = "default";
        message = await client.beta.messages.stream(params).finalMessage();
      } else {
        message = await client.messages.stream(params).finalMessage();
      }
      const u = message.usage ?? {};
      const usage = { input: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), output: u.output_tokens ?? 0 };
      if (message.stop_reason === "refusal") throw new ModelCallError(`${spec.id} declined the request (${message.stop_details?.category ?? "no category"})`, usage);
      if (message.stop_reason === "max_tokens") throw new ModelCallError(`${spec.id} ran out of output tokens`, usage);
      const text = (message.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
      return { text, usage };
    },
  };
}

/** Writes the prompt to a file for pasting into any chat, and reads the pasted answer back from a file beside it. */
export function manualClient(spec: ModelSpec, dir: string): ModelClient {
  return {
    spec,
    async call(req) {
      fs.mkdirSync(dir, { recursive: true });
      const promptFile = path.join(dir, `${req.callId}.prompt.md`);
      const answerFile = path.join(dir, `${req.callId}.answer.md`);
      if (fs.existsSync(answerFile) && fs.readFileSync(answerFile, "utf8").trim()) return { text: fs.readFileSync(answerFile, "utf8") };
      const text = [
        `# ${req.callId}`,
        "",
        `Paste everything between the two lines into a fresh chat with ${spec.model ?? spec.id}. Save its whole answer as:`,
        `${path.basename(answerFile)} (in this folder). Then run the same plan command again.`,
        "",
        "---",
        "",
        "## Instructions",
        "",
        req.system,
        "",
        "## Input",
        "",
        ...(req.images?.length
          ? ["### Images to attach to this chat", ...req.images.map((im) => `- ${im.path} (${im.mediaType}, sha256 ${im.sha256})`), "", "Attach these image files to the message before sending.", ""]
          : []),
        req.user,
        "",
        "---",
        "",
      ].join("\n");
      fs.writeFileSync(promptFile, text);
      throw new NeedsManualAnswer(promptFile, answerFile);
    },
  };
}

/** An answer from the person's own AI that didn't pass the checks. The plan is where it was. */
export class AnswerRejected extends Error {
  constructor(public task: string, public errors: string[]) {
    super(`The ${task} answer has ${errors.length} problem(s):\n${errors.map((e) => `- ${e}`).join("\n")}`);
  }
}

export interface RelayClient extends ModelClient {
  /** The call the plan stopped at, waiting for an answer. */
  waiting?: CallRequest;
  /** True once the plan has taken the given answer. */
  used?: boolean;
}

/** Hands each call to the person's own AI: the plan stops at the first call that has no answer yet. */
export function relayClient(spec: ModelSpec, answer?: { callId: string; text: string }): RelayClient {
  const client: RelayClient = {
    spec,
    relay: true,
    async call(req) {
      if (answer && !client.used && req.callId === answer.callId) {
        client.used = true;
        return { text: answer.text };
      }
      client.waiting = req;
      throw new NeedsManualAnswer(req.callId, req.callId);
    },
  };
  return client;
}

/** For tests: answers come from a function of the prompt. */
export function fakeClient(spec: ModelSpec, answer: (req: CallRequest) => string | Promise<string>): ModelClient {
  return { spec, call: async (req) => ({ text: await answer(req), usage: { input: Math.ceil((req.system.length + req.user.length) / 4), output: 100 } }) };
}
