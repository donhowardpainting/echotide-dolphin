import { Color, InstancedMesh, Matrix4, OctahedronGeometry, Quaternion, SphereGeometry, Vector3, type PerspectiveCamera, type Scene, type ShaderMaterial } from 'three';
import { clamp, damp, rng, TAU, type Rng } from '../core/math';
import { ELEMENTS, world, type Element } from '../core/WorldState';
import { CosmicFx } from './CosmicFx';

export type Kind = 'proton' | 'neutron' | 'electron';
const KINDS: readonly Kind[] = ['proton', 'neutron', 'electron'], TINT: Record<Kind, [string, string]> = { proton: ['#FFB84D', '#FF7A1E'], neutron: ['#F7FBF9', '#9FE4EE'], electron: ['#6CF6FF', '#38B6FF'] };
/** What each element costs to forge out of the charge you have built, its colour, and what it does. */
export const RECIPES: Record<Element, { name: string; cost: number; gold: number; color: string; does: string }> = {
  P: { name: 'Phosphorus', cost: 0.4, gold: 0, color: '#5CFFD0', does: 'The reef above lights up neon, and sonar carries further' },
  Fe: { name: 'Iron', cost: 0.5, gold: 0, color: '#FF6A2A', does: 'Hot vents open on the seafloor. Ride them to rise and recharge' },
  C: { name: 'Carbon', cost: 0.3, gold: 0, color: '#C58BFF', does: 'Apex animals grow a third larger in every era' },
  Au: { name: 'Cosmic gold', cost: 0.6, gold: 3, color: '#FFD75E', does: 'A relic of a dead star. Every creature is supercharged' },
};
interface Bit { kind: Kind; p: Vector3; v: Vector3; away: number; s: number; spin: number }
interface Gem { p: Vector3; v: number; away: number; a: number }
export interface Smash { kinds: Kind[]; gold: number; at: Vector3 }
const M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), D = new Vector3(), UP = new Vector3(0, 1, 0), LOOSE = 27, GEMS = 9, RIM = 9.2, /** How near a thing must be to be smashed. */ CLUSTER = 1.9;

/** The sandbox inside the atom: loose nucleons to gather, smash and forge with. Your electron does the work. */
export class Forge {
  charge = 0; smashes = 0; /** Held together by the pulse, 0..1. */ pull = 0; /** Longest single chain. */ chain = 0; last: Smash | null = null; readonly fx: CosmicFx; readonly bits: Bit[] = []; private readonly gems: Gem[] = []; private readonly mesh: InstancedMesh; private readonly gem: InstancedMesh; private readonly orbs: InstancedMesh; private readonly R: Rng; private t = 0;
  constructor(scene: Scene, seed: number, solid: (glow: number) => ShaderMaterial) {
    const R = (this.R = rng(seed ^ 0xf0a6)); this.fx = new CosmicFx(scene, 1400, R, 1.7); this.mesh = new InstancedMesh(new SphereGeometry(1, 26, 18), solid(1.6), LOOSE); this.gem = new InstancedMesh(new OctahedronGeometry(0.42), solid(2), GEMS); this.orbs = new InstancedMesh(new SphereGeometry(0.2, 20, 14), solid(2.2), 24);
    for (let i = 0; i < LOOSE; i++) { const kind = KINDS[i % 3]; this.bits.push({ kind, p: new Vector3(), v: new Vector3(), away: 0, s: kind === 'electron' ? 0.17 : 0.34, spin: R() * TAU }); this.mesh.setColorAt(i, new Color(...({ proton: [1, 0.36, 0.07], neutron: [0.62, 0.86, 0.9], electron: [0.1, 0.75, 1] } as const)[kind])); }
    for (let i = 0; i < GEMS; i++) { this.gems.push({ p: new Vector3(), v: 1, away: 1, a: R() * TAU }); this.gem.setColorAt(i, new Color(1, 0.62, 0.1)); }
    for (const m of [this.mesh, this.gem, this.orbs]) { m.frustumCulled = false; m.renderOrder = 8; m.setColorAt(0, new Color('#fff')); /* the attribute has to exist before the shader is compiled */ scene.add(m); } this.reset();
  }
  reset() { this.charge = this.pull = this.smashes = this.chain = this.t = 0; this.last = null; this.fx.clear(); for (const b of this.bits) { b.away = 0; this.spawn(b, 3.2 + this.R() * 5.6); } this.gems.forEach((g, i) => { g.away = i * 0.35; }); }
  private spawn(b: Bit, r: number) { const y = this.R() * 1.7 - 0.85, a = this.R() * TAU, k = Math.sqrt(1 - y * y); b.p.set(Math.cos(a) * k, y * 0.8, Math.sin(a) * k).multiplyScalar(r); b.v.set(this.R() - 0.5, (this.R() - 0.5) * 0.5, this.R() - 0.5).multiplyScalar(1.4); }
  private rain(g: Gem) { g.p.set((this.R() - 0.5) * 13, 9 + this.R() * 4, (this.R() - 0.5) * 9); g.v = 1.5 + this.R() * 1.3; g.away = 0; }
  /** Magnetise: everything loose leans toward the electron for a while. */
  attract(at: Vector3) { this.pull = 1; this.fx.shock(at, 6.5, 0.9, '#6CF6FF', 0.8); }
  /** What is under a point on the screen, in clip space. */
  pick(x: number, y: number, cam: PerspectiveCamera) { let best: Vector3 | null = null, bd = 0.13; for (const b of [...this.bits, ...this.gems]) { if (b.away > 0) continue; D.copy(b.p).project(cam); const d = Math.hypot((D.x - x) * cam.aspect, D.y - y); if (d < bd && D.z < 1) { bd = d; best = b.p; } } return best; }
  /** The nearest loose thing, for an electron with no target to lunge at. */
  nearest(at: Vector3) { let best: Vector3 | null = null, d = 1e9; for (const b of [...this.gems, ...this.bits]) { if (b.away > 0 || ('v' in b && typeof b.v === 'number' && b.p.y > 6)) continue; const q = b.p.distanceTo(at) * (typeof b.v === 'number' ? 0.4 : 1); if (q < d) { d = q; best = b.p; } } return best; }
  /** Break whatever is within reach of `at`, all of it at once if the pulse has drawn it together. */
  smash(at: Vector3): Smash | null {
    const kinds: Kind[] = []; let gold = 0; const r = this.pull > 0.15 ? CLUSTER + 0.8 : CLUSTER; for (const g of this.gems) if (g.away <= 0 && g.p.distanceTo(at) < r) { this.fx.burst(g.p, 90, 9, 0.24, 1.3, ['#FFD75E', '#FFF1B8', '#FF9A3C']); this.fx.shock(g.p, 3.4, 0.7, '#FFD75E', 1.2); g.away = 1 + this.R() * 2; world.catchGold(); gold++; }
    for (const b of this.bits) { if (b.away > 0 || b.p.distanceTo(at) > r) continue; kinds.push(b.kind); this.fx.burst(b.p, 60, 8.5, 0.19, 0.95, TINT[b.kind]); b.away = 0.9 + this.R() * 0.8; }
    if (!kinds.length && !gold) return null; const mix = new Set(kinds).size, was = this.charge; this.charge = clamp(this.charge + kinds.length * 0.13 + (mix - 1) * 0.08 * Number(mix > 0) + gold * 0.25, 0, 1); this.smashes += kinds.length + gold; this.chain = Math.max(this.chain, kinds.length + gold);
    this.fx.shock(at, 5.5 + kinds.length * 0.7, 0.75, gold ? '#FFD75E' : TINT[kinds[0]][0], 1.5); this.fx.shock(at, 2.6, 0.38, '#FFFFFF', 1.6); this.fx.burst(at, 50 + kinds.length * 24, 13, 0.13, 0.7, ['#FFFFFF', '#BFF6FF', '#FFE2A8']); if (was < 1 && this.charge >= 1) this.fx.shock(at, 9, 1.2, '#FFB84D', 1); this.pull = Math.min(this.pull, 0.3); return (this.last = { kinds, gold, at: at.clone() });
  }
  /** Is there enough to make one? God mode does not count. */
  can(e: Element) { const r = RECIPES[e]; return world.god || (this.charge >= r.cost - 1e-6 && world.gold >= r.gold); }
  make(e: Element) {
    if (!this.can(e)) return false; const r = RECIPES[e]; if (!world.god) { this.charge = Math.max(0, this.charge - r.cost); world.gold -= r.gold; } world.forge(e); const o = D.set(0, 0, 0).clone();
    this.fx.shock(o, 12, 1.5, r.color, 1.6); this.fx.shock(o, 7, 0.9, '#FFFFFF', 1); this.fx.burst(o, 320, 14, 0.24, 1.7, [r.color, '#FFFFFF', r.color]); return true;
  }
  step(dt: number, at: Vector3) {
    this.t += dt; this.pull = Math.max(0, this.pull - dt / 2.6); this.fx.step(dt);
    for (const b of this.bits) {
      if (b.away > 0) { b.away -= dt; if (b.away <= 0) this.spawn(b, RIM - 0.6); continue; } const r = b.p.length(); b.spin += dt; b.v.addScaledVector(D.copy(b.p).cross(UP).normalize(), dt * 0.35); if (r > RIM) b.v.addScaledVector(b.p, (-dt * 2.2) / r); if (r < 1.7) b.v.addScaledVector(b.p, (dt * 5) / Math.max(r, 0.2));
      if (this.pull > 0) { D.copy(at).sub(b.p); const d = D.length(), hold = 0.9; b.v.addScaledVector(D, (this.pull * dt * (d > hold ? 26 : -20)) / Math.max(d, 0.5)); b.v.multiplyScalar(Math.exp(-dt * (d < 2 ? 5 : 1.6))); } const v = b.v.length(), top = this.pull > 0 ? 9 : 1.1; if (v > top) b.v.multiplyScalar(damp(v, top, 3, dt) / v); b.p.addScaledVector(b.v, dt);
    }
    if (world.rain > 0) this.gems.forEach((g, i) => { if (i >= Math.min(GEMS, world.rain)) { g.away = Math.max(g.away, 0.2); return; } if (g.away > 0) { g.away -= dt; if (g.away <= 0) this.rain(g); return; } g.p.y -= g.v * dt; g.a += dt * 1.6; if (this.pull > 0) { D.copy(at).sub(g.p); g.p.addScaledVector(D, Math.min(1, dt * this.pull * 2.4)); } if (this.R() < dt * 9) this.fx.burst(g.p, 1, 0.5, 0.16, 0.9, ['#FFD75E', '#FFF1B8']); if (g.p.y < -8) g.away = 0.3 + this.R(); }); else for (const g of this.gems) g.away = Math.max(g.away, 0.2);
  }
  /** Gold in sight. */ get falling() { return this.gems.filter((g) => g.away <= 0).length; }
  prepare(cam: PerspectiveCamera) {
    this.bits.forEach((b, i) => this.mesh.setMatrixAt(i, M.compose(b.p, Q.identity(), S.setScalar(b.away > 0 ? 0 : b.s * (1 + 0.08 * Math.sin(b.spin * 5)))))); this.gems.forEach((g, i) => this.gem.setMatrixAt(i, M.compose(g.p, Q.setFromAxisAngle(UP, g.a), S.set(g.away > 0 ? 0 : 0.8, g.away > 0 ? 0 : 1.35, g.away > 0 ? 0 : 0.8))));
    let k = 0; ELEMENTS.forEach((e, j) => { const n = Math.min(6, world.forged[e]); for (let i = 0; i < n && k < 24; i++, k++) { const a = this.t * (0.7 - j * 0.09) + j * 1.6 + (i / n) * TAU, r = 1.55 + j * 0.24; this.orbs.setMatrixAt(k, M.compose(S.set(Math.cos(a) * r, Math.sin(a + j * 1.3) * r * 0.45, Math.sin(a) * r).clone(), Q.identity(), S.setScalar(1))); this.orbs.setColorAt(k, new Color(RECIPES[e].color)); } }); this.orbs.count = k; if (this.orbs.instanceColor) this.orbs.instanceColor.needsUpdate = true;
    for (const m of [this.mesh, this.gem, this.orbs]) m.instanceMatrix.needsUpdate = true; this.fx.prepare(cam);
  }
}
