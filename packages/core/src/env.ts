/**
 * Read an onplan setting from the environment.
 * The new name is ONPLAN_<NAME>; the old PLUMBLINE_<NAME> is still read as a fallback for now,
 * with a one-line warning the first time each old name is used.
 */
const warned = new Set<string>();

export function readEnv(name: string, source: Record<string, string | undefined> = process.env): string | undefined {
  const key = `ONPLAN_${name}`;
  const value = source[key];
  if (value !== undefined && value !== "") return value;
  const legacyKey = `PLUMBLINE_${name}`;
  const legacy = source[legacyKey];
  if (legacy !== undefined && legacy !== "") {
    if (!warned.has(legacyKey)) {
      warned.add(legacyKey);
      console.warn(`onplan: ${legacyKey} is deprecated; use ${key} instead.`);
    }
    return legacy;
  }
  return value;
}
