import { Color, Group, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector3, type InstancedMesh, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { flatCam } from '../core/globals';
import { clamp, smooth } from '../core/math';
import type { MicroQuality } from '../core/Settings';
import { atom } from './atom';
import { cell } from './cell';
import { CAP, facing, inBall, SHARE, Stage, type Item } from './MicroKit';
import { backdrop, M, overlay, SPARK } from './microMaterials';
import { molecule } from './molecule';
import { DEEPEST_LEVEL, type Subject } from './MicroSubjects';
import { organism } from './organism';
import { tissue } from './tissue';

const BUILD = [organism, tissue, cell, molecule, atom];
/** How much one stop is magnified on the way to the next. Less than life, so that each is still there when the next opens inside it. */ const SWELL = 2.5;
/** How far back the camera stands, and how much of the frame a thing of radius 1 is given. */ const BACK = 3.75, FIT = 1.18;
/** The water at each stop. */ const DEEP = ['#06303b', '#072636', '#170d2c', '#07152f', '#0a0820'].map((c) => new Color(c));
const TINT = new Color();
export interface Frame { /** Middle of the free part of the screen, and the largest circle that fits there, in CSS pixels. */ x: number; y: number; r: number; w: number; h: number }
export interface Label { text: string; x: number; y: number; k: number }

/**
 * Everything under the lens: five stages built one at a time as they are needed, of which at most two are ever drawn. `t` runs from
 * the whole animal (0) to one atom (4), and between stops the upper one opens from its middle on to the one below.
 */
export class MicroScene {
  readonly cam = new PerspectiveCamera(40, 1, 0.12, 40); private readonly scene = new Scene(); private readonly top = new Scene(); private readonly back = backdrop(); private readonly over = overlay(); private readonly stages: (Stage | null)[] = [null, null, null, null, null]; private readonly holds = BUILD.map(() => new Group()); private readonly motes: Stage; private view: Frame = { x: 1, y: 1, r: 1, w: 2, h: 2 };
  yaw = 0.5; pitch = 0.3; /** Uneasy about movement: the shimmer is stilled. */ calm = false; calls = 0; triangles = 0; private t = 0; private aimed = false; private readonly eye = new Vector3(); private readonly v = new Vector3(); private readonly rest = new Vector3();
  constructor(private readonly r: WebGLRenderer, readonly subject: Subject, readonly quality: MicroQuality) {
    this.scene.add(this.back, ...this.holds); this.top.add(this.over); this.motes = new Stage(subject, quality, 5); const it: Item[] = []; for (let i = 0; i < SHARE[quality].motes; i++) it.push({ p: inBall(this.motes.R, 3.2, 1.1), s: 0.008 + this.motes.R() * 0.014, c: this.motes.R() < 0.4 ? subject.color : '#c8f4ff' });
    this.motes.sparks(SPARK('mote', 'w.xyz += .16 * vec3(sin(uT * .13 + h * 50.), sin(uT * .11 + h * 71.), cos(uT * .12 + h * 13.)); vA = .35 + .3 * sin(uT * .5 + h * 60.);'), it); this.scene.add(this.motes.root); M.uRimC.value.set(subject.color).lerp(new Color('#8fe9ff'), 0.45);
  }
  /** Build a stop now, if it is not built already. */
  need(i: number) { let s = this.stages[i]; if (s || i < 0 || i > DEEPEST_LEVEL) return s; s = new Stage(this.subject, this.quality, 77 + i * 13 + this.subject.id.length); BUILD[i](s); this.stages[i] = s; this.holds[i].add(s.root); this.holds[i].visible = false; return s; }
  /** Build and compile one stop next to where we are, or are going, if it is missing. @returns false when there is nothing left to do. */
  prepare(t: number, goal: number, rt: WebGLRenderTarget) { let best = -1, d = 1.15; this.stages.forEach((s, i) => { const k = Math.min(Math.abs(i - t), Math.abs(i - goal) + 0.1); if (!s && k < d) { d = k; best = i; } }); if (best < 0) return false; this.need(best); const was = this.r.getRenderTarget(); this.r.setRenderTarget(rt); void this.r.compileAsync(this.holds[best], this.cam, this.scene).catch(() => {}); this.r.setRenderTarget(was); return true; }
  get built() { return this.stages.map((s, i) => (s ? i : -1)).filter((i) => i >= 0); }
  /** Which stops are showing at `t`, and how far the upper one has opened. */
  private pair(t: number) { const i = Math.min(DEEPEST_LEVEL - 1, Math.floor(t)), f = t - i; return { up: f < 0.8 ? i : -1, low: f > 0.24 ? i + 1 : -1, k: 1 - smooth(0.26, 0.78, f) }; }
  /** Instances on screen, all told. */ get instances() { const p = this.pair(this.t), n = (i: number) => (i < 0 ? 0 : this.stages[i]?.used ?? 0); return n(p.up) + n(p.low) + this.motes.used; }
  get cap() { return CAP[this.quality]; }
  get detail() { return { orbital: this.stages[4]?.root.userData.orbital as string | undefined, bondError: this.stages[3]?.root.userData.bondError as number | undefined }; }

  fit(v: Frame) { this.view = v; }
  /** CSS pixels to one unit at the middle. */ get scale() { return this.view.r / FIT; }
  step(t: number, dt: number) {
    this.t = t; M.uT.value += dt; M.uCalm.value = this.calm ? 1 : 0; const v = this.view, c = this.cam, p = this.pair(t); this.pitch = clamp(this.pitch, -1.25, 1.25); c.aspect = v.w / v.h; c.fov = (2 * Math.atan(((v.h / 2) * FIT) / (v.r * BACK)) * 180) / Math.PI; c.setViewOffset(v.w, v.h, v.w / 2 - v.x, v.h / 2 - v.y, v.w, v.h);
    this.eye.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(BACK); c.position.copy(this.eye); c.lookAt(0, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (t < 0.04) this.aimed = false; else if (!this.aimed && this.stages[0]) { this.aimed = true; const b = this.stages[0].root.userData.body as InstancedMesh | undefined; if (b) this.stages[0].focus.copy(facing(b, this.v.copy(this.eye).normalize())); }
    const rest = this.rest.set(0, 0, 0); this.stages.forEach((s, i) => { const h = this.holds[i], on = i === p.up || i === p.low; h.visible = false; if (!on) return; s ??= this.need(i)!; const d = t - i, k = Math.exp(SWELL * d); h.scale.setScalar(k); s.root.updateMatrix(); const slid = smooth(0, 0.6, d); h.position.copy(s.focus).applyMatrix4(s.root.matrix).multiplyScalar(-k * slid); if (i === p.up && p.low !== p.up) rest.copy(h.position).multiplyScalar(slid > 0 ? (slid - 1) / slid : 0); else h.position.add(rest); /* the level below sits just where the way down goes through */ h.updateMatrixWorld(); s.step(M.uT.value, dt, this.eye); h.updateMatrixWorld(true); });
    const a = Math.min(DEEPEST_LEVEL, Math.floor(t)), b = Math.min(DEEPEST_LEVEL, a + 1); M.uBack.value.copy(DEEP[a]).lerp(DEEP[b], t - a).lerp(TINT.set(this.subject.color), 0.007); const at = (this.back.material as ShaderMaterial).uniforms.uAt.value as Vector3; at.set(v.x / v.w, 1 - v.y / v.h, v.w / v.h); ((this.over.material as ShaderMaterial).uniforms.uAt.value as Vector3).copy(at);
  }
  /** Draw into `rt`; `spare` holds the upper stop while it opens. */
  draw(rt: WebGLRenderTarget, spare: () => WebGLRenderTarget) {
    const r = this.r, p = this.pair(this.t), show = (i: number) => this.holds.forEach((h, j) => { h.visible = j === i; }), I = r.info.render, put = (to: WebGLRenderTarget, i: number) => { show(i); r.setRenderTarget(to); r.render(this.scene, this.cam); this.calls += I.calls; this.triangles += I.triangles; }; this.calls = this.triangles = 0;
    if (p.up < 0 || p.low < 0) { put(rt, Math.max(p.up, p.low)); return; } const s = spare(); put(s, p.up); put(rt, p.low); const u = (this.over.material as ShaderMaterial).uniforms; u.t.value = s.texture; u.uK.value = p.k; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(this.top, flatCam); r.autoClear = ac; this.calls++;
  }
  /** Names for what can be seen, where they are on screen. Only at rest, near a stop. */
  labels(): Label[] {
    const i = Math.round(this.t), s = this.stages[i], k = 1 - smooth(0.12, 0.26, Math.abs(this.t - i)), v = this.view; if (!s || k <= 0) return []; const far = this.v.set(0, 0, 0).distanceTo(this.cam.position);
    return s.marks.map((m) => { const w = m.on.localToWorld(m.at.clone()), d = w.distanceTo(this.cam.position); w.project(this.cam); return { text: m.text, x: (w.x * 0.5 + 0.5) * v.w, y: (0.5 - w.y * 0.5) * v.h, k: w.z < 1 ? k * (1 - smooth(far + 0.05, far + 0.5, d)) : 0 }; });
  }
  dispose() { for (const s of this.stages) s?.dispose(); this.motes.dispose(); for (const m of [this.back, this.over] as Mesh[]) (m.material as ShaderMaterial).dispose(); this.scene.clear(); }
}
