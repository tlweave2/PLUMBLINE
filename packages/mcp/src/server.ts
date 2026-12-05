import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { summarize, type LogEntry, type Plan, type Question } from "@plumbline/core";

/** Anything that can hold a plan: a local file today, a hosted database later. */
export interface PlanBackend {
  read(): Promise<{ md: string; plan: Plan }>;
  logChange(entry: LogEntry): Promise<LogEntry>;
  raiseQuestion(text: string, by: string, date: string): Promise<Question>;
}

export interface ServerOptions {
  /** Used when a tool call doesn't say who is calling. */
  defaultAuthor: string;
  now?: () => Date;
  version?: string;
}

export const AGENT_SNIPPET = `## Plumbline (shared build plan)
This repo keeps its plan in BUILD.md, served by the \`plumbline\` MCP server.
- At the start of every session, call \`get_plan\` and follow it. Do not build anything listed under "Out of scope", and do not contradict a numbered decision.
- If the plan does not answer something you need, call \`raise_question\` instead of guessing.
- At the end of every session, call \`log_change\` with what changed, which milestone it serves, and which files you touched.
`;

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

export function createServer(backend: PlanBackend, opts: ServerOptions): McpServer {
  const now = opts.now ?? (() => new Date());
  const server = new McpServer({ name: "plumbline", version: opts.version ?? "0.1.0" });

  server.registerTool(
    "get_plan",
    {
      title: "Get the build plan",
      description:
        "Call at the start of every session. Returns the team's BUILD.md: goal, milestones, numbered decisions, out-of-scope list, open questions and recent agent log. Follow it; do not build anything out of scope or contradict a decision.",
      inputSchema: {},
    },
    async () => {
      const { md, plan } = await backend.read();
      return {
        content: [{ type: "text" as const, text: `${summarize(plan)}\n\n---\n\n${md}` }],
        structuredContent: { summary: summarize(plan), plan: plan as unknown as Record<string, unknown> },
      };
    },
  );

  server.registerTool(
    "log_change",
    {
      title: "Log a change",
      description:
        "Call at the end of every session. Records what changed, which milestone it serves (e.g. M2) and which files were touched, as one line in BUILD.md's Agent log.",
      inputSchema: {
        summary: z.string().min(1).max(1000).describe("What changed, in plain words"),
        milestone: z.string().regex(/^M\d+$/).optional().describe("Milestone id such as M2, if the work serves one"),
        files: z.array(z.string().max(300)).max(100).default([]).describe("Files created or changed"),
        author: z.string().max(80).optional().describe("Who is logging, e.g. 'ana/claude-code'"),
      },
    },
    async ({ summary, milestone, files, author }) => {
      const { plan } = await backend.read();
      if (milestone && !plan.milestones.some((m) => m.id === milestone)) {
        return { ...text(`Unknown milestone ${milestone}. Known: ${plan.milestones.map((m) => m.id).join(", ") || "none"}. Log again with a valid milestone or none.`), isError: true };
      }
      const entry = await backend.logChange({
        time: now().toISOString().replace(/\.\d+Z$/, "Z"),
        author: author ?? opts.defaultAuthor,
        milestone,
        summary,
        files: files ?? [],
      });
      return text(`Logged: ${entry.author}${entry.milestone ? " on " + entry.milestone : ""} — ${entry.summary}`);
    },
  );

  server.registerTool(
    "raise_question",
    {
      title: "Raise an open question",
      description:
        "Call when you hit something the plan does not answer, instead of guessing. Adds a numbered open question to BUILD.md for a human to answer.",
      inputSchema: {
        question: z.string().min(1).max(1000),
        author: z.string().max(80).optional(),
      },
    },
    async ({ question, author }) => {
      const q = await backend.raiseQuestion(question, author ?? opts.defaultAuthor, now().toISOString().slice(0, 10));
      return text(`Raised ${q.id}: ${q.text}. Carry on with anything the plan does cover; a teammate will answer in BUILD.md.`);
    },
  );

  return server;
}
