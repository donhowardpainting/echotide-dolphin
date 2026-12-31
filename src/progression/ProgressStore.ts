import { TOP_LEVEL, cleanLevel } from './stats';
import { ALL_DAILY, BADGES, DERIVED, isDay, LADDER_QUESTS, METRICS, SKINS, TRAILS, type Metric } from './quests';

const KEY = 'echotide.progress.v1';
/** Experience from one player level to the next. */ export const playerCost = (level: number) => 40 + 15 * level;
interface Saved { level: number; xp: number; /** How many ever, and which ones for what only counts once each. */ totals: Partial<Record<Metric, number>>; seen: Partial<Record<Metric, string[]>>; day: string; today: Partial<Record<Metric, number>>; todaySeen: Partial<Record<Metric, string[]>>; /** Quests collected: adventures ever, and dailies today. */ claimed: string[]; dailies: string[]; badges: string[]; skin: string; trail: string; intro: boolean }
const blank = (): Saved => ({ level: 1, xp: 0, totals: {}, seen: {}, day: '', today: {}, todaySeen: {}, claimed: [], dailies: [], badges: [], skin: 'natural', trail: 'reef', intro: false });
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, 1e9) : 0);
const words = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && /^[\w:-]{1,40}$/.test(s)).slice(0, 200) : []);
const join = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])].slice(0, 200);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** The player's own level, everything counted, quests collected, badges, and what is worn. */
export class ProgressStore {
  readonly s = blank(); version = 0; private late = false;
  constructor() { try { this.take(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { /* private mode, or a damaged save */ } }
  save() { this.version++; this.late = false; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private mode */ } }
  /** Written if anything small has changed since the last time. */ flush() { if (this.late) this.save(); }
  get data(): Saved { return structuredClone(this.s); }
  /** Add another save to this one: the higher of every count, and all of every list. */
  absorb(raw: unknown) { this.take(raw); this.save(); }
  private take(raw: unknown) {
    if (!raw || typeof raw !== 'object') return; const o = raw as Partial<Saved>, s = this.s, level = cleanLevel(o.level), xp = level >= TOP_LEVEL ? 0 : Math.min(count(o.xp), playerCost(level) - 1); if (level > s.level || (level === s.level && xp > s.xp)) { s.level = level; s.xp = xp; }
    const later = isDay(o.day) && o.day > s.day, same = isDay(o.day) && o.day === s.day; if (later) { s.day = o.day!; s.today = {}; s.todaySeen = {}; s.dailies = []; }
    for (const m of METRICS) { if (DERIVED.has(m)) continue; const n = Math.max(s.totals[m] ?? 0, count(obj(o.totals)[m])), k = join(s.seen[m] ?? [], words(obj(o.seen)[m])); if (n) s.totals[m] = n; if (k.length) { s.seen[m] = k; s.totals[m] = Math.max(s.totals[m] ?? 0, k.length); } if (!later && !same) continue; const t = Math.max(s.today[m] ?? 0, count(obj(o.today)[m])), q = join(s.todaySeen[m] ?? [], words(obj(o.todaySeen)[m])); if (t) s.today[m] = t; if (q.length) { s.todaySeen[m] = q; s.today[m] = Math.max(s.today[m] ?? 0, q.length); } }
    s.claimed = join(s.claimed, words(o.claimed).filter((id) => LADDER_QUESTS.some((q) => q.id === id))); if (later || same) s.dailies = join(s.dailies, words(o.dailies).filter((id) => ALL_DAILY.some((q) => q.id === id))); s.badges = join(s.badges, words(o.badges).filter((id) => BADGES.some((b) => b.id === id))); if (SKINS.some((k) => k.id === o.skin)) s.skin = o.skin!; if (TRAILS.some((k) => k.id === o.trail)) s.trail = o.trail!; s.intro ||= o.intro === true;
  }
  /** Count something. With a `key`, only the first of each counts: once ever, and once more every day. @returns whether anything changed. */
  note(m: Metric, n: number, key?: string) {
    const s = this.s; if (!(n > 0) || !Number.isFinite(n)) return false; if (key === undefined) { s.totals[m] = (s.totals[m] ?? 0) + n; s.today[m] = (s.today[m] ?? 0) + n; this.late = true; return true; }
    let hit = false; for (const [set, sum] of [[s.seen, s.totals], [s.todaySeen, s.today]] as const) { const l = (set[m] ??= []); if (l.includes(key) || l.length >= 200) continue; l.push(key); sum[m] = Math.max((sum[m] ?? 0) + 1, l.length); hit = true; } if (hit) this.late = true; return hit;
  }
  get share() { return this.s.level >= TOP_LEVEL ? 1 : this.s.xp / playerCost(this.s.level); }
  /** @returns levels gained. */
  earn(n: number) { const s = this.s, was = s.level; if (!(n > 0) || !Number.isFinite(n) || was >= TOP_LEVEL) return 0; s.xp += n; while (s.level < TOP_LEVEL && s.xp >= playerCost(s.level)) { s.xp -= playerCost(s.level); s.level++; } if (s.level >= TOP_LEVEL) s.xp = 0; this.late = true; this.version++; return s.level - was; }
  /** A new day: yesterday's counts are put away. */ turn(day: string) { const s = this.s; s.day = day; s.today = {}; s.todaySeen = {}; s.dailies = []; this.save(); }
}
