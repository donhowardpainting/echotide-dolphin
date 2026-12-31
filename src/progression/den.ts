import { COLLECTIBLES } from '../core/collectibles';
import { BADGES, type Gate } from './quests';

export const DEN = { cols: 7, rows: 4 } as const;
export const THEMES = [['lagoon', 'Lagoon'], ['dusk', 'Sunset'], ['deep', 'Deep Glow']] as const; export type Theme = (typeof THEMES)[number][0];
export type DenKind = 'treasure' | 'plant' | 'trophy';
export interface DenItem { id: string; name: string; kind: DenKind; /** Which picture; see denArt.ts. */ art: string; color: string; /** How many may be out at once. */ most: number; gate: Gate; /** What has to have been found or earned. */ from?: string }
const P = (id: string, name: string, art: string, color: string, gate: Gate = null): DenItem => ({ id, name, kind: 'plant', art, color, most: 3, gate });
export const DEN_ITEMS: readonly DenItem[] = [
  P('coral-pink', 'Pink Coral', 'coral', '#ff7d9c'), P('coral-fan', 'Fan Coral', 'fan', '#ffa64d'), P('mushroom', 'Glowing Mushroom', 'mushroom', '#6cf6ff'), P('seagrass', 'Seagrass', 'grass', '#59d68a'), P('coral-blue', 'Blue Coral', 'coral', '#5aa8ff', { by: 'quests', n: 2 }), P('mushroom-violet', 'Violet Mushroom', 'mushroom', '#c58bff', { by: 'quests', n: 4 }), P('mushroom-gold', 'Golden Mushroom', 'mushroom', '#ffd75e', { by: 'player', n: 5 }), P('anemone', 'Anemone', 'anemone', '#ff8be4', { by: 'player', n: 3 }), P('lantern', 'Jelly Lantern', 'jelly', '#9fe0ff', { by: 'player', n: 7 }),
  ...COLLECTIBLES.map((c): DenItem => ({ id: `c:${c.id}`, name: c.name, kind: 'treasure', art: c.shape, color: c.color, most: 1, gate: null, from: c.id })),
  ...BADGES.map((b): DenItem => ({ id: `b:${b.id}`, name: `${b.name} Trophy`, kind: 'trophy', art: 'trophy', color: b.color, most: 1, gate: null, from: b.id })),
];
const BY = new Map(DEN_ITEMS.map((d) => [d.id, d])); export const denItem = (id: string) => BY.get(id);

const KEY = 'echotide.den.v1';
export interface Placed { id: string; x: number; y: number }
export interface DenData { theme: Theme; items: Placed[] }
const spot = (v: unknown, n: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n;
/** Whatever of this makes sense: things that exist, in places that exist, one to a place. */
export function cleanDen(raw: unknown): DenData | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as DenData).items)) return null; const o = raw as DenData, items: Placed[] = [], used = new Set<number>(), out = new Map<string, number>();
  for (const p of o.items.slice(0, 200)) { if (!p || typeof p !== 'object' || !spot(p.x, DEN.cols) || !spot(p.y, DEN.rows)) continue; const d = typeof p.id === 'string' ? denItem(p.id) : undefined, k = p.y * DEN.cols + p.x, n = d ? out.get(d.id) ?? 0 : 0; if (!d || used.has(k) || n >= d.most) continue; used.add(k); out.set(d.id, n + 1); items.push({ id: d.id, x: p.x, y: p.y }); }
  return { theme: THEMES.some(([t]) => t === o.theme) ? o.theme : 'lagoon', items };
}

/** The Home Den: what has been put where. A save brings its own arrangement back, since two of them cannot be added together. */
export class Den {
  private d: DenData = { theme: 'lagoon', items: [] }; version = 0; onChange = () => {};
  constructor() { try { this.d = cleanDen(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? this.d; } catch { /* private mode, or a damaged save */ } }
  private save() { this.version++; try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* private mode */ } this.onChange(); }
  get data(): DenData { return structuredClone(this.d); } absorb(raw: unknown) { const d = cleanDen(raw); if (d) { this.d = d; this.save(); } }
  get items(): readonly Placed[] { return this.d.items; } get theme() { return this.d.theme; } set theme(t: Theme) { if (THEMES.some(([k]) => k === t)) { this.d.theme = t; this.save(); } }
  at(x: number, y: number) { return this.d.items.find((p) => p.x === x && p.y === y) ?? null; } out(id: string) { return this.d.items.filter((p) => p.id === id).length; }
  /** Put one more of these here. What was there goes back in the box. @returns false if there is no such place, thing, or any left. */
  place(id: string, x: number, y: number) { const d = denItem(id); if (!d || !spot(x, DEN.cols) || !spot(y, DEN.rows)) return false; const was = this.at(x, y); if (this.out(id) - Number(was?.id === id) >= d.most) return false; this.d.items = this.d.items.filter((p) => p !== was); this.d.items.push({ id, x, y }); this.save(); return true; }
  /** Two things change places if both spots are taken. */
  move(from: [number, number], to: [number, number]) { const a = this.at(...from), b = this.at(...to); if (!a || !spot(to[0], DEN.cols) || !spot(to[1], DEN.rows)) return false; if (a === b) return true; if (b) [b.x, b.y] = from; [a.x, a.y] = to; this.save(); return true; }
  take(x: number, y: number) { const p = this.at(x, y); if (!p) return false; this.d.items = this.d.items.filter((k) => k !== p); this.save(); return true; }
  clear() { this.d.items = []; this.save(); }
}
