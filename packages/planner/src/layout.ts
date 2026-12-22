/** Rough screen layouts from the preview: validated JSON trees rendered by code (never model HTML). */

export const REGION_TYPES = ["header", "nav", "list", "table", "form", "field", "button", "text", "image", "card", "footer"] as const;
export type RegionType = (typeof REGION_TYPES)[number];

export interface LayoutNode {
  type: RegionType;
  label?: string;
  children?: LayoutNode[];
}

export interface Screen {
  id: string;
  name: string;
  examples: string[];
  layout: LayoutNode;
}

export const MAX_REGIONS = 60;
export const MAX_LABEL = 80;

export function validateLayout(node: unknown): string[] {
  const errs: string[] = [];
  let count = 0;
  const walk = (n: any, where: string) => {
    if (!n || typeof n !== "object" || Array.isArray(n)) {
      errs.push(`${where} must be an object with a type.`);
      return;
    }
    count++;
    if (count > MAX_REGIONS) {
      if (count === MAX_REGIONS + 1) errs.push(`A layout may have at most ${MAX_REGIONS} regions.`);
      return;
    }
    if (!(REGION_TYPES as readonly string[]).includes(n.type)) errs.push(`${where}.type "${String(n.type)}" is not one of ${REGION_TYPES.join(", ")}.`);
    if (n.label !== undefined) {
      if (typeof n.label !== "string") errs.push(`${where}.label must be a string.`);
      else if (n.label.length > MAX_LABEL) errs.push(`${where}.label is longer than ${MAX_LABEL} characters.`);
    }
    if (n.children !== undefined) {
      if (!Array.isArray(n.children)) errs.push(`${where}.children must be a list.`);
      else n.children.forEach((c: unknown, i: number) => walk(c, `${where}.children[${i}]`));
    }
  };
  walk(node, "layout");
  return errs;
}

export function validateScreens(screens: unknown): string[] {
  if (screens === undefined) return [];
  if (!Array.isArray(screens)) return ['"screens" must be a list.'];
  const errs: string[] = [];
  screens.forEach((s: any, i: number) => {
    const where = `screens[${i}]`;
    if (!s || typeof s !== "object") return void errs.push(`${where} must be an object.`);
    if (typeof s.id !== "string" || !/^SCR\d+$/.test(s.id)) errs.push(`${where}.id must look like "SCR1".`);
    if (typeof s.name !== "string" || !s.name.trim()) errs.push(`${where}.name is missing.`);
    if (!Array.isArray(s.examples) || !s.examples.length) errs.push(`${where}.examples must list the example ids it shows.`);
    errs.push(...validateLayout(s.layout).map((e) => `${where}.${e}`));
  });
  return errs;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Grey boxes in HTML on the website, built from the validated tree. */
export function renderLayoutHtml(node: LayoutNode): string {
  const box = (n: LayoutNode, depth: number): string => {
    const label = n.label ? `<div class="region-label">${esc(n.label)}</div>` : "";
    const kids = (n.children ?? []).map((c) => box(c, depth + 1)).join("");
    return `<div class="region region-${esc(n.type)}" data-region="${esc(n.type)}" style="border:1px solid #bbb;background:#eee;border-radius:4px;padding:6px;margin:4px 0;font:12px system-ui,sans-serif;color:#333">${label}${kids}</div>`;
  };
  return `<div class="rough-layout" data-region="layout">${box(node, 0)}</div>`;
}

/** ASCII box drawing for the CLI's preview answers file. */
export function renderLayoutAscii(node: LayoutNode): string {
  const width = 44;
  const line = (s: string) => {
    const t = s.length > width - 4 ? `${s.slice(0, width - 5)}…` : s;
    return `| ${t}${" ".repeat(Math.max(0, width - 4 - t.length))} |`;
  };
  const top = `+${"-".repeat(width - 2)}+`;
  const bottom = `+${"-".repeat(width - 2)}+`;
  const inner = (n: LayoutNode, depth: number): string[] => {
    const pad = "  ".repeat(depth);
    const label = `${n.type}${n.label ? `: ${n.label}` : ""}`;
    const out = [line(pad + label)];
    for (const c of n.children ?? []) out.push(...inner(c, depth + 1));
    return out;
  };
  const body = inner(node, 0);
  return [top, ...body, bottom].join("\n");
}
