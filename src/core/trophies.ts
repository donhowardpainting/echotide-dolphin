import { BIOME_IDS, isBiome, type BiomeId } from './biomes';
import { COLLECTIBLES, LANDMARKS } from './collectibles';

const KEY = 'echotide.trophies';
export type Slot = 'trail' | 'aura' | 'crown' | 'title';
export const SLOTS: readonly Slot[] = ['trail', 'aura', 'crown', 'title'];
export type Stat = 'biomes' | 'leviathans' | 'rank' | 'abilities' | 'photos' | 'collectibles' | 'landmarks' | 'activities';
/** Kept by the explorer's log and only copied here, so they can be counted with everything else. */
export type Tally = Extract<Stat, 'collectibles' | 'landmarks' | 'activities'>;
export interface Milestone { id: string; stat: Stat; goal: number; name: string; does: string }
const M = (stat: Stat, goal: number, name: string, does: string): Milestone => ({ id: `${stat}-${goal}`, stat, goal, name, does });
/** Everything the Trophy Reef counts, in the order it grows. */
export const MILESTONES: readonly Milestone[] = [
  M('biomes', 1, 'First Waters', 'Discover 1 biome'), M('biomes', 2, 'Over the Edge', 'Discover 2 biomes'), M('biomes', 3, 'Far Swimmer', 'Discover 3 biomes'), M('biomes', 4, 'Whole Ocean', 'Discover all 4 biomes'),
  M('leviathans', 1, 'Giant Slayer', 'Defeat a Leviathan'), M('leviathans', 3, 'Tide Breaker', 'Defeat 3 Leviathans'), M('leviathans', 5, 'Apex of Apexes', 'Defeat 5 Leviathans'),
  M('rank', 2, 'Quick Study', 'Reach mastery rank 2'), M('rank', 3, 'One With It', 'Reach mastery rank 3'), M('rank', 5, 'True Master', 'Reach mastery rank 5'),
  M('abilities', 10, 'Warming Up', 'Land 10 abilities'), M('abilities', 50, 'Fluent', 'Land 50 abilities'), M('abilities', 200, 'Force of Nature', 'Land 200 abilities'),
  M('photos', 1, 'First Exposure', 'Snap a photo'), M('photos', 5, 'Reef Photographer', 'Snap 5 photos'), M('photos', 15, 'Blue Planet Crew', 'Snap 15 photos'),
  M('collectibles', 5, 'Shell Seeker', 'Find 5 hidden collectibles'), M('collectibles', 15, 'Treasure Hunter', 'Find 15 hidden collectibles'), M('collectibles', COLLECTIBLES.length, 'Master Explorer', `Find all ${COLLECTIBLES.length} hidden collectibles`),
  M('landmarks', 3, 'Landmark Pioneer', 'Discover 3 landmarks'), M('landmarks', 7, 'Wayfinder', 'Discover 7 landmarks'), M('landmarks', LANDMARKS.length, 'World Walker', `Discover all ${LANDMARKS.length} landmarks`),
  M('activities', 3, 'Wild at Heart', 'Complete 3 different activities'), M('activities', 12, 'Wild Virtuoso', 'Complete 12 different activities'), M('activities', 30, 'Every Skin', 'Complete 30 different activities'),
];
export interface Cosmetic { id: string; name: string; /** The milestone that opens it, or null for one everybody starts with. */ need: string | null; /** CSS for its swatch. */ swatch: string }
const C = (id: string, name: string, need: string | null, swatch: string): Cosmetic => ({ id, name, need, swatch });
export const COSMETICS: Record<Slot, readonly Cosmetic[]> = {
  trail: [C('bubble', 'Default Bubble Wake', null, 'radial-gradient(circle at 35% 30%, #fff, #9fdfe8 45%, #2c7d92)'), C('cyan', 'Cyan Biolume', null, 'linear-gradient(120deg, #6cf6ff, #0a6f8c)'), C('gold', 'Solar Gold', 'abilities-50', 'linear-gradient(120deg, #ffe08a, #e8871e)'), C('magenta', 'Abyssal Magenta', 'biomes-3', 'linear-gradient(120deg, #ff8be4, #7a1f9c)'), C('prism', 'Prismatic Reef', 'leviathans-3', 'linear-gradient(120deg, #ff6b8b, #ffd75e, #7be0a8, #6cc8ff, #b78cff)'), C('pearl', 'Pearl Shimmer Trail', 'collectibles-5', 'radial-gradient(circle at 35% 30%, #fff, #ffe3f4 40%, #b9d8ff 72%, #d8c4ff)')],
  aura: [C('none', 'None', null, 'rgba(247,251,249,.10)'), C('tidal', 'Tidal Shimmer', null, 'radial-gradient(circle, #0a3b52 42%, #6cf6ff)'), C('ember', 'Apex Ember', 'leviathans-1', 'radial-gradient(circle, #3b130a 42%, #ff7a2e)'), C('biolume', 'Biolume Pulse', 'biomes-4', 'radial-gradient(circle, #1b0a3b 42%, #ff5fd6)'), C('starlight', 'Starlight Iridescence', 'rank-5', 'radial-gradient(circle, #14183b 38%, #b78cff 60%, #fff3c4)'), C('compass', 'Explorer’s Compass Aura', 'landmarks-3', 'conic-gradient(#ffd98a, #0f6b6e 12% 25%, #ffd98a 25%, #0f6b6e 37% 50%, #ffd98a 50%, #0f6b6e 62% 75%, #ffd98a 75%, #0f6b6e 87%)')],
  crown: [C('none', 'None', null, 'rgba(247,251,249,.10)'), C('coral', 'Coral Crest', 'photos-1', 'linear-gradient(#ff9a7a, #d8433f)'), C('horns', 'Abyssal Horns', 'rank-3', 'linear-gradient(#8f7bff, #150c33)'), C('fin', 'Leviathan Fin Crown', 'leviathans-3', 'linear-gradient(#58f2ff, #0d4c63)'), C('halo', 'Golden Halo', 'leviathans-5', 'radial-gradient(circle, transparent 44%, #ffd75e 48% 62%, transparent 68%)'), C('sunburst', 'Sunburst Crown', 'collectibles-15', 'repeating-conic-gradient(#ffcf4a 0 14deg, #d9661e 14deg 30deg)')],
  title: [C('swimmer', 'Reef Swimmer', null, '#1fb6c1'), C('kelp', 'Kelp Pathfinder', 'biomes-2', '#4fb37a'), C('diver', 'Abyssal Diver', 'biomes-3', '#7a5be0'), C('slayer', 'Leviathan Slayer', 'leviathans-1', '#e0563b'), C('sovereign', 'Sovereign of the Tides', 'leviathans-5', '#e8a93a'), C('wild', 'Wild Sovereign', 'activities-12', '#3f9f5a')],
};
const START: Record<Slot, string> = { trail: 'bubble', aura: 'none', crown: 'none', title: 'swimmer' };
interface Saved { biomes: BiomeId[]; leviathans: number; rank: number; abilities: number; photos: number; collectibles: number; landmarks: number; activities: number; kills: Record<string, number>; granted: string[]; worn: Record<Slot, string> }
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** What has been done, what that has opened, and what is being worn. Kept between visits. */
export class Trophies {
  private readonly s: Saved = { biomes: [], leviathans: 0, rank: 1, abilities: 0, photos: 0, collectibles: 0, landmarks: 0, activities: 0, kills: {}, granted: [], worn: { ...START } };
  onMilestone: (m: Milestone, opened: { slot: Slot; item: Cosmetic }[]) => void = () => {}; onWear = () => {}; /** Rises with every change, so a panel knows when to redraw. */ version = 0;
  constructor() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved> | null; if (o && typeof o === 'object') {
        const s = this.s; if (Array.isArray(o.biomes)) s.biomes = BIOME_IDS.filter((b) => (o.biomes as unknown[]).includes(b)); s.leviathans = count(o.leviathans); s.rank = Math.min(5, Math.max(1, count(o.rank))); s.abilities = count(o.abilities); s.photos = count(o.photos); /* saves from before version 11 have none of these */ for (const k of ['collectibles', 'landmarks', 'activities'] as const) s[k] = count(o[k]);
        if (o.kills && typeof o.kills === 'object') for (const [k, v] of Object.entries(o.kills)) s.kills[k] = count(v); if (Array.isArray(o.granted)) s.granted = o.granted.filter((g): g is string => typeof g === 'string'); for (const k of SLOTS) { const w = o.worn?.[k]; if (typeof w === 'string' && this.has(k, w)) s.worn[k] = w; }
      }
    } catch { /* private mode, or somebody else's data */ }
  }
  private save() { this.version++; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private mode */ } }
  /** For a save file. Taking one in keeps whatever is higher, opens whatever it had open, and wears what it wore. */ get data(): Saved { return structuredClone(this.s); }
  absorb(raw: unknown) {
    if (!raw || typeof raw !== 'object') return; const o = raw as Partial<Saved>, s = this.s; if (Array.isArray(o.biomes)) for (const b of BIOME_IDS) if (o.biomes.includes(b) && !s.biomes.includes(b)) s.biomes.push(b); for (const k of ['leviathans', 'abilities', 'photos', 'collectibles', 'landmarks', 'activities'] as const) s[k] = Math.max(s[k], count(o[k])); s.rank = Math.min(5, Math.max(s.rank, count(o.rank)));
    if (o.kills && typeof o.kills === 'object') for (const [k, v] of Object.entries(o.kills)) if (/^[a-z-]{1,24}$/.test(k)) s.kills[k] = Math.max(s.kills[k] ?? 0, count(v)); if (Array.isArray(o.granted)) for (const g of o.granted) if (typeof g === 'string' && !s.granted.includes(g) && SLOTS.some((k) => COSMETICS[k].some((c) => `${k}:${c.id}` === g))) s.granted.push(g);
    for (const k of SLOTS) { const w = o.worn?.[k]; if (typeof w === 'string' && this.has(k, w)) s.worn[k] = w; } this.save(); this.onWear();
  }
  value(k: Stat) { return k === 'biomes' ? this.s.biomes.length : this.s[k]; }
  done(m: Milestone) { return this.value(m.stat) >= m.goal; }
  get earned() { return MILESTONES.filter((m) => this.done(m)).length; } get kills() { return { ...this.s.kills }; } get biomes(): readonly BiomeId[] { return this.s.biomes; } get worn(): Readonly<Record<Slot, string>> { return this.s.worn; }
  item(slot: Slot, id = this.s.worn[slot]) { return COSMETICS[slot].find((c) => c.id === id) ?? COSMETICS[slot][0]; }
  has(slot: Slot, id: string) { const c = COSMETICS[slot].find((k) => k.id === id); if (!c) return false; if (!c.need || this.s.granted.includes(`${slot}:${id}`)) return true; const m = MILESTONES.find((k) => k.id === c.need); return !!m && this.done(m); }
  /** @returns false if it is still locked. */
  wear(slot: Slot, id: string) { if (!this.has(slot, id)) return false; if (this.s.worn[slot] !== id) { this.s.worn[slot] = id; this.save(); this.onWear(); } return true; }
  /** Open one without earning it; for review tools. */
  grant(slot: Slot, id: string) { if (!COSMETICS[slot].some((c) => c.id === id)) return false; if (!this.has(slot, id)) { this.s.granted.push(`${slot}:${id}`); this.save(); } return true; }
  private change(f: () => void) { const was = MILESTONES.filter((m) => this.done(m)); f(); this.save(); for (const m of MILESTONES) if (!was.includes(m) && this.done(m)) this.onMilestone(m, SLOTS.flatMap((slot) => COSMETICS[slot].filter((c) => c.need === m.id).map((item) => ({ slot, item })))); }
  biome(b: BiomeId) { if (!isBiome(b) || this.s.biomes.includes(b)) return false; this.change(() => this.s.biomes.push(b)); return true; }
  ability() { this.change(() => this.s.abilities++); } photo() { this.change(() => this.s.photos++); return this.s.photos; }
  rank(r: number) { if (r > this.s.rank) this.change(() => { this.s.rank = Math.min(5, r); }); }
  /** Bring one of the explorer's counts up to date. It never goes down, so nothing earned is taken away. */ tally(k: Tally, n: number) { if (n > this.s[k]) this.change(() => { this.s[k] = n; }); }
  slay(kind: string) { this.change(() => { this.s.leviathans++; this.s.kills[kind] = (this.s.kills[kind] ?? 0) + 1; }); return this.s.leviathans; }
  get state() { return { biomes: [...this.s.biomes], leviathans: this.s.leviathans, rank: this.s.rank, abilities: this.s.abilities, photos: this.s.photos, collectibles: this.s.collectibles, landmarks: this.s.landmarks, activities: this.s.activities, kills: this.kills, worn: { ...this.s.worn }, earned: this.earned, of: MILESTONES.length, unlocked: SLOTS.flatMap((k) => COSMETICS[k].filter((c) => this.has(k, c.id)).map((c) => `${k}:${c.id}`)) }; }
}
