/**
 * The progress that follows an account. Nothing here belongs to one machine: settings, graphics, sound and the crash guard stay where they are.
 * Animals from the Lab are kept inside each save, and so travel with the slots.
 */
export const PROFILE_KEYS = ['echotide.v1', 'echotide.world.v1', 'echotide.notes', 'echotide.mastery', 'echotide.collection', 'echotide.activities', 'echotide.trophies', 'echotide.micro.v1', 'echotide.tutorial.v1', 'echotide.microbe.v1', 'echotide.updates.v1'] as const;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const isMap = (v: unknown): v is { [k: string]: Json } => !!v && typeof v === 'object' && !Array.isArray(v);
export const read = (s: string | undefined): Json | undefined => { if (s === undefined) return undefined; try { return JSON.parse(s) as Json; } catch { return undefined; } };

/** Progress only goes up: the higher count, everything either has found, and for a choice (what is worn, how it looks) the one made in the first. */
export function merge(here: Json, there: Json): Json {
  if (typeof here === 'number' && typeof there === 'number') return Math.max(here, there);
  if (Array.isArray(here) && Array.isArray(there)) return [...new Set([...here, ...there])];
  if (isMap(here) && isMap(there)) return Object.fromEntries([...new Set([...Object.keys(here), ...Object.keys(there)])].map((k) => [k, !Object.hasOwn(here, k) ? there[k] : !Object.hasOwn(there, k) ? here[k] : merge(here[k], there[k])]));
  return here;
}

export function mergeProfiles(here: Record<string, string>, there: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of PROFILE_KEYS) {
    const text = (o: Record<string, string>) => (typeof o[k] === 'string' ? o[k] : undefined), a = text(here), b = text(there), x = read(a), y = read(b);
    if (x !== undefined && y !== undefined) out[k] = JSON.stringify(merge(x, y)); else { const v = x !== undefined ? a : y !== undefined ? b : a ?? b; if (v !== undefined) out[k] = v; }
  }
  return out;
}
