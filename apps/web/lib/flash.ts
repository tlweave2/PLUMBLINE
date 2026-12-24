/** Secrets a page shows once, each carried in a cookie from the route that made it to that project's own pages and nowhere else. */
const COOKIE = { token: "plm_flash", invite: "plm_invite", hook: "plm_coolify_hook" };
export type Once = keyof typeof COOKIE;
export const isOnce = (what: string | null): what is Once => !!what && Object.hasOwn(COOKIE, what);

const cookie = (what: Once, id: string, value: string, seconds: number) => ({ "set-cookie": `${COOKIE[what]}=${encodeURIComponent(value)}; Path=/p/${id}; HttpOnly; SameSite=Lax; Max-Age=${seconds}` });
export const showOnce = (what: Once, id: string, value: string) => cookie(what, id, `${id}.${value}`, 120);
export const clearOnce = (what: Once, id: string) => cookie(what, id, "", 0);
/** For data-shown on the element that shows it: where the site's script says so. */
export const shownUrl = (what: Once, id: string) => `/api/projects/${id}/shown?what=${what}`;

/** The value in the cookie, only when it was made for this project. */
export function readOnce(what: Once, id: string, jar: { get(name: string): { value: string } | undefined }): string | undefined {
  const value = decodeURIComponent(jar.get(COOKIE[what])?.value ?? "");
  return value.startsWith(`${id}.`) ? value.slice(id.length + 1) || undefined : undefined;
}
