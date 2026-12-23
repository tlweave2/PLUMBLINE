import fs from "node:fs";
import path from "node:path";

/** Where one plan run keeps its files. Paths are relative to the run folder, with "/" separators. */
export interface RunStore {
  read(rel: string): string;
  write(rel: string, text: string): void;
  exists(rel: string): boolean;
  /** Every file path in the run that starts with `prefix` (empty prefix lists all). */
  list(prefix: string): string[];
  /** For stores that persist asynchronously: wait until every write so far is saved. */
  flush?(): Promise<void>;
}

/** The command-line store: one folder on disk, exactly as before. */
export class FsStore implements RunStore {
  readonly dir: string;
  constructor(dir: string) {
    this.dir = path.resolve(dir);
  }
  private p(rel: string) {
    return path.join(this.dir, ...rel.split("/"));
  }
  read(rel: string): string {
    return fs.readFileSync(this.p(rel), "utf8");
  }
  write(rel: string, text: string): void {
    const file = this.p(rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  exists(rel: string): boolean {
    return fs.existsSync(this.p(rel));
  }
  list(prefix: string): string[] {
    if (!fs.existsSync(this.dir)) return [];
    const out: string[] = [];
    const walk = (dir: string, rel: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) walk(path.join(dir, e.name), r);
        else if (r.startsWith(prefix)) out.push(r);
      }
    };
    walk(this.dir, "");
    return out.sort();
  }
}
