import type { Item } from "./collect.js";

/** Who settles an open question: the person, or onplan while it writes the plan. */
export type Audience = "user" | "builder";

/** The most questions one plan asks a person. Past it, onplan takes its own pick on the small ones. */
export const MAX_USER_QUESTIONS = 15;

/** Building details no one outside the code would notice, whatever a model labels them. */
const BUILDER_TEXT = [
  /\b(unit|integration|end-to-end|e2e|browser|automated|regression|smoke)[ -]tests?\b/i,
  /\btest (runner|framework|files?|setup|suite|fixtures?|helpers?|doubles?|library|command|environment|clock|database|coverage)\b/i,
  /\b(the|which|do|should|what) tests\b/i,
  /\btests? (use|run|mock|fake|import|cover)\b/i,
  /\bmock(s|ed|ing)?\b(?! (exam|interview|test|trial|quiz))/i,
  /\bfakes\b|\b(a|the) fake (?!news|id\b|review|account|profile)|\bfake (server|client|clock|storage|database|api|file|timer)s?\b/i,
  /\b(faked|mocked|stubbed)\b.*\btests?\b/i,
  /\bCSS\b|\bpx\b|\bin rem\b|\b\d+(\.\d+)?\s?(px|rem)\b|\bpixels?\b|\bborder[- ]radius\b|\bline[- ]height\b|\bz-index\b|\bbreakpoints?\b/i,
  /\b(file|fs|storage|database|api|fetch) wrapper\b|\bwrapper (function|module|class|file)\b/i,
  /\b(git|pre-commit|post-commit|stop|react|build) hooks?\b/i,
  /\b(PROGRESS|AGENTS|BUILD_STEPS|SPEC)\.md\b|\bpackage(-lock)?\.json\b|\btsconfig\b|\.gitignore\b|\block ?file\b/i,
  /\blint(er|ing)?\b|\bbuild steps?\b|\bfunction signature\b|\breturn type\b|\binternal function\b|\b\w+\(\)/i,
];

export const isBuilderText = (text: string) => BUILDER_TEXT.some((r) => r.test(text));

/** Things a person said or was asked about directly are always theirs. */
export const isPersonsOwn = (i: Pick<Item, "source" | "personal">) => !!i.personal || i.source === "intake" || i.source === "change" || i.source === "preview";

export function itemAudience(i: Pick<Item, "source" | "text" | "audience" | "personal">): Audience {
  if (isPersonsOwn(i)) return "user";
  if (["lint", "files", "diff", "example"].includes(i.source) || isBuilderText(i.text)) return "builder";
  return i.audience ?? "user";
}
