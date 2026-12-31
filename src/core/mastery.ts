import { ALL_FORMS, type FormId } from './forms';

const KEY = 'echotide.mastery';
/** XP at which each rank begins. */
export const RANKS = [0, 60, 180, 420, 900] as const;
export const TOP = RANKS.length;
export const rankAt = (xp: number) => RANKS.reduce((r, at, i) => (xp >= at ? i + 1 : r), 1);
/** What a rank is worth. */
export const PERKS = { /** Share off every cooldown. */ cool: (r: number) => 0.06 * (r - 1), /** Share on every reach and pulse. */ reach: (r: number) => 0.1 * (r - 1), /** Strength of the iridescent sheen. */ sheen: (r: number) => (r < 2 ? 0 : 0.18 + 0.2 * (r - 2)) };
export const perkLine = (r: number) => (r < 2 ? 'Use abilities, chain them, hunt and survive to rank up' : `Cooldowns ${Math.round(PERKS.cool(r) * 100)}% shorter, reach ${Math.round(PERKS.reach(r) * 100)}% wider${r >= TOP ? ', full mastery sheen' : ', brighter sheen'}`);
export interface Standing { xp: number; rank: number; /** 0..1 of the way to the next rank. */ k: number; next: number | null }

/** How well the player knows each species. Kept between visits. */
export class Mastery {
  private readonly xp: Partial<Record<FormId, number>> = {};
  constructor() { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown; if (s && typeof s === 'object') for (const [f, v] of Object.entries(s)) if (typeof v === 'number' && Number.isFinite(v) && v > 0) this.xp[f as FormId] = v; } catch { /* private mode */ } }
  /** For a save file. Taking one in keeps the better of the two. */ get data() { return { ...this.xp }; }
  absorb(raw: unknown) { if (!raw || typeof raw !== 'object') return; for (const [f, v] of Object.entries(raw)) if (ALL_FORMS.includes(f as FormId) && typeof v === 'number' && Number.isFinite(v)) this.xp[f as FormId] = Math.max(this.xp[f as FormId] ?? 0, v); try { localStorage.setItem(KEY, JSON.stringify(this.xp)); } catch { /* private mode */ } }
  of(f: FormId): Standing { const xp = Math.floor(this.xp[f] ?? 0), rank = rankAt(xp), lo = RANKS[rank - 1], next = RANKS[rank] ?? null; return { xp, rank, next, k: next === null ? 1 : (xp - lo) / (next - lo) }; }
  /** @returns the new rank if this was enough for one, or 0. */
  earn(f: FormId, n: number) { const was = this.of(f).rank; this.xp[f] = (this.xp[f] ?? 0) + n; try { localStorage.setItem(KEY, JSON.stringify(this.xp)); } catch { /* private mode */ } const now = this.of(f).rank; return now > was ? now : 0; }
}
