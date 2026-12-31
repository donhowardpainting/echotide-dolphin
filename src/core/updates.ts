/** What each update brought, what the player has already seen of it, and what they have tried. */
export const UPDATE = '13';
export type FeatureId = 'microbe' | 'lab' | 'travel' | 'ai';
export interface Feature { id: FeatureId; title: string; /** A few words, for the line in the HUD. */ short: string; say: string; /** What is new in this update, rather than lately. */ fresh?: boolean }
/** Newest first: it is also the order they are suggested in. */
export const FEATURES: readonly Feature[] = [
  { id: 'microbe', title: 'Become a Bacterium', short: 'Become a bacterium', say: 'Shrink down and dive inside a living whale. Ride the blood, dodge hungry immune cells, and grow a glowing colony.', fresh: true },
  { id: 'lab', title: 'Bigger Creature Lab', short: 'Build a creature', say: 'Mix wings, fins and claws. Paint it, save it, and let it loose. Microbes have a page of their own now.' },
  { id: 'travel', title: 'Travel the Whole Ocean', short: 'Sail to another sea', say: 'Open the World Map, choose a sea, and swim all the way there.' },
  { id: 'ai', title: 'Animals That Learned to Swim', short: 'Meet a clever animal', say: 'These animals practised millions of times to learn how to move. Go and swim with one.' },
];
export const isFeature = (s: unknown): s is FeatureId => FEATURES.some((f) => f.id === s);

export const UPDATES_KEY = 'echotide.updates.v1';
/** Lists only ever grow, so two saves can always be added together. */
export interface UpdatesData { seen: string[]; tried: FeatureId[]; dismissed: FeatureId[] }

/** Which update cards have been read, which features have been tried, and which suggestions were sent away. Kept in this browser, in every save and in the account. */
export class Updates {
  private readonly seen = new Set<string>(); private readonly did = new Set<FeatureId>(); private readonly gone = new Set<FeatureId>(); private readonly subs = new Set<() => void>();
  constructor() { try { this.take(JSON.parse(localStorage.getItem(UPDATES_KEY) ?? 'null')); } catch { /* private mode, or a damaged save */ } }
  private take(raw: unknown) {
    if (!raw || typeof raw !== 'object') return; const o = raw as Record<string, unknown>, list = (v: unknown) => (Array.isArray(v) ? v : []);
    for (const v of list(o.seen).slice(0, 60)) if (typeof v === 'string' && /^[\w.]{1,12}$/.test(v)) this.seen.add(v); for (const v of list(o.tried)) if (isFeature(v)) this.did.add(v); for (const v of list(o.dismissed)) if (isFeature(v)) this.gone.add(v);
  }
  private save() { try { localStorage.setItem(UPDATES_KEY, JSON.stringify(this.data)); } catch { /* private mode */ } for (const f of this.subs) f(); }
  get data(): UpdatesData { return { seen: [...this.seen], tried: [...this.did], dismissed: [...this.gone] }; }
  /** Another save, added to this one. */ absorb(raw: unknown) { this.take(raw); this.save(); }
  onChange(f: () => void) { this.subs.add(f); }
  /** The card for this version has been shown. */ get read() { return this.seen.has(UPDATE); } markRead() { if (this.read) return; this.seen.add(UPDATE); this.save(); }
  tried(id: FeatureId) { return this.did.has(id); } try(id: FeatureId) { if (this.did.has(id)) return; this.did.add(id); this.save(); }
  /** Worth a badge: not tried, and not sent away. */ isNew(id: FeatureId) { return !this.did.has(id) && !this.gone.has(id); } get any() { return FEATURES.some((f) => this.isNew(f.id)); }
  dismiss(id: FeatureId) { if (this.gone.has(id)) return; this.gone.add(id); this.save(); }
  /** The next thing to try, if there is one. */ get next(): Feature | null { return FEATURES.find((f) => this.isNew(f.id)) ?? null; }
  /** For review: as if none of it had ever been seen. */ reset() { this.seen.clear(); this.did.clear(); this.gone.clear(); this.save(); }
}
export const updates = new Updates();
