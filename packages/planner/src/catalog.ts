import fs from "node:fs";
import crypto from "node:crypto";
import { catalogFile } from "./paths.js";

export interface CatalogQuestion {
  id: string;
  question: string;
  why?: string;
  sources: string[];
  /** Catalog version that added it (absent: version 1). */
  added_in?: number;
}

export interface Catalog {
  about: string;
  version: number;
  common: CatalogQuestion[];
  types: Record<string, CatalogQuestion[]>;
}

export function loadCatalog(file = catalogFile): { catalog: Catalog; sha256: string } {
  const text = fs.readFileSync(file, "utf8");
  return { catalog: JSON.parse(text) as Catalog, sha256: crypto.createHash("sha256").update(text).digest("hex") };
}

/** The questions a draft must answer: every common one plus those of each detected build type. */
export function questionsFor(catalog: Catalog, buildTypes: string[]): CatalogQuestion[] {
  const out = [...catalog.common];
  for (const t of buildTypes) out.push(...(catalog.types[t] ?? []));
  return out;
}

export const normalise = (s: string) =>
  s.toLowerCase().replace(/`[^`]*`/g, " ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

export interface CatalogAddition {
  type: string; // "common" or a build type key
  id: string;
  question: string;
  why: string;
  source: string;
}

/** Merge reviewed additions into the catalog file. Skips ids that exist and questions whose words match one that exists. Bumps the version. */
export function mergeAdditions(catalog: Catalog, additions: CatalogAddition[]): { catalog: Catalog; added: CatalogAddition[]; skipped: CatalogAddition[] } {
  const next = structuredClone(catalog);
  const all = () => [...next.common, ...Object.values(next.types).flat()];
  const added: CatalogAddition[] = [];
  const skipped: CatalogAddition[] = [];
  const version = catalog.version + 1;
  for (const a of additions) {
    const ids = new Set(all().map((q) => q.id));
    const texts = new Set(all().map((q) => normalise(q.question)));
    if (ids.has(a.id) || texts.has(normalise(a.question))) {
      skipped.push(a);
      continue;
    }
    const q: CatalogQuestion = { id: a.id, question: a.question, why: a.why, sources: [a.source], added_in: version };
    if (a.type === "common") next.common.push(q);
    else (next.types[a.type] ??= []).push(q);
    added.push(a);
  }
  if (added.length) next.version = version;
  return { catalog: next, added, skipped };
}
