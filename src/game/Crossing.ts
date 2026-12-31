import { DepthTexture, HalfFloatType, PerspectiveCamera, Scene, WebGLRenderTarget, type InstancedMesh, type Mesh, type Points } from 'three';
import { clamp } from '../core/math';
import { CENTRE, REGIONS, type RegionId } from '../core/regions';
import type { Basin } from '../worlds/Reef';
import { GLINT } from '../worlds/glint';
import { TIDE } from '../worlds/Terrain';
import { WorldRegion } from '../worlds/WorldRegions';
import type { Game } from './Game';

/** Seconds for the water to close in, to open again, and for the last picture of the old sea to melt into the new one. */
export const RISE = 1.3, FALL = 2.1, MELT = 0.7;
/** What a step of the work has just cost: work for the graphics card; so much of it that the frame should have no more; or nothing but waiting for its compiler. */
const GPU = 'gpu', FULL = 'full', WAIT = 'wait'; type Step = typeof GPU | typeof FULL | typeof WAIT | void;
interface Job { id: RegionId; region: WorldRegion | null; basin: Basin | null; work: Generator<Step>; ready: boolean; /** No time to be gentle: skip what only saves a stutter. */ rush: boolean; age: number }

/**
 * From one sea into another without a cut. The next region is built, lit and warmed up a few milliseconds of each frame while you are
 * still on your way to it. Then the water turns hazy for a moment, everything beyond a few body lengths is changed, and it clears again.
 * You are swimming the whole time, and the old sea stays until the new one is ready.
 */
export class Crossing {
  /** 0 clear water .. 1 nothing to be seen but whoever is close by. */ haze = 0; /** How much of the old picture is still showing. */ old = 0; /** Where to, once it has begun. */ to: RegionId | null = null; /** Closing in, not opening. */ rising = false; /** Over an edge, not by the map. */ border = false; /** The change is being made just now. */ swapping = false;
  private go: (() => void) | null = null; private late = 0; /** Seconds spent in full haze, by the clock. */ private wait = 0; private at = 0; /** The last frame by the clock on the wall, seconds: the game's own time runs slow when frames are long. */ private span = 0; private job: Job | null = null; private readonly waste: Generator<unknown>[] = []; private probe: WebGLRenderTarget | null = null; /** The far corners of the home reef have been drawn once. */ private toured = false; /** The longest any one step of the last job took, milliseconds. */ private longest = 0; /** And the last change itself, all of it in one frame. */ private took = 0;
  constructor(private readonly g: Game, private readonly here: () => RegionId, private readonly detail: () => { density: number; reach: number }) {}
  get active() { return this.rising || this.haze > 0 || this.old > 0; }
  /** Something is being built behind the scenes. */ get busy() { return !!this.job && !this.job.ready; }
  /** A sea is being got ready, or is. */ get pending() { return !!this.job; }
  get state() { return { active: this.active, to: this.to, haze: +this.haze.toFixed(3), preparing: this.job?.id ?? null, ready: !!this.job?.ready, longest: Math.round(this.longest), took: Math.round(this.took), retiring: this.waste.length }; }

  // ------------------------------------------------------------ building ahead
  /** Begin on a region that will probably be wanted. A change of mind has to last a second, unless it is `sure`. */
  prepare(id: RegionId, sure = false) { const j = this.job; if (id === this.here() || j?.id === id || (j && !sure && j.age < 1)) return; this.forget(); this.g.post.readyHaze(); this.start(id); }
  /** The region that was got ready is not wanted after all. */
  forget() { const j = this.job; if (!j) return; this.job = null; j.work.return(undefined); this.retire(j.region, j.basin); if (!this.active) this.g.post.dropHaze(); }
  /** Hand over a region: the one that was prepared, or one built here and now. */
  take(id: RegionId) { if (this.job?.id !== id) { this.forget(); this.start(id); } const j = this.job!; if (!j.ready) { j.rush = true; while (!j.work.next().done); } this.job = null; return { region: j.region!, basin: j.basin }; }
  private start(id: RegionId) { const j: Job = { id, region: null, basin: null, work: null!, ready: false, rush: false, age: 0 }; j.work = this.build(j); this.job = j; this.longest = 0; }
  private *build(j: Job): Generator<Step> {
    const g = this.g, R = g.reef, r = (j.region = new WorldRegion(j.id, g.seed, clamp(g.detail, 0.35, 1), (x, z) => R.ter.homeHeight(x, z))); yield* r.work; if (r.ground) j.basin = yield* R.survey(r, REGIONS[j.id].climate!); if (!j.rush) yield* this.warm(j, r);
  }
  /** Compile its shaders and send its shapes to the card, one at a time, by drawing each where nobody looks. */
  private *warm(j: Job, r: WorldRegion): Generator<Step> {
    const g = this.g, d = this.detail(), cam = new PerspectiveCamera(60, 1, 0.1, 2600), s = new Scene(), all: Mesh[] = [], far: Mesh[] = [], seen = new Set<string>(), waits: Promise<unknown>[] = []; cam.position.set(CENTRE.x, -10, CENTRE.z + 90); cam.lookAt(CENTRE.x, -12, CENTRE.z); cam.updateMatrixWorld(); r.tune(d.density, d.reach); r.update(cam.position, 0, true);
    const rt = (this.probe ??= new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: g.post.rtA.samples, depthTexture: new DepthTexture(16, 16) })), onto = (f: () => void) => { const was = g.r.getRenderTarget(); g.r.setRenderTarget(rt); try { f(); } finally { g.r.setRenderTarget(was); } };
    s.add(r.solid, r.glow); s.traverse((o) => { if ((o as Mesh).isMesh) all.push(o as Mesh); }); const shown = all.map((m) => [m, m.visible, m.frustumCulled] as const); for (const m of all) m.visible = false;
    try {
      /* side by side in the driver where it can say when it is done; where it cannot, one to a frame, and asked for only after a while: asking too soon is what stops the picture */ const aside = !!g.r.getContext().getExtension('KHR_parallel_shader_compile'), key = (m: Mesh) => `${(m as InstancedMesh).isInstancedMesh ? 'many' : 'one'} ${[m.material].flat().map((k) => k.uuid)}`, used = new Set<string>();
      if (!r.ground && !this.toured) for (const q of Object.values(g.reef.biomes['groups'])) q.traverse((o) => { if ((o as Mesh).geometry) far.push(o as Mesh); });
      /* and the things there are to find, with their lights: one of each kind that has not been seen yet */
      if (!r.ground && !this.toured) { const met = new Set<string>(); g.reef.scene.traverse((o) => { const m = o as Mesh; if ((m.material !== GLINT && !(o as Points).isPoints) || o.userData.wonder || far.includes(m) || met.has(key(m)) || (g.r.properties.get(m.material) as { currentProgram?: unknown }).currentProgram) return; met.add(key(m)); far.push(m); }); }
      for (const m of [...all, ...far]) { if (j.rush) return; if (seen.has(key(m))) continue; seen.add(key(m)); onto(() => { if (aside) waits.push(g.r.compileAsync(m, cam, g.reef.scene)); else g.r.compile(m, cam, g.reef.scene); }); yield aside ? GPU : FULL; }
      let done = false; void Promise.all(waits).then(() => { done = true; }, () => { done = true; }); for (let n = 0; (!done || (!aside && n < 4)) && !j.rush; n++) yield WAIT;
      for (const m of all) { if (j.rush) return; const i = m as InstancedMesh, n = i.count, fresh = !used.has(key(m)); used.add(key(m)); m.visible = true; m.frustumCulled = false; if (i.isInstancedMesh && !n) i.count = 1; onto(() => g.r.render(s, cam)); m.visible = false; if (i.isInstancedMesh) i.count = n; yield fresh ? FULL : GPU; }
      /* coming home by another edge can be the first sight of the kelp, the wreck or the glow: those wait unseen, so each is borrowed for one drawing */
      if (far.length) { for (const m of far) { if (j.rush) return; const p = m.parent!, v = m.visible, f = m.frustumCulled, fresh = !used.has(key(m)); used.add(key(m)); s.add(m); m.visible = true; m.frustumCulled = false; try { onto(() => g.r.render(s, cam)); } finally { p.add(m); m.visible = v; m.frustumCulled = f; m.matrixWorldNeedsUpdate = true; } yield fresh ? FULL : GPU; } this.toured = true; }
    } finally { for (const [m, v, f] of shown) { m.visible = v; m.frustumCulled = f; } s.remove(r.solid, r.glow); }
  }
  /** Give a region back: a piece each frame, or `now`. */
  retire(r: WorldRegion | null, b: Basin | null, now = false) { const l: Generator<unknown>[] = []; if (r) l.push(r.retire()); if (b) l.push(this.g.reef.drain(b)); if (now) for (const w of l) while (!w.next().done); else this.waste.push(...l); }
  /** A few milliseconds of whatever is waiting to be done. Slower machines have longer frames, so there is more room in each. */
  private work(dt: number) {
    const now = performance.now(), real = Math.min(5, (now - this.at) / 1000), ms = Math.max(dt, Math.min(real, 1)) * 1000; this.at = now; this.span = real; const late = this.rising && this.haze >= 1, end = performance.now() + clamp(ms * (late ? 0.4 : 0.2), 3, late ? 160 : 60), j = this.job, hurry = late && (!this.border || this.wait > 2.5); let gpu = clamp(Math.round(ms / 14), 1, late ? 8 : 5); if (j) j.age += dt; if (late || (this.rising && !this.border)) this.wait += real;
    if (j && !j.ready) { do { const t = performance.now(), s = j.work.next(); this.longest = Math.max(this.longest, performance.now() - t); if (s.done) { j.ready = true; break; } if (s.value === WAIT || (s.value === FULL && !hurry) || (s.value !== undefined && --gpu <= 0)) break; } while (performance.now() < end); return; }
    while (this.waste.length && gpu-- > 0 && performance.now() < end) if (this.waste[0].next().done) this.waste.shift();
  }

  // ------------------------------------------------------------ going
  /** Let the water close in, then do this, as soon as `to` is ready. */
  begin(to: RegionId, border: boolean, go: () => void) { this.to = to; this.border = border; this.go = go; this.rising = true; /* from this very step, not the next picture: or the current turns whoever is leaving round before the haze has begun */ TIDE.open = border; this.late = this.wait = 0; this.g.post.readyHaze(); this.prepare(to, true); }
  /** Turned back, or somewhere else altogether: the water clears again. */
  cancel(now = false) { this.go = null; this.rising = TIDE.open = false; this.to = null; if (now) this.haze = this.old = 0; }
  private get ready() { return /* nobody should be left in the haze for the sake of a stutter: what is not done by then is done at once */ this.wait > 4 || this.to === this.here() || (this.job?.id === this.to && this.job!.ready); }
  /** Once a frame, by the clock on the wall. `still` while a sheet is up. */
  frame(dt: number, still: boolean) {
    this.work(dt); if (still) return; TIDE.open = this.rising && this.border; if (!this.active) { this.to = null; return; } const d = Math.min(dt, 0.1), g = this.g; g.dirty = 3; this.old = Math.max(0, this.old - d / MELT);
    if (!this.rising) { this.haze = Math.max(0, this.haze - d / FALL); if (!this.active) g.post.dropHaze(); return; }
    /* by the clock, but never in a jump, however long the frame: a slow machine gets as many steps, and is let off some of the waiting instead */ this.haze = Math.min(1, this.haze + clamp(this.span, d, this.border ? 0.13 : 0.2) / RISE); if (this.haze < 1 || !this.ready) return; /* a leap is finished first, if it is a short one */ this.late += this.span; if (g.body.air && !g.body.flyer && this.late < 1.5) return;
    const go = this.go; this.go = null; this.rising = TIDE.open = false; this.swapping = true; const t = performance.now(); try { g.post.keep(); this.old = 1; go?.(); } finally { this.swapping = false; this.took = performance.now() - t; }
  }
}
