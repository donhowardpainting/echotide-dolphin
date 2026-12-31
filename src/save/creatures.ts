import type { Genome } from '../core/genome';
import { checksum, decode, genomeOf, pack, unpack } from './codec';

/** Places on the shelf. */ export const SHELF = 6;
export type Shelf = (Genome | null)[];
export type GotCreature = { ok: true; genome: Genome } | { ok: false; error: string };
const KEY = 'echotide.creatures.v1', HEAD = 'CRTR1', LONGEST = 4000;

/** `CRTR1.<the design, as base64url JSON>.<checksum>`: one animal, and nothing about whoever made it. */
export function encodeCreature(g: Genome) { const body = pack(JSON.stringify(g)); return `${HEAD}.${body}.${checksum(HEAD + body)}`; }
/** Never throws. Takes a creature code, or a whole save code with a Lab animal in it. */
export function decodeCreature(code: unknown): GotCreature {
  const no = (error: string): GotCreature => ({ ok: false, error }); if (typeof code !== 'string' || !code.trim()) return no('Paste a creature code first'); const s = code.replace(/\s+/g, '');
  if (/^ECHO\d/.test(s)) { const d = decode(s); return !d.ok ? d : d.data.lab ? { ok: true, genome: d.data.lab.genome } : no('There is no Lab creature in that save'); }
  if (s.length > LONGEST) return no('That is too long to be a creature code'); const m = /^CRTR(\d+)\.([\w-]+)\.([0-9a-z]+)$/.exec(s); if (!m) return no(/^CRTR\d/.test(s) ? 'That creature code is incomplete. Copy all of it and try again' : 'That is not a creature code'); if (m[1] !== '1') return no('That code is from a different version of Echotide');
  if (checksum(HEAD + m[2]) !== m[3]) return no('That creature code is damaged. Copy all of it and try again'); try { const raw: unknown = JSON.parse(unpack(m[2])); return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ok: true, genome: genomeOf(raw) } : no('That creature code cannot be read'); } catch { return no('That creature code cannot be read'); }
}
const clean = (raw: unknown): Shelf => { const a = Array.isArray(raw) ? raw : []; return Array.from({ length: SHELF }, (_, i) => (a[i] && typeof a[i] === 'object' && !Array.isArray(a[i]) ? genomeOf(a[i]) : null)); };

/** The animals you have kept, to go back to or to breed something new from. */
export class Creatures {
  private a: Shelf = clean(null); onChange = () => {};
  constructor() { try { this.a = clean(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { /* private mode, or a damaged save */ } }
  /** @returns false if this browser would not keep it. */
  private save() { this.onChange(); try { localStorage.setItem(KEY, JSON.stringify(this.a)); return true; } catch { return false; } }
  get data(): Shelf { return structuredClone(this.a); } get slots(): readonly (Genome | null)[] { return this.a; }
  /** Those in a save go wherever there is room. Nothing here is written over, and nothing is kept twice. */
  absorb(raw: unknown) { if (!Array.isArray(raw)) return; const have = new Set(this.a.map((g) => JSON.stringify(g))); let n = 0; for (const g of clean(raw)) { const k = JSON.stringify(g), i = this.a.indexOf(null); if (!g || have.has(k) || i < 0) continue; have.add(k); this.a[i] = g; n++; } if (n) this.save(); }
  put(i: number, g: Genome) { if (!Number.isInteger(i) || i < 0 || i >= SHELF) return false; this.a[i] = genomeOf(g); return this.save(); }
  clear(i: number) { if (this.a[i]) { this.a[i] = null; this.save(); } }
}
