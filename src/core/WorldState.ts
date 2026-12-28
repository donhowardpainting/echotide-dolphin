import type { Vector3 } from 'three';
import type { WorldId } from './forms';
import { G } from './globals';
import { clamp, damp } from './math';
import { SWELL } from '../worlds/Waves';

export type Element = 'P' | 'Fe' | 'C' | 'Au';
export const ELEMENTS: readonly Element[] = ['P', 'Fe', 'C', 'Au'];
export type ClimateMode = 'temperate' | 'ice' | 'tropical';
export type Mutation = 'quantum' | 'tidal' | 'nova' | 'apex';
export const MUTATIONS: Record<Mutation, { name: string; how: string; does: string }> = {
  quantum: { name: 'Quantum Bioluminescence', how: 'Forge phosphorus', does: 'Sonar reaches half as far again' },
  tidal: { name: 'Tidal Lock', how: 'Pull the Moon close', does: 'Leaps carry a third higher' },
  nova: { name: 'Supernova Heart', how: 'Land a solar flare or a supernova', does: 'Dash recharges twice as fast' },
  apex: { name: 'Apex Pack', how: 'Save a podmate or take back your Echo Mark', does: 'Allies hit harder and come from further away' },
};
/** What another scale is doing to the living world, for the badge. */
export interface Effect { id: 'bio' | 'vents' | 'apex' | 'gold' | 'moon' | 'storm' | 'ember' | 'quake' | 'ice' | 'tropic' | 'aurora' | 'abyss'; label: string; from: 'Atom' | 'Planet' | 'Star' | 'You' }
/** Eased amounts, 0..1: what is drawn and felt, as opposed to what was asked for. */
const EASED = ['bio', 'vents', 'apex', 'moon', 'storm', 'ember', 'quake', 'ice', 'tropic', 'aurora', 'abyss'] as const; type Eased = (typeof EASED)[number];
/** Seconds that passing things last. */
const LAST = { flare: 90, ember: 45, quake: 16, relic: 240 } as const;
const PING = { speed: 27, life: 7.5 };

/**
 * One state shared by every scale. The atom, the planet and the star write what has been done to them; the sea, the savanna and the
 * Cretaceous read what that means for their light, water, animals and air. Untouched, it changes nothing at all.
 */
export class WorldState {
  readonly forged: Record<Element, number> = { P: 0, Fe: 0, C: 0, Au: 0 };
  /** 0 far .. 1 as close as it will come. */ moon = 0; hurricane = false; climate: ClimateMode = 'temperate'; rifts = 0; meteors = 0; flares = 0; supernovas = 0; /** Cosmic gold still falling through the atom, and pieces of it caught. */ rain = 0; gold = 0; /** Deepest swell asked for by hand. */ rogue = false;
  abyss = false; god = false; ward = false; haste = false; readonly earned = new Set<Mutation>();
  readonly fx: Record<Eased, number> = Object.fromEntries(EASED.map((k) => [k, 0])) as Record<Eased, number>;
  private left = { flare: 0, ember: 0, quake: 0, relic: 0 }; /** The last acoustic front: radius, or -1, and how bright its wake still is. */ readonly echo = { r: -1, k: 0, t: 99, n: 0 }; /** Lightning, and the flash of an impact. */ flash = 0; private bolt = 4; /** Goes up whenever anything is switched, so the HUD need not compare. */ version = 0;
  onMutation = (_: Mutation) => {}; onThunder = () => {};

  // ------------------------------------------------------------ what each scale does
  forge(e: Element) { this.forged[e]++; this.version++; if (e === 'P') this.earn('quantum'); if (e === 'Au') { this.left.relic = LAST.relic; this.left.flare = Math.max(this.left.flare, LAST.flare); this.earn('nova'); } }
  pullMoon(d: number) { const was = this.moon; this.moon = clamp(this.moon + d, 0, 1); if (this.moon !== was && (this.moon > 0.5) !== (was > 0.5)) this.version++; if (this.moon > 0.5) this.earn('tidal'); return this.moon; }
  tides(on = !this.rogue) { this.rogue = on; this.version++; if (on) this.earn('tidal'); return on; }
  storm(on = !this.hurricane) { this.hurricane = on; this.version++; return on; }
  meteor() { this.meteors++; this.left.ember = LAST.ember; this.version++; }
  crack() { this.rifts++; this.left.quake = LAST.quake; this.version++; }
  setClimate(c: ClimateMode) { this.climate = this.climate === c ? 'temperate' : c; this.version++; return this.climate; }
  flare() { this.flares++; this.left.flare = LAST.flare; this.version++; this.earn('nova'); }
  supernova() { this.supernovas++; this.rain = Math.max(this.rain, 12); this.left.flare = LAST.flare; this.version++; this.earn('nova'); }
  catchGold() { this.gold++; this.rain = Math.max(0, this.rain - 1); this.version++; }
  dark(on = !this.abyss) { this.abyss = on; this.version++; return on; }
  earn(m: Mutation) { if (this.earned.has(m)) return; this.earned.add(m); this.version++; this.onMutation(m); }
  /** God mode lends every mutation while it is on, and takes back only what was never earned. */
  has(m: Mutation) { return this.god || this.earned.has(m); }
  setGod(on = !this.god) { this.god = on; if (!on) this.ward = this.haste = false; this.version++; return on; }
  /** A sound sent out in the dark. */
  ping(at: Vector3) { G.uSonar.value.set(at.x, at.y, at.z, 0.01); this.echo.r = 0.01; this.echo.t = 0; this.echo.k = 1; this.echo.n++; }

  // ------------------------------------------------------------ what that means below
  /** Energy from the star, or from a relic made of what it threw off. */ get charged() { return this.left.flare > 0 || this.left.relic > 0; }
  get swell() { return 1 + this.fx.moon * 3.4 + this.fx.storm * 1.5; }
  get speed() { return (this.charged ? 1.14 : 1) * (this.haste ? 1.7 : 1); }
  get recharge() { return (this.charged ? 1.6 : 1) * (this.has('nova') ? 2 : 1) * (this.haste ? 3 : 1); }
  get sonar() { return (this.fx.bio > 0.3 ? 1.35 : 1) * (this.charged ? 1.3 : 1) * (this.has('quantum') ? 1.5 : 1); }
  get leap() { return (1 + this.fx.moon * 0.35) * (this.has('tidal') ? 1.16 : 1) * (this.haste ? 1.2 : 1); }
  /** How much bigger the top predators are. */ get grow() { return 1 + this.fx.apex * 0.32; }
  get effects(): Effect[] {
    const o: Effect[] = [], add = (on: boolean, id: Effect['id'], label: string, from: Effect['from']) => { if (on) o.push({ id, label, from }); };
    add(this.abyss, 'abyss', 'Abyssal dark', 'You'); add(this.forged.P > 0, 'bio', 'Neon night reef', 'Atom'); add(this.forged.Fe > 0 || this.rifts > 0, 'vents', 'Seafloor vents', this.forged.Fe ? 'Atom' : 'Planet'); add(this.forged.C > 0, 'apex', 'Giant apex', 'Atom'); add(this.left.relic > 0, 'gold', 'Cosmic relic', 'Star');
    add(this.moon > 0.3 || this.rogue, 'moon', 'Rogue tides', 'Planet'); add(this.hurricane, 'storm', 'Hurricane', 'Planet'); add(this.left.ember > 0, 'ember', 'Meteor ash', 'Planet'); add(this.left.quake > 0, 'quake', 'Tremors', 'Planet'); add(this.climate === 'ice', 'ice', 'Ice age', 'Planet'); add(this.climate === 'tropical', 'tropic', 'Tropical bloom', 'Planet'); add(this.left.flare > 0, 'aurora', 'Aurora charge', 'Star'); return o;
  }
  private want(): Record<Eased, number> {
    const L = this.left, f = this.forged; return { bio: f.P ? 1 : 0, vents: f.Fe || this.rifts ? 1 : 0, apex: f.C ? Math.min(1, 0.75 + f.C * 0.25) : 0, moon: Math.max(this.moon, this.rogue ? 1 : 0), storm: this.hurricane ? 1 : 0, ember: clamp(L.ember / 12, 0, 1), quake: clamp(L.quake / 5, 0, 1), ice: this.climate === 'ice' ? 1 : 0, tropic: this.climate === 'tropical' ? 1 : 0, aurora: clamp(L.flare / 20, 0, 1), abyss: this.abyss ? 1 : 0 };
  }
  step(dt: number) {
    const L = this.left, w = this.want(); for (const k of EASED) { this.fx[k] = damp(this.fx[k], w[k], k === 'abyss' ? 2.6 : k === 'moon' ? 0.9 : 1.3, dt); if (Math.abs(this.fx[k] - w[k]) < 0.002) this.fx[k] = w[k]; }
    for (const k of ['flare', 'ember', 'quake', 'relic'] as const) if (L[k] > 0 && (L[k] = Math.max(0, L[k] - dt)) === 0) this.version++;
    const e = this.echo; e.t += dt; if (e.r >= 0) { e.r += PING.speed * dt; e.k = Math.pow(Math.max(0, 1 - e.t / PING.life), 1.3); if (e.t > PING.life) { e.r = -1; e.k = 0; } } this.flash = damp(this.flash, 0, 6, dt); if (this.flash < 0.004) this.flash = 0;
    if (this.fx.storm > 0.4 && (this.bolt -= dt) < 0) { this.bolt = 3 + (Math.sin(G.uTime.value * 91.7) * 0.5 + 0.5) * 6; this.flash = Math.max(this.flash, 0.9); this.onThunder(); } SWELL.set(this.swell);
  }
  /** Be at once what it would settle into. */
  settle() { Object.assign(this.fx, this.want()); SWELL.set(this.swell); }
  /** Hand the shaders this moment, as it looks from one particular world. Phosphorus is for the sea; the rest reaches everywhere alive. */
  bind(w: WorldId | 'none') {
    const f = this.fx, live = w === 'ocean' || w === 'savanna' || w === 'cretaceous', [a, b, c] = G.uWild.value; if (!live) { a.set(0, 0, 0, 0); b.set(0, 0, 0, 0); c.set(0, 0, 0, 0); G.uSonar.value.w = -1; return; }
    const bio = w === 'ocean' ? f.bio : 0; a.set(bio, bio * 0.86, f.abyss, f.storm); b.set(f.ember, f.ice, f.tropic, f.aurora); c.set(f.moon, f.quake, this.flash, 0); G.uSonar.value.w = this.echo.r; G.uSonarK.value = this.echo.k * f.abyss;
    if (w === 'ocean') return; const A = G.uAir.value, mix = (r: number, g: number, bl: number, k: number) => { A.x += (r - A.x) * k; A.y += (g - A.y) * k; A.z += (bl - A.z) * k; }; // the land eras colour their own haze every frame, so it is tinted after they have
    mix(0.62, 0.74, 0.88, f.ice * 0.8); mix(0.92, 0.62, 0.44, f.tropic * 0.35); mix(0.16, 0.19, 0.22, f.storm * 0.85); mix(0.62, 0.17, 0.05, f.ember * 0.75); mix(0.05, 0.14, 0.16, f.aurora * 0.6); mix(0.001, 0.003, 0.006, f.abyss * 0.99); A.w *= 1 + f.ice * 0.9 + f.storm * 0.8 + f.ember * 0.7;
  }
  /** Everything as it was before anyone meddled. Mutations already earned are kept unless `all`. */
  calm(all = false) {
    for (const e of ELEMENTS) this.forged[e] = 0; this.moon = this.rifts = this.rain = this.gold = 0; this.hurricane = this.rogue = this.abyss = false; this.climate = 'temperate'; this.left = { flare: 0, ember: 0, quake: 0, relic: 0 }; this.version++;
    if (!all) return; this.meteors = this.flares = this.supernovas = 0; this.god = this.ward = this.haste = false; this.earned.clear(); this.flash = 0; this.bolt = 4; Object.assign(this.echo, { r: -1, k: 0, t: 99, n: 0 }); G.uSonar.value.w = -1; this.settle();
  }
}
/** The one there is. */
export const world = new WorldState();
