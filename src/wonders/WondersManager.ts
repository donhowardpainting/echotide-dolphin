import { Group, Vector3, type InstancedMesh, type Material, type Mesh, type Object3D } from 'three';
import { discovery, type Discovery } from '../core/discoveries';
import { G } from '../core/globals';
import { clamp, damp, rng, smooth } from '../core/math';
import { CENTRE, type RegionId } from '../core/regions';
import type { Creature } from '../creatures/Creature';
import type { Game } from '../game/Game';
import type { Tuned } from '../worlds/regionKit';
import { GLOW_DETAILS } from './BiolumBay';
import { CAVE_DETAILS } from './CenoteCave';
import { walls } from './ground';
import { VENT_DETAILS } from './HydrothermalVent';
import { ICON_DETAILS } from './IconicSpots';
import { WHO, type Details, type Kit } from './kit';
import { HAUNTS, WONDERS, wonder, type Wonder, type WonderMood } from './wondersData';

const DETAILS: Details = { ...GLOW_DETAILS, ...CAVE_DETAILS, ...VENT_DETAILS, ...ICON_DETAILS };
/** Metres further out before the fine detail is given back, so that nobody can hover on the line. */ const SLACK = 20;
const F = new Vector3(), EYE = new Vector3();

/** Where fine detail can be: each wonder, and the other places its animals live. */
interface Site { key: string; id: string; region: RegionId; p: Vector3; reach: number; seed: number }
/** A site being built, warmed or shown. */
interface Live { site: Site; kit: Kit; work: Generator<void>; state: 'building' | 'compiling' | 'ready'; /** What is still to be let in, one to a frame. */ hidden: Object3D[]; tuned: Tuned[] }
export interface WonderState { id: string; name: string; region: RegionId; metres: number; state: Live['state']; objects: number; points: number; instances: number }

const SITES: readonly Site[] = [...WONDERS.map((w, i) => { const d = discovery(w.id)!; return { key: w.id, id: w.id, region: d.region, p: new Vector3(CENTRE.x + d.at[0], -d.depth, CENTRE.z + d.at[1]), reach: w.reach, seed: 77 + i * 131 }; }), ...HAUNTS.map((h, i) => ({ key: `${h.of} ${h.region}`, id: h.of, region: h.region, p: new Vector3(CENTRE.x + h.at[0], -h.depth, CENTRE.z + h.at[1]), reach: 58, seed: 990 + i * 17 }))];

/**
 * The small and living half of the world's wonders. Their rock and walls are built with each sea; the fish, plants and light are built here,
 * a few milliseconds of each frame, once somebody is close enough to see them, and given back when they have gone.
 */
export class WondersManager {
  private readonly live = new Map<string, Live>(); /** Shaders outlive what they were made for: coming back should cost nothing. */ private readonly mats = new Map<string, Material>(); private readonly R = rng(4242); private density = 1; private reach = 1; private stirred = 0; /** Milliseconds of the longest single step of building, for the tests. */ longest = 0; private built = 0;
  constructor(private readonly g: Game, private readonly here: () => RegionId) {}

  // ------------------------------------------------------------ coming and going
  private metres(s: Site) { return Math.max(0, this.g.body.pos.distanceTo(s.p)); }
  private begin(site: Site): Live {
    const g = this.g, T = g.reef.ter, root = new Group(), p = site.p, seen = new Set<Object3D>(); root.position.copy(p); root.name = `wonder ${site.key}`; root.updateMatrixWorld(true); const tuned: Tuned[] = [];
    const kit: Kit = { root, R: rng(site.seed), q: clamp(g.detail, 0.35, 1), depth: -p.y, tuned, trail: null, h: (x, z) => T.height(p.x + x, p.z + z) - p.y, mat: (key, make) => { let m = this.mats.get(key); if (!m) this.mats.set(key, (m = make())); return m; } };
    const l: Live = { site, kit, work: DETAILS[site.id](kit), state: 'building', hidden: [], tuned }; root.userData.seen = seen; g.reef.scene.add(root); this.live.set(site.key, l); return l;
  }
  /** Hide whatever has just been made until the card is ready for it. */
  private veil(l: Live) { const seen = l.kit.root.userData.seen as Set<Object3D>; for (const o of l.kit.root.children) if (!seen.has(o)) { seen.add(o); o.visible = false; o.userData.wonder = true; o.updateMatrixWorld(true); l.hidden.push(o); } }
  private ready(l: Live) { for (const t of l.tuned) t.tune(this.density, this.reach); }
  private drop(l: Live) { this.live.delete(l.site.key); l.work.return(undefined); const root = l.kit.root; root.removeFromParent(); root.traverse((o) => { (o as Mesh).geometry?.dispose(); if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose(); }); root.clear(); l.hidden.length = 0; }
  /** Another sea, or another scale altogether: nothing of the last one stays. */
  clear() { for (const l of [...this.live.values()]) this.drop(l); }
  private wanted(s: Site) { return s.region === this.here(); }
  /** Work through what is near, for this many milliseconds. One thing at a time, the nearest first. */
  private work(ms: number) {
    const end = performance.now() + ms, here = this.here(); for (const l of [...this.live.values()]) if (l.site.region !== here || this.metres(l.site) > l.site.reach + SLACK) this.drop(l);
    for (const s of SITES) if (this.wanted(s) && !this.live.has(s.key) && this.metres(s) < s.reach) this.begin(s);
    const g = this.g, next = [...this.live.values()].filter((l) => l.state !== 'ready' || l.hidden.length).sort((a, b) => this.metres(a.site) - this.metres(b.site))[0]; if (!next) return;
    if (next.state === 'building') { do { const t = performance.now(), done = next.work.next().done; this.longest = Math.max(this.longest, performance.now() - t); this.veil(next); if (done) { next.state = 'compiling'; this.ready(next); next.work = this.compile(next); this.built++; break; } } while (performance.now() < end); return; }
    if (next.state === 'compiling') { if (next.work.next().done) next.state = 'ready'; return; }
    if (next.state === 'ready') { /* one more each frame: sending a shape to the card takes time too */ next.hidden.shift()!.visible = true; g.dirty = 3; }
  }
  /** Side by side in the driver where it can say when it is done; where it cannot, one to a frame, and then a few frames for it to finish. */
  private *compile(l: Live): Generator<void> {
    const g = this.g, aside = !!g.r.getContext().getExtension('KHR_parallel_shader_compile'), waits: Promise<unknown>[] = []; for (const o of [...l.hidden]) { const was = g.r.getRenderTarget(); o.visible = true; g.r.setRenderTarget(g.post.rtA); try { if (aside) waits.push(g.r.compileAsync(o, g.reef.cam, g.reef.scene)); else g.r.compile(o, g.reef.cam, g.reef.scene); } finally { g.r.setRenderTarget(was); o.visible = false; } yield; }
    if (!aside) { for (let i = 0; i < 4; i++) yield; return; } let done = false; const end = () => { done = true; }; void Promise.all(waits).then(end, end); while (!done) yield;
  }
  /** Everything near, whole, now: for when you are put down in front of it with no way there to build it on. */
  rush() { this.work(0); for (const l of [...this.live.values()]) { while (l.state === 'building') { const done = l.work.next().done; this.veil(l); if (done) { l.state = 'ready'; this.ready(l); this.built++; } } l.state = 'ready'; for (const o of l.hidden) o.visible = true; l.hidden.length = 0; } this.g.dirty = 3; }
  tune(density: number, reach: number) { this.density = density; this.reach = reach; for (const l of this.live.values()) if (l.state !== 'building') this.ready(l); }

  // ------------------------------------------------------------ time
  /** One step of the game: the light left behind by whoever swims, and the walls nobody swims through. */
  step(dt: number) {
    const g = this.g, b = g.body, home = this.here() === 'caribbean'; for (const l of this.live.values()) { const t = l.kit.trail; if (!t) continue; let n = 0; for (const c of g.reef.creatures) { if (c.air || c.flyer || c.away > 0 || c.pos.y > -0.1 || Math.hypot(c.pos.x - l.site.p.x, c.pos.z - l.site.p.z) > t.reach || (c !== b && ++n > 5)) continue; t.swim(dt, c.pos, c.forward(F), c.size, c.speed, c === b ? 1 : 0.2, l.site.p, this.R); } }
    this.stirred = damp(this.stirred, clamp(b.speed / 7, 0.12, 1), 3, dt); if (home) for (const c of g.reef.creatures) if (!c.air && !c.flyer && c.away <= 0) this.wall(c, dt);
  }
  private wall(c: Creature, dt: number) { const w = walls(c.pos.x, c.pos.y, c.pos.z, c.m.radius * c.scale); if (!w) return; const x = c.pos.x - w.x, z = c.pos.z - w.z, d = Math.hypot(x, z), most = Math.max(1, w.most); if (d <= most) return; const k = (d - most) * Math.min(1, dt * 12), nx = x / d, nz = z / d, out = c.vel.x * nx + c.vel.z * nz; c.pos.x -= nx * k; c.pos.z -= nz * k; if (out > 0) { c.vel.x -= nx * out; c.vel.z -= nz * out; } }
  /** Once a frame. `on` is false in another scale, in the Hollow or behind a sheet. */
  frame(dt: number, on: boolean) { if (!on) return; this.work(clamp(dt * 1000 * 0.16, 2, 24)); const p = this.g.body.pos; WHO.uWho.value.set(p.x, p.y, p.z, this.stirred); }
  /** Just before a picture. */
  update(eye: Vector3) { for (const l of this.live.values()) for (const t of l.tuned) t.update(EYE.copy(eye).sub(l.site.p)); }

  // ------------------------------------------------------------ what it does to the light
  /** The mood of the water here, and how much of it is felt: 0 almost everywhere. */
  mood(eye: Vector3): { m: WonderMood; k: number } | null {
    let best: { m: WonderMood; k: number } | null = null; for (const s of SITES) { const m = wonder(s.id)!.mood; if (!m || !this.wanted(s) || s.key !== s.id) continue; const d = Math.hypot(eye.x - s.p.x, eye.z - s.p.z); if (d >= m.within[1]) continue; const k = smooth(m.within[1], m.within[0], d) * (m.under ? smooth(m.under[0], m.under[1], -eye.y) : 1); if (k > (best?.k ?? 0)) best = { m, k }; } return best;
  }
  /** In water that lights up when it is touched. */ get glowing() { const p = this.g.body.pos; return SITES.some((s) => { const r = wonder(s.id)!.trail; return !!r && this.wanted(s) && Math.hypot(p.x - s.p.x, p.z - s.p.z) < r; }); }

  // ------------------------------------------------------------ for tests, and for anybody curious
  get active(): WonderState[] {
    return [...this.live.values()].map((l) => { let points = 0, instances = 0; l.kit.root.traverse((o) => { if (!o.visible) return; const m = o as InstancedMesh; if (m.isInstancedMesh) instances += m.count; else if ((o as { isPoints?: boolean }).isPoints) { const a = m.geometry; points += Math.min(a.attributes.position.count, a.drawRange.count); } }); return { id: l.site.id, name: discovery(l.site.id)!.name, region: l.site.region, metres: Math.round(this.metres(l.site)), state: l.hidden.length && l.state === 'ready' ? 'compiling' : l.state, objects: l.kit.root.children.filter((o) => o.visible).length, points, instances }; });
  }
  get trail() { for (const l of this.live.values()) if (l.kit.trail) return { on: l.kit.trail.live, cap: l.kit.trail.cap, lit: l.kit.trail.lit, glowing: this.glowing }; return { on: false, cap: 0, lit: 0, glowing: this.glowing }; }
  get stats() { return { active: this.active, trail: this.trail, longest: +this.longest.toFixed(1), built: this.built, materials: this.mats.size, time: G.uTime.value }; }
  list(found: (id: string) => boolean) { return WONDERS.map((w: Wonder) => { const d = discovery(w.id) as Discovery; return { id: w.id, name: d.name, kind: w.kind, region: d.region, depth: d.depth, place: w.place, lat: w.lat, lon: w.lon, real: w.real, position: [CENTRE.x + d.at[0], -d.depth, CENTRE.z + d.at[1]], found: found(w.id) }; }); }
}
