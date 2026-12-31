import { ALL_FORMS, type FormId } from '../core/forms';
import { cleanLevel, levelCost, TOP_LEVEL } from './stats';

const KEY = 'echotide.levels.v1';
export interface Level { level: number; /** Into this level. */ xp: number }
const FRESH: Level = { level: 1, xp: 0 };

/** Every animal's own level, 1 to 100, kept in this browser and in every save. */
export class CreatureLevels {
  private readonly m = new Map<FormId, Level>(); /** Rises with every change. */ version = 0;
  constructor() { try { this.take(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* private mode, or a damaged save */ } }
  private save() { this.version++; try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode */ } }
  /** Whichever is further on is kept. */
  private take(raw: unknown) {
    if (!raw || typeof raw !== 'object') return; for (const f of ALL_FORMS) {
      if (!Object.hasOwn(raw, f)) continue; const o = (raw as Record<string, Partial<Level> | null>)[f]; if (!o || typeof o !== 'object') continue; const level = cleanLevel(o.level), xp = level >= TOP_LEVEL || typeof o.xp !== 'number' || !(o.xp > 0) ? 0 : Math.min(o.xp, levelCost(level) - 1), was = this.of(f); if (level > was.level || (level === was.level && xp > was.xp)) this.m.set(f, { level, xp });
    }
  }
  absorb(raw: unknown) { this.take(raw); this.save(); }
  get data(): Partial<Record<FormId, Level>> { return Object.fromEntries([...this.m].map(([f, l]) => [f, { ...l }])); }
  of(f: FormId): Readonly<Level> { return this.m.get(f) ?? FRESH; }
  /** To the next level, 0..1. */ share(f: FormId) { const l = this.of(f); return l.level >= TOP_LEVEL ? 1 : l.xp / levelCost(l.level); }
  get best() { let n = 1; for (const l of this.m.values()) n = Math.max(n, l.level); return n; }
  /** How many have got at least this far. */ count(level: number) { let n = 0; for (const l of this.m.values()) if (l.level >= level) n++; return n; }
  /** @returns levels gained. */
  earn(f: FormId, n: number) {
    if (!(n > 0) || !Number.isFinite(n)) return 0; const l = { ...this.of(f) }, was = l.level; if (was >= TOP_LEVEL) return 0; l.xp += n; while (l.level < TOP_LEVEL && l.xp >= levelCost(l.level)) { l.xp -= levelCost(l.level); l.level++; } if (l.level >= TOP_LEVEL) l.xp = 0; this.m.set(f, l); this.save(); return l.level - was;
  }
  /** For review. */ set(f: FormId, level: number) { this.m.set(f, { level: cleanLevel(level), xp: 0 }); this.save(); return this.of(f); }
}
