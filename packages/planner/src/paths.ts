import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
/** packages/planner (works from src/ via tsx and from dist/src/ after build). */
export const packageRoot = path.resolve(here, here.includes(`${path.sep}dist${path.sep}`) ? "../.." : "..");
export const repoRoot = path.resolve(packageRoot, "../..");
export const promptsDir = path.join(packageRoot, "prompts");
export const templatesDir = path.join(repoRoot, "templates", "agent-files");
export const catalogFile = path.join(templatesDir, "gap-catalog.json");
