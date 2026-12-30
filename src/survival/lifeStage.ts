/** Where an animal has got to in growing up: written by whatever feature runs metamorphosis, read by predators, kept in every save. */
export interface LifeStage { stageId: string; /** 0..1 of the way to the next. */ progress: number; species?: string }

export function cleanStage(v: unknown): LifeStage | null {
  if (!v || typeof v !== 'object') return null; const o = v as Record<string, unknown>; if (typeof o.stageId !== 'string' || !o.stageId || o.stageId.length > 64) return null;
  const n = Number(o.progress), s: LifeStage = { stageId: o.stageId, progress: Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0 }; if (typeof o.species === 'string' && o.species && o.species.length <= 64) s.species = o.species; return s;
}

/** How much more a predator fancies each stage. Unlisted stages, and grown animals, count as 1. */
const TENDER: Record<string, number> = { egg: 1.5, larva: 1.6, hatchling: 1.6, paralarva: 1.6, caterpillar: 1.5, nymph: 1.4, chrysalis: 1.2, pup: 1.35, calf: 1.35, chick: 1.4, juvenile: 1.3 };

/** The one place a life stage is kept. A feature calls `set` as it goes, and `onRestore` to be told when a save brings one back. */
class LifeStages {
  private now: LifeStage | null = null; private readonly subs = new Set<(s: LifeStage | null) => void>();
  get current() { return this.now; }
  /** For `lifeStageMultiplier`. Replace it to use other numbers. */ multiplier: (s: LifeStage | null) => number = (s) => (s && Object.hasOwn(TENDER, s.stageId) ? TENDER[s.stageId] : 1);
  set(s: LifeStage | null) { this.now = cleanStage(s); return this.now; }
  restore(s: LifeStage | null) { this.set(s); for (const f of this.subs) f(this.now); }
  onRestore(f: (s: LifeStage | null) => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
}
export const lifeStages = new LifeStages();
