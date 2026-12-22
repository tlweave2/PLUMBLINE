import { MAX_IMAGE_BYTES, MAX_IMAGES, MAX_TOTAL_IMAGE_BYTES, sha256Hex, sniffImage, type ImageMediaType } from "@onplan/planner";
import type { Hub } from "./hub.js";

export interface UploadInput {
  name?: string;
  bytes: Buffer;
}

export interface UploadMeta {
  sha256: string;
  mediaType: ImageMediaType;
  bytes: number;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

/** Validate new uploads against the per-project limits and sniff each file's first bytes. */
export async function validateUploads(hub: Hub, teamId: string, inputs: UploadInput[]): Promise<{ errors: string[]; accepted: (UploadInput & { sha256: string; mediaType: ImageMediaType })[] }> {
  const errors: string[] = [];
  const existing = (await hub.db.query(`select count(*)::int n, coalesce(sum(octet_length(bytes)), 0)::bigint total from plan_uploads where team_id = $1`, [teamId]))[0];
  const count = Number(existing?.n ?? 0);
  let total = Number(existing?.total ?? 0);
  const accepted: (UploadInput & { sha256: string; mediaType: ImageMediaType })[] = [];
  if (count + inputs.length > MAX_IMAGES) errors.push(`At most ${MAX_IMAGES} images are allowed per project.`);
  for (const input of inputs) {
    const size = input.bytes.length;
    if (size > MAX_IMAGE_BYTES) {
      errors.push(`${input.name ?? "image"} is larger than 2 MB.`);
      continue;
    }
    const mediaType = sniffImage(input.bytes);
    if (!mediaType) {
      errors.push(`${input.name ?? "image"} is not a PNG, JPEG or WebP image (checked by its first bytes).`);
      continue;
    }
    if (total + size > MAX_TOTAL_IMAGE_BYTES) {
      errors.push(`The images for this project would be larger than 8 MB in total.`);
      continue;
    }
    total += size;
    accepted.push({ ...input, mediaType, sha256: sha256Hex(input.bytes) });
  }
  return { errors, accepted };
}

export async function saveUpload(hub: Hub, teamId: string, runId: string, input: UploadInput & { sha256: string; mediaType: ImageMediaType }): Promise<void> {
  await hub.db.query(
    `insert into plan_uploads (team_id, run_id, sha256, media_type, bytes, created_at) values ($1,$2,$3,$4,$5,$6)
     on conflict (team_id, run_id, sha256) do update set media_type = excluded.media_type, bytes = excluded.bytes`,
    [teamId, runId, input.sha256, input.mediaType, input.bytes, iso(hub.now())],
  );
}

export async function getUpload(hub: Hub, teamId: string, sha256: string, runId?: string): Promise<{ sha256: string; mediaType: string; bytes: Buffer } | undefined> {
  const r = runId
    ? (await hub.db.query(`select sha256, media_type, bytes from plan_uploads where team_id = $1 and run_id = $2 and sha256 = $3`, [teamId, runId, sha256]))[0]
    : (await hub.db.query(`select sha256, media_type, bytes from plan_uploads where team_id = $1 and sha256 = $2 order by created_at desc limit 1`, [teamId, sha256]))[0];
  if (!r) return undefined;
  const bytes = Buffer.isBuffer(r.bytes) ? r.bytes : Buffer.from(r.bytes);
  return { sha256: r.sha256, mediaType: r.media_type, bytes };
}

export const uploadPath = (sha256: string) => `upload:${sha256}`;
export const uploadSha = (path: string) => (/^upload:([a-f0-9]{64})$/.exec(path)?.[1]);

/** Serve an upload only to project members, with the sniffed type and no sniffing. */
export async function serveUpload(hub: Hub, userId: string, teamId: string, sha256: string): Promise<Response> {
  const member = (await hub.db.query(`select 1 from memberships where user_id = $1 and team_id = $2`, [userId, teamId])).length > 0;
  if (!member) return new Response("Not found", { status: 404 });
  if (!/^[a-f0-9]{64}$/.test(sha256)) return new Response("Not found", { status: 404 });
  const up = await getUpload(hub, teamId, sha256);
  if (!up) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(up.bytes), {
    status: 200,
    headers: {
      "content-type": up.mediaType,
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
      "cache-control": "private, max-age=3600",
    },
  });
}
