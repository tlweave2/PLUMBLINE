import { createHmac, createSign, randomBytes, timingSafeEqual } from "node:crypto";
import type { PrFile } from "./drift.js";
import { formatSnapshot, type RepoSnapshot } from "@onplan/core";

/** The only GitHub operations onplan needs: contents read, pull request read, comment write. */
export interface GithubApi {
  getFile(repo: string, path: string, ref: string): Promise<string | undefined>;
  getPull(repo: string, number: number): Promise<{ title: string; body: string; files: PrFile[] }>;
  /** Create the comment, or edit it if `existingId` is given. Returns the comment id. */
  upsertComment(repo: string, number: number, body: string, marker: string | string[]): Promise<string>;
  /** Read-only look at a repo (tree, README, manifests, recent commits) for plan generation. */
  getRepoSnapshot(repo: string): Promise<RepoSnapshot>;
  /** Most recently updated pull requests, newest first (used for the first drift report). */
  listRecentPulls?(repo: string, limit: number): Promise<{ number: number; title: string; merged: boolean }[]>;
  /** Opt-in write-back: branch + commit BUILD.md + open a PR. Needs contents: write. Returns the PR url. */
  proposePlanPr(repo: string, baseBranch: string, md: string, title: string, body: string): Promise<string>;
  /** One branch + one commit for many files (null deletes), opened as a PR (DEC-35). */
  proposeFilesPr?(repo: string, base: string, files: Record<string, string | null>, title: string, body: string): Promise<string>;
  /** Commit files to a repo that has no branches yet. Refuses any other repo: those get a pull request. */
  firstCommit?(repo: string, files: Record<string, string>, message: string): Promise<{ sha: string; branch: string }>;
  /** The key for the repo's Actions secrets, or undefined when the App may not write them. */
  secretKey?(repo: string): Promise<{ key: string; keyId: string } | undefined>;
  /** Store an Actions secret, sealed with the key from secretKey. */
  putSecret?(repo: string, name: string, value: string, key: { key: string; keyId: string }): Promise<void>;
  /** File paths in the tree at a commit or branch. */
  getTree?(repo: string, ref: string): Promise<string[]>;
  /** Commit id, date and first line of the message. */
  getCommit?(repo: string, ref: string): Promise<{ sha: string; date?: string; message?: string }>;
  /** Pull requests that contain this commit. */
  getCommitPulls?(repo: string, sha: string): Promise<number[]>;
  /** Check runs for a commit. */
  getCheckRuns?(repo: string, sha: string): Promise<{ status: string; conclusion: string | null }[]>;
  /** What a check run said, one entry per annotation. Needs Checks: read. */
  getAnnotations?(repo: string, checkRunId: number): Promise<{ level: string; title: string; message: string }[]>;
  /** Repo metadata (default branch). */
  getRepo?(repo: string): Promise<{ defaultBranch: string }>;
  /** Head commit of a branch. */
  getBranchHead?(repo: string, branch: string): Promise<{ sha: string; date?: string }>;
  /** Branch names (first page). */
  listBranches?(repo: string): Promise<string[]>;
  /** Open pull requests with head commit and updated time. */
  listOpenPulls?(repo: string): Promise<{ number: number; headSha: string; updatedAt: string }[]>;
  /** Mergeable state of one pull request. */
  getPullMeta?(repo: string, number: number): Promise<{ mergeableState: string }>;
  /** Recent deployments for a repo. */
  listDeployments?(repo: string): Promise<{ id: string; environment: string; sha: string; createdAt: string }[]>;
  /** Latest status for a deployment. */
  getDeploymentStatus?(repo: string, id: string): Promise<{ state: string; createdAt?: string }>;
  /** ahead_by from comparing base...head. */
  compareAhead?(repo: string, base: string, head: string): Promise<number>;
  /** GitHub compare status of base...head. */
  compareStatus?(repo: string, base: string, head: string): Promise<"ahead" | "behind" | "diverged" | "identical">;
}

export function verifySignature(secret: string, rawBody: string, header: string | null): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

const encodeURIComponent = globalThis.encodeURIComponent;
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** DEC-35: a proposal branch must live under refs/heads/onplan/ and must not be the base branch. */
export function assertProposalRef(ref: string, base: string): void {
  if (!ref.startsWith("refs/heads/onplan/")) throw new Error(`Refusing to write to ${ref}: proposal branches must start with refs/heads/onplan/`);
  if (ref === `refs/heads/${base}`) throw new Error(`Refusing to write to the base branch ${base}`);
}

/** The repository's default branch, falling back to main when the client cannot read it. */
export async function repoDefaultBranch(gh: GithubApi | undefined, repo: string): Promise<string> {
  try {
    if (gh?.getRepo) {
      const r = await gh.getRepo(repo);
      if (r?.defaultBranch) return r.defaultBranch;
    }
  } catch {}
  return "main";
}

export function appJwt(appId: string, privateKeyPem: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ iat: nowSec - 30, exp: nowSec + 9 * 60, iss: appId }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(privateKeyPem);
  return `${head}.${body}.${b64(sig)}`;
}

const MANIFESTS = ["README.md", "readme.md", "package.json", "pyproject.toml", "Cargo.toml", "go.mod", "requirements.txt", "CLAUDE.md", "AGENTS.md", "Gemfile", "pom.xml"];

interface ClientOpts {
  apiUrl?: string;
  fetchImpl?: typeof fetch;
  /** Returns a bearer token, or undefined for unauthenticated (public repos only). */
  token: () => Promise<string | undefined>;
}

function makeClient(o: ClientOpts): GithubApi {
  const f = o.fetchImpl ?? fetch;
  const api = (o.apiUrl ?? "https://api.github.com").replace(/\/$/, "");
  async function gh(path: string, init: RequestInit = {}) {
    const t = await o.token();
    return f(`${api}${path}`, {
      ...init,
      headers: { ...(t ? { authorization: `Bearer ${t}` } : {}), accept: "application/vnd.github+json", "user-agent": "onplan", ...(init.headers as any) },
    });
  }
  const need = async (res: Response, what: string) => {
    if (!res.ok) throw new Error(`GitHub ${what} ${res.status}`);
    return res;
  };

  /** A repo with no commits has no branches. GitHub answers [] for it here, but 409 in its Git data API, so take both. */
  const branchNames = async (repo: string, max: number): Promise<string[]> => {
    const res = await gh(`/repos/${repo}/branches?per_page=${max}`);
    if (res.status === 409) return [];
    const list: any[] = await (await need(res, "branches")).json();
    return list.map((b) => String(b.name));
  };

  const getFile: GithubApi["getFile"] = async (repo, path, ref) => {
    const res = await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`, { headers: { accept: "application/vnd.github.raw+json" } });
    if (res.status === 404) return undefined;
    return (await need(res, "contents")).text();
  };

  return {
    getFile,
    async getPull(repo, number) {
      const pr: any = await (await need(await gh(`/repos/${repo}/pulls/${number}`), "pull")).json();
      const files: PrFile[] = [];
      for (let page = 1; page <= 3; page++) {
        const batch: any[] = await (await need(await gh(`/repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`), "files")).json();
        files.push(...batch.map((x) => ({ filename: x.filename, status: x.status, additions: x.additions, deletions: x.deletions, patch: x.patch })));
        if (batch.length < 100) break;
      }
      return { title: pr.title ?? "", body: pr.body ?? "", files, author: pr.user?.login as string | undefined, merged: !!pr.merged };
    },
    async upsertComment(repo, number, body, marker) {
      const list: any[] = await (await need(await gh(`/repos/${repo}/issues/${number}/comments?per_page=100`), "comments")).json();
      const markers = Array.isArray(marker) ? marker : [marker];
      const mine = list.find((c) => typeof c.body === "string" && markers.some((m) => c.body.includes(m)));
      const res = mine
        ? await gh(`/repos/${repo}/issues/comments/${mine.id}`, { method: "PATCH", body: JSON.stringify({ body }) })
        : await gh(`/repos/${repo}/issues/${number}/comments`, { method: "POST", body: JSON.stringify({ body }) });
      return String(((await (await need(res, "comment write")).json()) as any).id);
    },
    async getRepoSnapshot(repo) {
      const meta: any = await (await need(await gh(`/repos/${repo}`), "repo")).json();
      const ref = meta.default_branch ?? "HEAD";
      const t: any = await (await need(await gh(`/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`), "tree")).json();
      const tree: string[] = (t.tree ?? []).filter((x: any) => x.type === "blob").map((x: any) => x.path as string).filter((p: string) => !/(^|\/)(node_modules|dist|build|\.next|\.git)\//.test(p) && !/package-lock\.json$|\.lock$/.test(p));
      const files: Record<string, string> = {};
      for (const name of MANIFESTS) {
        if (!tree.includes(name)) continue;
        const text = await getFile(repo, name, ref);
        if (text) files[name] = text.slice(0, 4000);
      }
      let commits: string[] = [];
      const cr = await gh(`/repos/${repo}/commits?per_page=40`);
      if (cr.ok) commits = ((await cr.json()) as any[]).map((c) => String(c.commit?.message ?? "").split("\n")[0]).filter(Boolean);
      return { tree, files, commits };
    },
    async listRecentPulls(repo, limit) {
      const list: any[] = await (await need(await gh(`/repos/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=${Math.min(limit, 30)}`), "pulls")).json();
      return list.map((x) => ({ number: x.number as number, title: String(x.title ?? ""), merged: !!x.merged_at }));
    },
    async getTree(repo, ref) {
      const t: any = await (await need(await gh(`/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`), "tree")).json();
      return (t.tree ?? []).filter((x: any) => x.type === "blob").map((x: any) => x.path as string);
    },
    async getCommit(repo, ref) {
      const c: any = await (await need(await gh(`/repos/${repo}/commits/${encodeURIComponent(ref)}`), "commit")).json();
      return { sha: String(c.sha ?? ref), date: c.commit?.author?.date ?? c.commit?.committer?.date, message: String(c.commit?.message ?? "").split("\n")[0] };
    },
    async getCommitPulls(repo, sha) {
      const res = await gh(`/repos/${repo}/commits/${encodeURIComponent(sha)}/pulls`);
      if (!res.ok) return [];
      const list: any[] = await res.json();
      return list.map((x) => Number(x.number));
    },
    async getRepo(repo) {
      const meta: any = await (await need(await gh(`/repos/${repo}`), "repo")).json();
      return { defaultBranch: String(meta.default_branch ?? "main") };
    },
    async getBranchHead(repo, branch) {
      const c: any = await (await need(await gh(`/repos/${repo}/commits/${encodeURIComponent(branch)}`), "branch")).json();
      return { sha: String(c.sha ?? ""), date: c.commit?.author?.date ?? c.commit?.committer?.date };
    },
    listBranches: (repo) => branchNames(repo, 100),
    async listOpenPulls(repo) {
      const list: any[] = await (await need(await gh(`/repos/${repo}/pulls?state=open&per_page=50`), "pulls")).json();
      return list.map((x) => ({ number: Number(x.number), headSha: String(x.head?.sha ?? ""), updatedAt: String(x.updated_at ?? "") }));
    },
    async listDeployments(repo) {
      const list: any[] = await (await need(await gh(`/repos/${repo}/deployments?per_page=10`), "deployments")).json();
      return list.map((d) => ({ id: String(d.id), environment: String(d.environment ?? "production"), sha: String(d.sha ?? ""), createdAt: String(d.created_at ?? "") }));
    },
    async getDeploymentStatus(repo, id) {
      const res = await gh(`/repos/${repo}/deployments/${encodeURIComponent(id)}/statuses?per_page=1`);
      if (!res.ok) return { state: "unknown" };
      const list: any[] = await res.json();
      const s = list[0];
      return { state: String(s?.state ?? "unknown"), createdAt: s?.created_at ? String(s.created_at) : undefined };
    },
    async compareAhead(repo, base, head) {
      const res = await gh(`/repos/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
      if (!res.ok) return 0;
      const j: any = await res.json();
      return Number(j.ahead_by ?? 0);
    },
    async compareStatus(repo, base, head) {
      const res = await gh(`/repos/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
      if (!res.ok) return "diverged";
      const j: any = await res.json();
      const st = String(j.status ?? "");
      return st === "ahead" || st === "behind" || st === "identical" ? st : "diverged";
    },
    async getPullMeta(repo, number) {
      const pr: any = await (await need(await gh(`/repos/${repo}/pulls/${number}`), "pull")).json();
      return { mergeableState: String(pr.mergeable_state ?? "") };
    },
    async getCheckRuns(repo, sha) {
      const res = await gh(`/repos/${repo}/commits/${encodeURIComponent(sha)}/check-runs`);
      if (!res.ok) return [];
      const j: any = await res.json();
      return (j.check_runs ?? []).map((x: any) => ({ status: String(x.status ?? ""), conclusion: x.conclusion ?? null }));
    },
    async getAnnotations(repo, id) {
      const list: any[] = await (await need(await gh(`/repos/${repo}/check-runs/${id}/annotations?per_page=100`), "check annotations")).json();
      return list.map((a) => ({ level: String(a.annotation_level ?? ""), title: String(a.title ?? ""), message: String(a.message ?? "") }));
    },
    async proposeFilesPr(repo, base, files, title, body) {
      const baseRef: any = await (await need(await gh(`/repos/${repo}/git/ref/heads/${encodeURIComponent(base)}`), "ref")).json();
      const baseSha = baseRef.object.sha as string;
      const baseCommit: any = await (await need(await gh(`/repos/${repo}/git/commits/${baseSha}`), "commit")).json();
      const baseTree = baseCommit.tree.sha as string;
      const tree: any[] = [];
      for (const [path, content] of Object.entries(files)) {
        if (content === null) {
          tree.push({ path, mode: "100644", type: "blob", sha: null });
        } else {
          const blob: any = await (await need(await gh(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: Buffer.from(content, "utf8").toString("base64"), encoding: "base64" }) }), "blob")).json();
          tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
        }
      }
      const newTree: any = await (await need(await gh(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: baseTree, tree }) }), "tree write")).json();
      const commit: any = await (await need(await gh(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message: title, tree: newTree.sha, parents: [baseSha] }) }), "commit write")).json();
      const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z").replace("T", "-").slice(0, 15);
      const kind = /agent files/i.test(title) ? "fix-agent-files" : "plan-update";
      const branch = `onplan/${kind}-${stamp}-${randomBytes(3).toString("hex")}`;
      const ref = `refs/heads/${branch}`;
      assertProposalRef(ref, base);
      await need(await gh(`/repos/${repo}/git/refs`, { method: "POST", body: JSON.stringify({ ref, sha: commit.sha }) }), "create branch");
      const pr: any = await (await need(await gh(`/repos/${repo}/pulls`, { method: "POST", body: JSON.stringify({ title, head: branch, base, body }) }), "open pr")).json();
      return pr.html_url as string;
    },
    async firstCommit(repo, files, message) {
      if ((await branchNames(repo, 1)).length) throw new Error(`Refusing to commit straight to ${repo}: it already has commits`);
      const branch = String(((await (await need(await gh(`/repos/${repo}`), "repo")).json()) as any).default_branch || "main");
      // GitHub's Git data API answers 409 for an empty repo. The contents API makes the first commit, then one commit adds the rest.
      // An agent file never goes first: GitHub reports each commit, and onplan would check a repo that has only that one.
      const all = Object.entries(files);
      const [first, text] = all.find(([p]) => !isAgentFile(p) && !p.startsWith(".github/")) ?? all[0];
      const rest = all.filter(([p]) => p !== first);
      const start: any = await (await need(await gh(`/repos/${repo}/contents/${encodeURI(first)}`, { method: "PUT", body: JSON.stringify({ message, content: Buffer.from(text, "utf8").toString("base64") }) }), "first file")).json();
      if (!rest.length) return { sha: start.commit.sha, branch };
      const tree = rest.map(([path, content]) => ({ path, mode: "100644", type: "blob", content }));
      const newTree: any = await (await need(await gh(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: start.commit.tree.sha, tree }) }), "tree write")).json();
      const commit: any = await (await need(await gh(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: newTree.sha, parents: [start.commit.sha] }) }), "commit write")).json();
      await need(await gh(`/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) }), "branch update");
      return { sha: commit.sha, branch };
    },
    async secretKey(repo) {
      const res = await gh(`/repos/${repo}/actions/secrets/public-key`);
      if (res.status === 403 || res.status === 404) return undefined;
      const k: any = await (await need(res, "secrets key")).json();
      return { key: String(k.key), keyId: String(k.key_id) };
    },
    async putSecret(repo, name, value, k) {
      const { default: sodium } = await import("libsodium-wrappers");
      await sodium.ready;
      const sealed = sodium.crypto_box_seal(sodium.from_string(value), sodium.from_base64(k.key, sodium.base64_variants.ORIGINAL));
      await need(await gh(`/repos/${repo}/actions/secrets/${name}`, { method: "PUT", body: JSON.stringify({ encrypted_value: sodium.to_base64(sealed, sodium.base64_variants.ORIGINAL), key_id: k.keyId }) }), "secret write");
    },
    async proposePlanPr(repo, base, md, title, body) {
      return (await this.proposeFilesPr!(repo, base, { "BUILD.md": md }, title, body)) as string;
    },
  };
}

/** GitHub App client for one installation. Needs: contents (read), pull requests (write); contents (write) only for opt-in write-back. */
export function githubApp(opts: { appId: string; privateKey: string; installationId: number; apiUrl?: string; fetchImpl?: typeof fetch }): GithubApi {
  const f = opts.fetchImpl ?? fetch;
  const api = (opts.apiUrl ?? "https://api.github.com").replace(/\/$/, "");
  let token: { value: string; exp: number } | undefined;
  return makeClient({
    apiUrl: opts.apiUrl,
    fetchImpl: opts.fetchImpl,
    async token() {
      if (token && token.exp > Date.now() + 60_000) return token.value;
      const res = await f(`${api}/app/installations/${opts.installationId}/access_tokens`, {
        method: "POST",
        headers: { authorization: `Bearer ${appJwt(opts.appId, opts.privateKey)}`, accept: "application/vnd.github+json", "user-agent": "onplan" },
      });
      if (!res.ok) throw new Error(`GitHub token exchange failed (${res.status})`);
      const j: any = await res.json();
      token = { value: j.token, exp: Date.parse(j.expires_at) };
      return token.value;
    },
  });
}

/** Client that acts as a signed-in user (their GitHub App user token), so it sees exactly what they can see. */
export function githubWithToken(opts: { token: string; apiUrl?: string; fetchImpl?: typeof fetch }): GithubApi {
  return makeClient({ apiUrl: opts.apiUrl, fetchImpl: opts.fetchImpl, token: async () => opts.token });
}

/** Unauthenticated client: can read public repos only (rate-limited by GitHub). */
export function githubPublic(opts: { apiUrl?: string; fetchImpl?: typeof fetch } = {}): GithubApi {
  return makeClient({ ...opts, token: async () => undefined });
}

export { formatSnapshot };

/** DEC-12 agent-file set. */
function isAgentFile(path: string): boolean {
  const p = path.replace(/^\.\//, "");
  if (
    ["AGENTS.md", "CLAUDE.md", ".claude/CLAUDE.md", "SPEC.md", "BUILD_STEPS.md", "PROGRESS.md", "DECISIONS.md", "BUILD.md", ".env.example", ".claude/settings.json", ".github/copilot-instructions.md"].includes(p)
  ) return true;
  if (/^\.cursor\/rules\/[^/]+\.mdc$/.test(p)) return true;
  if (p.includes("/") && (p.endsWith("/AGENTS.md") || p.endsWith("/CLAUDE.md"))) return true;
  return false;
}
