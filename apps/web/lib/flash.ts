/** The one-time agent token, carried from the route that made it to that project's own pages and nowhere else. */
const NAME = "plm_flash";
const cookie = (id: string, value: string, seconds: number) => ({ "set-cookie": `${NAME}=${encodeURIComponent(value)}; Path=/p/${id}; HttpOnly; SameSite=Lax; Max-Age=${seconds}` });

export const flashToken = (id: string, token: string) => cookie(id, `${id}.${token}`, 120);
export const clearToken = (id: string) => cookie(id, "", 0);

/** The token in the cookie, only when it was made for this project. */
export function tokenFor(id: string, jar: { get(name: string): { value: string } | undefined }): string | undefined {
  const value = decodeURIComponent(jar.get(NAME)?.value ?? "");
  return value.startsWith(`${id}.`) ? value.slice(id.length + 1) || undefined : undefined;
}
