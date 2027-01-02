/**
 * What every plan for a game or an app covers without being asked (DEC-110): a core list for any product a person
 * uses, plus a pack for its type. The draft prompt gets the list, the intent step asks the taste calls up front in one
 * batch, lint blocks a SPEC.md that leaves a topic out, and the plan checker (plancheck.ts) judges whether each topic
 * is covered well enough to build from. A complete plan is one the person doesn't have to steer topic by topic
 * ("what about the UI?", "what about sound?"). A new type is a new pack; a lesson from a run is a new topic or a
 * sharper "covers" line in its pack.
 */
import fs from "node:fs";
import path from "node:path";
import type { Finding } from "./lint.js";
import { packageRoot } from "./paths.js";
import { sections, withoutFences } from "./planfiles.js";

export type CoverageKind = "game" | "app";

export interface CoverageTopic {
  /** The SPEC.md heading the plan writes for it. */
  heading: string;
  /** Other headings that count for it. */
  match: RegExp;
  /** What the section has to settle, for the draft prompt. */
  covers: string;
  /** Whether the intent step asks the person about it up front, with a suggested answer. */
  taste?: string;
  /** May be "None." with a reason (a game with no sound on purpose). */
  canBeNone?: boolean;
}

/** The core list: every game or app a person uses covers these, whatever its type. */
export const CORE: CoverageTopic[] = [
  { heading: "Look and style", match: /\b(look|style|visuals?|brand)\b/i, covers: "the look in words and a step early in the build where the person picks from 2 or 3 style samples and approves mockups of the main screens before more is built.", taste: "Look and feel" },
  { heading: "Screens and UI", match: /\b(screens|ui|pages|menus?)\b/i, covers: "every screen with what is on it, and a small UI kit so every screen is built from the same parts." },
  { heading: "Words and tone", match: /\b(words|tone|copy|wording|languages?)\b|in-game text/i, covers: "the voice of every line a person reads (titles, buttons, tips, errors, win and lose lines), the language or languages, and where all the text lives so it can be changed or translated in one place. Exact strings still go under Exact strings.", taste: "Tone of the words, and which languages" },
  { heading: "Devices and layout", match: /\b(devices?|layout|phones?)\b|screen sizes?/i, covers: "the screen sizes it must work at, with numbers (for example 1280 by 720 and a phone held sideways at 844 by 390), touch and mouse, what happens on a phone held the other way, and the smallest tap target.", taste: "Which devices it has to work on" },
  { heading: "First use", match: /first (use|play|run|time)|onboard|tutorial|how to play|getting started/i, covers: "what a first-time person sees and how they learn it by doing, with no wall of text." },
  { heading: "Scope", match: /^scope\b|not building|scope cuts|what comes first/i, covers: "what is in the first version that ships, what waits for later and what is never built, so the builder knows what to cut if time runs short.", taste: "How big the first version is" },
  { heading: "Launch", match: /\b(launch|hosting|deploy(ing|ment)?|shipping)\b/i, covers: "where it runs, its address, how it gets there from the repo, and what is checked on the live address." },
  { heading: "How the checker grades", match: /how the checker grades|grad(es|ing)|quality bar/i, covers: 'the grades a separate checker gives the running app in a real browser, one line each as "- **Name (pass N):** what it judges", with a pass mark from 1 to 10. Include function, craft, design and one for this kind of product (challenge and feel for a game, ease of use for an app). The checker fails a milestone on any grade under its mark.' },
];

export interface Pack {
  kind: CoverageKind;
  /** Whether a run's build types call for this pack; the first pack that matches wins. */
  detect: (buildTypes: string[]) => boolean;
  /** The type's own topics, asked for before the core list. */
  topics: CoverageTopic[];
  /** A cut-down complete plan of this type in packs/, that the plan checker measures depth against. */
  reference?: string;
}

const GAME: CoverageTopic[] = [
    { heading: "Core loop and why it's fun", match: /\bloop\b|why it'?s fun|core game/i, covers: "one play session step by step, and the three or four reasons a player wants one more go. Name what the player is good at by the end.", taste: "Real time or turn based, and how long one round lasts" },
    { heading: "Controls", match: /\b(controls?|input)\b|what the player (does|decides)/i, covers: "every input the player has, before and during play, with mouse, keys and touch, and the decision each one is for." },
    { heading: "Content", match: /\b(content|levels|units|enemies|items|cards|tracks|world)\b/i, covers: "everything there is to play, with counts, names and starting numbers: levels, units or characters, enemies or obstacles, items, with what each one does and what beats it.", taste: "How much content: levels, units and so on" },
    { heading: "Difficulty and tuning", match: /\b(difficulty|tuning|balance)\b/i, covers: "how hard each part should feel, the difficulty settings with their numbers, and a tuning test the builder runs (a strong play must win and a lazy one must lose) so balance is checked by code, not by hope.", taste: "How hard it should be" },
    { heading: "Progression and saving", match: /\b(progression|saving|saves?)\b/i, covers: "what the player unlocks and earns over time, what is saved, where, and what happens with old or broken save data." },
    { heading: "Options", match: /\b(options|settings)\b/i, covers: "every setting, its choices and default, and that each one is saved and applied." },
    { heading: "Look and style", match: /\b(look|art|style|visuals?)\b/i, covers: "the art direction in words (style, camera angle, palette, outlines, how things break and react), a step early in the build where the person picks from 2 or 3 style samples and approves finished mockups before more is built, and how every asset is kept in that one style (one source, fixed prompts or rules, a palette lock, a size chart, a style check).", taste: "Art style and mood" },
    { heading: "Screens and UI", match: /\b(screens|ui|hud|menus?)\b/i, covers: "every screen with what is on it, and a small UI kit (panels, buttons with their states, cards, icons, fonts, motion) that matches the art, so no menu looks like a template." },
    { heading: "Sound", match: /\b(sound|audio|music)\b/i, covers: "music for each part, the effect for each event, volume settings, and that nothing plays before the first tap.", taste: "Music and sound", canBeNone: true },
];

const APP: CoverageTopic[] = [
    { heading: "Main job", match: /main job|core task|what it'?s for|who it'?s for/i, covers: "the one job a person comes to do, start to finish, and what makes it faster or better than how they do it now.", taste: "The one job it has to do best" },
    { heading: "Data and records", match: /data( and| &)? records|what it stores|records/i, covers: "what the app keeps, who can see and change each kind of record, and what happens to it when someone leaves or deletes it." },
    { heading: "Accounts and access", match: /\b(accounts?|sign.?in|access|roles|auth)\b/i, covers: "whether people sign in, how, the roles and what each may do, or that there are no accounts and why.", taste: "Accounts: sign in or not, and who can do what", canBeNone: true },
    { heading: "Look and style", match: /\b(look|style|visuals?|brand)\b/i, covers: "the look in words (type, colours, spacing, density, motion) and a step early in the build where the person picks from 2 or 3 style samples and approves mockups of the main screens before more is built.", taste: "Look and feel" },
    { heading: "Screens and UI", match: /\b(screens|ui|pages|menus?)\b/i, covers: "every screen with what is on it, and a small UI kit (buttons with their states, fields, cards, tables, icons, fonts) so every screen is built from the same parts." },
    { heading: "Empty, loading and error states", match: /\b(empty|loading)\b|error states/i, covers: "what each screen shows with no data yet, while it loads, and when something fails, word for word." },
    { heading: "Accessibility", match: /accessib/i, covers: "keyboard use, screen readers, contrast and text size, with the standard it meets." },
    { heading: "Speed and limits", match: /\b(speed|performance|limits)\b/i, covers: "how fast each main screen loads, how much data it must handle, and what happens past that." },
];

export const PACKS: Pack[] = [
  { kind: "game", detect: (t) => t.includes("game"), topics: GAME, reference: "game.reference.md" },
  { kind: "app", detect: (t) => t.some((x) => x === "web" || x === "mobile"), topics: APP },
];

/** The whole checklist of each kind: its pack's topics, then the core list; a pack's topic replaces the core one of the same heading. */
export const COVERAGE = Object.fromEntries(PACKS.map((p) => [p.kind, [...p.topics, ...CORE.filter((c) => !p.topics.some((t) => t.heading === c.heading))]])) as Record<CoverageKind, CoverageTopic[]>;

/** Which checklist a run uses, from the build types onplan detected. */
export function coverageKind(buildTypes: string[] = []): CoverageKind | undefined {
  return PACKS.find((p) => p.detect(buildTypes))?.kind;
}

/** The pack's reference plan, or "" when it has none. */
export function packReference(kind: CoverageKind, dir = path.join(packageRoot, "packs")): string {
  const file = PACKS.find((p) => p.kind === kind)?.reference;
  if (!file) return "";
  try { return fs.readFileSync(path.join(dir, file), "utf8"); } catch { return ""; }
}

/** The checklist as the draft prompt reads it. */
export function renderCoverage(kind: CoverageKind): string {
  return [
    `## What every ${kind} plan covers`,
    "",
    `SPEC.md has a section for each of these, with this heading, after the template's own sections. Fill each one as fully as a shipped ${kind} of this kind needs, from the person's calls in INTENT.md first. Where their calls leave a detail open (a name, a number, a colour, a line of text), propose a concrete value that fits them and record it as a decision "proposed by onplan" instead of leaving it open, so the person can change it but never has to ask for it.`,
    "",
    ...COVERAGE[kind].map((t) => `- **${t.heading}:** ${t.covers}${t.canBeNone ? ' Write "None." with the reason only if it truly has none.' : ""}`),
  ].join("\n");
}

/** The taste calls the intent step asks up front, as the intent prompt reads them. */
export function renderTasteTopics(kind: CoverageKind): string {
  return [
    "## The person's calls to ask up front",
    "",
    "Ask each of these once, in taste, with your suggested answer, so the person answers everything on one page instead of steering later. Add up to 3 more calls that this idea raises and that change what gets built.",
    "",
    ...COVERAGE[kind].filter((t) => t.taste).map((t) => `- ${t.taste}`),
  ].join("\n");
}

/** Block a plan whose SPEC.md leaves a topic of the checklist out, or leaves it empty. */
export function lintCoverage(spec: string, kind: CoverageKind): Finding[] {
  const out: Finding[] = [];
  const secs = sections(withoutFences(spec));
  for (const t of COVERAGE[kind]) {
    const s = secs.find((x) => x.heading.trim().toLowerCase() === t.heading.toLowerCase()) ?? secs.find((x) => t.match.test(x.heading));
    if (!s) {
      out.push({ rule: "cover", level: "block", where: "SPEC.md", text: `The plan doesn't cover "${t.heading}": add "## ${t.heading}" with ${t.covers}` });
      continue;
    }
    const body = s.body.trim();
    if (!body || (/^none\b/i.test(body) && (!t.canBeNone || body.replace(/^none\.?/i, "").trim().length < 10))) {
      out.push({ rule: "cover", level: "block", where: `SPEC.md: ${s.heading}`, text: t.canBeNone ? `"${s.heading}" is empty. Cover ${t.covers} Or write "None." with the reason.` : `"${s.heading}" is empty, and every ${kind} plan needs it: ${t.covers}` });
    }
  }
  {
    const grades = secs.find((x) => /how the checker grades/i.test(x.heading));
    if (grades && ![...grades.body.matchAll(/^-\s+\*\*[^*(]+\(pass\s+\d+\)/gim)].length) out.push({ rule: "cover", level: "block", where: "SPEC.md: How the checker grades", text: 'Write each grade as "- **Name (pass N):** what it judges", so the checker and the Stop hook read the same pass marks.' });
  }
  return out;
}
