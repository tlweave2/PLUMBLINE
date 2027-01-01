import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { summarize, agentFilesText, nextTask, nextTaskDetail, designProgress, workOrder, type AgentFinding, type LogEntry, type Plan, type Question } from "@onplan/core";

/** Anything that can hold a plan: a local file today, a hosted database later. */
export interface ClaimResult {
  ok: boolean;
  message: string;
}

export interface PlanBackend {
  /** `extras` is runtime context (active claims, plan health) shown to the agent after the summary. */
  read(): Promise<{ md: string; plan: Plan; extras?: string }>;
  /** Hosted projects only. When absent, the claim_milestone tool is not offered. */
  claim?(milestone: string, who: string, action: "claim" | "release"): Promise<ClaimResult>;
  logChange(entry: LogEntry): Promise<LogEntry>;
  raiseQuestion(text: string, by: string, date: string): Promise<Question>;
  /** Hosted projects only: record an agent-reported check result without ticking the milestone. */
  reportCheck?(report: { milestone: string; command: string; passed: boolean; outputTail: string }): Promise<void>;
}

export interface PlanningReply {
  text: string;
  structured: Record<string, unknown>;
  isError?: boolean;
  images?: { data: string; mediaType: string }[];
}

/** Planning with the caller's own model. The host keeps the plan and checks each answer; the caller does the thinking. */
export interface PlanningBackend {
  /** `repo` (owner/name or a GitHub link) plans changes to code that already exists; then `idea` is what the person wants next and may be empty. */
  start(idea: string, newProject: boolean, repo?: string): Promise<PlanningReply>;
  next(): Promise<PlanningReply>;
  submit(taskId: string, result: string): Promise<PlanningReply>;
}

export interface ServerOptions {
  /** Hosted projects, signed-in connections only. When absent, the planning tools and prompt are not offered. */
  planning?: PlanningBackend;
  /** Used when a tool call doesn't say who is calling. */
  defaultAuthor: string;
  now?: () => Date;
  version?: string;
  /** Local agent-file findings, shown in get_plan (DEC-34). */
  agentFiles?: AgentFinding[];
  /** True when a plan session exists and is not locked (DEC-66). */
  planNotLocked?: boolean;
}

export const AGENT_SNIPPET = `## onplan (shared build plan)
This repo keeps its plan in BUILD.md, served by the \`onplan\` MCP server.
- At the start of every session, call \`get_plan\` and follow it. Do not build anything listed under "Out of scope", and do not contradict a numbered decision.
- If the plan does not answer something you need, call \`raise_question\` instead of guessing.
- If \`claim_milestone\` is available, claim the milestone you are about to work on first; if someone else holds it, pick another.
- At the end of every session, call \`log_change\` with what changed, which milestone it serves, and which files you touched.
`;

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

export function createServer(backend: PlanBackend, opts: ServerOptions): McpServer {
  const now = opts.now ?? (() => new Date());
  const server = new McpServer({ name: "onplan", version: opts.version ?? "0.1.0" });

  server.registerTool(
    "get_plan",
    {
      title: "Get the build plan",
      description:
        "Call at the start of every session. Returns the team's BUILD.md: goal, milestones, numbered decisions, out-of-scope list, open questions and recent agent log. Follow it; do not build anything out of scope or contradict a decision.",
      inputSchema: {},
    },
    async () => {
      const { md, plan, extras } = await backend.read();
      const notLocked = opts.planNotLocked || extras?.startsWith("Plan not locked");
      const next = nextTaskDetail(plan);
      const design = designProgress(plan);
      const designLine = design.length ? `Design: ${design.filter((d) => d.built).length}/${design.length} items built.` : "Design: no Design section yet (add a ## Design section with S1, S2... items).";
      const work = workOrder(plan);
      const cut = 30_000;
      const fullPlan = md.length > cut ? `${md.slice(0, cut)}\n\n[The full plan was cut at 30 KB. Read BUILD.md in the repo for the rest.]` : md;
      const rest = `${summarize(plan)}\nNext: ${next}\n${designLine}${extras ? `\n\n${extras}` : ""}${opts.agentFiles ? `\n\n${agentFilesText(opts.agentFiles)}` : ""}\n\n---\n\n${fullPlan}`;
      const body = work ? `${work}\n\n---\n\n${rest}` : rest;
      return {
        content: [{ type: "text" as const, text: notLocked ? `Plan not locked: don't start building yet.\n\n${body}` : body }],
        structuredContent: { summary: summarize(plan), next, design, plan: plan as unknown as Record<string, unknown> },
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
      const left = nextTaskDetail(plan);
      const design = designProgress(plan);
      const unbuilt = design.filter((d) => !d.built);
      const leftLine = unbuilt.length ? `${left} Still unbuilt Design items: ${unbuilt.map((d) => d.id).join(", ")}.` : left;
      return text(`Logged: ${entry.author}${entry.milestone ? " on " + entry.milestone : ""} — ${entry.summary}. Still left: ${leftLine}`);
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
      const stop = (q as any).stopWork ? " Recorded. Stop work on this step until the plan is updated." : "";
      return text(`Raised ${q.id}: ${q.text}. Carry on with anything the plan does cover; a teammate will answer in BUILD.md.${stop}`);
    },
  );

  server.registerTool(
    "report_check",
    {
      title: "Report a milestone check result",
      description: "Report what happened when you ran a milestone's check. Recorded for the project page as agent-reported; it never ticks the milestone (only CI does).",
      inputSchema: {
        milestone: z.string().regex(/^M\d+$/).describe("Milestone id such as M2"),
        command: z.string().max(500).describe("The command you ran"),
        passed: z.boolean(),
        outputTail: z.string().max(2000).optional().describe("The last part of the output"),
      },
    },
    async ({ milestone, command, passed, outputTail }) => {
      const { plan } = await backend.read();
      if (!plan.milestones.some((m) => m.id === milestone)) {
        return { ...text(`Unknown milestone ${milestone}. Known: ${plan.milestones.map((m) => m.id).join(", ") || "none"}.`), isError: true };
      }
      if (backend.reportCheck) await backend.reportCheck({ milestone, command, passed, outputTail: (outputTail ?? "").slice(-2000) });
      return text(`Recorded: agent says ${passed ? "pass" : "fail"} for ${milestone}. This never ticks the milestone; only CI does.`);
    },
  );

  if (backend.claim) {
    const claim = backend.claim.bind(backend);
    server.registerTool(
      "claim_milestone",
      {
        title: "Claim or release a milestone",
        description:
          "Call before starting work on a milestone so two agents don't build the same thing. Fails if another agent or teammate already holds it. Claims expire after a few hours unless you keep calling log_change. Set action to 'release' when you stop.",
        inputSchema: {
          milestone: z.string().regex(/^M\d+$/).describe("Milestone id such as M2"),
          action: z.enum(["claim", "release"]).default("claim"),
          author: z.string().max(80).optional(),
        },
      },
      async ({ milestone, action, author }) => {
        const r = await claim(milestone, author ?? opts.defaultAuthor, action ?? "claim");
        return r.ok ? text(r.message) : { ...text(r.message), isError: true };
      },
    );
  }

  if (opts.planning) addPlanning(server, opts.planning);

  return server;
}

const reply = (r: PlanningReply) => ({
  content: [{ type: "text" as const, text: r.text }, ...(r.images ?? []).map((i) => ({ type: "image" as const, data: i.data, mimeType: i.mediaType }))],
  structuredContent: r.structured,
  ...(r.isError ? { isError: true } : {}),
});

/** What the "Plan with onplan" prompt says. */
export const planPrompt = (idea?: string) => `Plan a build with onplan. You do the thinking; onplan keeps the plan and checks every answer.

1. ${idea?.trim() ? `Call start_plan with this idea, in my words:

${idea.trim()}
` : "Ask me what I'm building and for whom, if I haven't said. Then call start_plan with my idea in my own words. If a plan is already going, skip this and call next_task."}
   If you're working inside a git repo and I want to plan changes to it, pass its GitHub \`owner/name\` as \`repo\`.
2. Call next_task. Do exactly what its instructions ask, using only what they contain, and call submit_result with the task_id and your whole answer.
3. If submit_result lists problems, fix all of them and submit the whole answer again. Don't invent an answer to get past a check: where the plan leaves something open, mark it open. onplan turns it into a question.
4. Repeat 2 and 3 until onplan says it's my turn. Then stop, give me the link and tell me what to do there. Never answer my questions for me.
5. When I say I'm done, go back to 2. Stop when onplan says the plan is finished, and give me the link to the Repo step.

Keep what you tell me short: which step you're on, not the JSON.`;

function addPlanning(server: McpServer, planning: PlanningBackend): void {
  server.registerTool(
    "start_plan",
    {
      title: "Start a plan",
      description: "Start planning a build from the person's idea, or changes to a GitHub repo they already have. You write the plan step by step with next_task and submit_result; onplan checks each step. Pass the idea in the person's own words. To plan changes to an existing repo, pass it as repo; onplan reads the repo first.",
      inputSchema: {
        idea: z.string().trim().max(20_000).default("").describe("What the person is building and for whom, in their words. With repo: what they want to change next, or empty"),
        new_project: z.boolean().default(false).describe("Only when this project already has a plan and the person asked for another one: makes a new project"),
        repo: z.string().trim().max(300).optional().describe("Only to plan changes to code that already exists: the GitHub repo as owner/name or a github.com link"),
      },
    },
    async ({ idea, new_project, repo }) => reply(await planning.start(idea ?? "", new_project ?? false, repo?.trim() || undefined)),
  );
  server.registerTool(
    "next_task",
    {
      title: "Get the next planning step",
      description: "Returns one planning step with its full instructions and the catalog slots to fill, or says that it's the person's turn, or that the plan is finished. Call after start_plan, after each accepted submit_result, and when the person says they've answered.",
      inputSchema: {},
    },
    async () => reply(await planning.next()),
  );
  server.registerTool(
    "submit_result",
    {
      title: "Submit a planning step",
      description: "Send your answer to the current planning step. onplan checks it. If something is wrong it lists every problem and the plan doesn't move: fix them and submit the whole answer again.",
      inputSchema: {
        task_id: z.string().min(1).max(100).describe("The task_id from next_task"),
        result: z.union([z.string(), z.record(z.string(), z.unknown())]).describe("Your whole answer: the JSON the instructions ask for"),
      },
    },
    async ({ task_id, result }) => reply(await planning.submit(task_id, typeof result === "string" ? result : JSON.stringify(result))),
  );
  server.registerPrompt(
    "plan_with_onplan",
    { title: "Plan with onplan", description: "Turn an idea into a build plan, step by step, with onplan checking each step", argsSchema: { idea: z.string().optional().describe("What you're building, and for whom") } },
    ({ idea }) => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text: planPrompt(idea) } }] }),
  );
}
