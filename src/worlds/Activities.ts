import { AdditiveBlending, CircleGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, TorusGeometry, Vector3, type BufferGeometry, type Scene } from 'three';
import type { Activity, Look, Play, Shape } from '../core/activities';
import { G } from '../core/globals';
import { clamp, damp, lerp, rng, TAU } from '../core/math';
import type { V3 } from '../creatures/Geo';
import { sculpt, type Ground } from './Collectibles';
import { Auras, Cast, GLINT } from './glint';
import type { Column } from './Thermals';

/** The most rings in a run, and the most of anything there is to catch at once. */
const RINGS = 8, PREY = 8, Zp = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0), M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), P = new Vector3(), D = new Vector3();
type RingPlay = Extract<Play, { kind: 'rings' }>; type CatchPlay = Extract<Play, { kind: 'catch' }>;
/** A place to set things out in: its ground and water, where it ends, and the warm air in it. */
export interface Field extends Ground { inside(x: number, z: number, winged: boolean): boolean; readonly columns: readonly Column[] }
/** The part of a body the markers care about. */
interface Body { readonly pos: Vector3; readonly size: number; readonly flyer: boolean; readonly air: boolean; readonly stoop: number; readonly pull: number }
interface Ring { p: Vector3; dir: Vector3; r: number; /** 0 waiting .. 1 next, and how far it has burst after being flown through. */ k: number; pop: number }
interface Prey { p: Vector3; home: Vector3; v: Vector3; on: boolean; /** Seconds an echo keeps it lit. */ lit: number; k: number; yaw: number }
const COLOR: Record<Look, string> = { fish: '#BFEFFF', bait: '#D8F6FF', shell: '#FFC48A', pearl: '#F2ECFF', spark: '#FFE08A', relic: '#8FE8FF', post: '#FFB84D' }, SIZE: Record<Look, number> = { fish: 1.5, bait: 9, shell: 0.42, pearl: 0.11, spark: 0.5, relic: 0.8, post: 3 };

/** Things to chase that nothing else in the game already draws. */
function model(look: Look): BufferGeometry {
  if (look === 'shell') return sculpt('conch', '#FFB48A'); if (look === 'pearl') return sculpt('pearl', '#FFFFFF'); if (look === 'relic') return sculpt('charm', '#6CF6FF'); const g = new Cast(), O = [0, 0, 0, 0];
  if (look === 'fish') { g.loft([[-0.52, 0.02, 0.02, 0.02], [-0.32, 0.07, 0.10, 0.10], [0, 0.09, 0.14, 0.15], [0.30, 0.04, 0.06, 0.06], [0.44, 0.012, 0.03, 0.03]], 16, 12).tint('#DDEEF6', 0.35); for (const s of [1, -1]) g.foil([[[0, 0, 0.40], [0, 0.01, 0.50], 0.014], [[0, s * 0.16, 0.56], [0, s * 0.16, 0.62], 0.004]], 5, 4, O); g.tint('#7FC6E8', 0.3); }
  else if (look === 'bait') for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = 0.62 * Math.sqrt(i / 46), x = Math.cos(a) * r, z = Math.sin(a) * r, y = -0.02 - 0.05 * (i % 4), t: V3 = [-Math.sin(a) * 0.055, 0, Math.cos(a) * 0.055]; g.tube([[x - t[0], y, z - t[2]], [x, y + 0.012, z], [x + t[0], y, z + t[2]]], [0.003, 0.012, 0.002], 5, O).tint(i % 3 ? '#E4F6FF' : '#9FD8F0', 0.55); }
  else if (look === 'spark') { g.blob([0, 0, 0], [0.10, 0.10, 0.10], 8, 10).tint('#FFF0B0', 1.1); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.tube([[Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08], [Math.cos(a) * 0.24, 0.07, Math.sin(a) * 0.24]], [0.028, 0.004], 5, O); } g.tint('#FFC95A', 0.7); }
  else { g.box([0, -0.42, 0], [0.13, 0.26, 0.11], O, 0.3); g.box([0, -0.06, 0], [0.18, 0.10, 0.15], O, 0.75); g.box([0, 0.12, 0], [0.11, 0.07, 0.10], O, 0.2); g.tint('#8d7458', 0.05); g.blob([0, 0.34, 0], [0.13, 0.16, 0.13], 9, 12).tint('#FFC15A', 1.0); }
  return g.build();
}

/** Rings to go through and things to catch, for whoever you are. One set of each per scene, moved about and never remade. */
export class Marks {
  private readonly rings: Ring[] = Array.from({ length: RINGS }, () => ({ p: new Vector3(), dir: new Vector3(0, 0, 1), r: 1, k: 0, pop: 0 })); private readonly prey: Prey[] = Array.from({ length: PREY }, () => ({ p: new Vector3(), home: new Vector3(), v: new Vector3(), on: false, lit: 0, k: 0, yaw: 0 }));
  private readonly hoop: InstancedMesh; private readonly film: InstancedMesh; private readonly state: InstancedBufferAttribute; private readonly tone = { value: new Color() }; private readonly looks = new Map<Look, InstancedMesh>(); private readonly auras: Auras; private readonly col = new Color(); private readonly R = rng(0x11a7);
  /** What is laid out now, which ring is next, how many there are, and seconds until another try. */ private run: Activity | null = null; private hunt: Activity | null = null; private at = 0; private n = 0; private wait = 0; private pause = 0;
  /** A ring gone through, or something caught. */ onRing = (_a: Activity, _p: Vector3) => {}; onCatch = (_a: Activity, _p: Vector3) => {};
  constructor(scene: Scene, private readonly field: Field) {
    this.state = new InstancedBufferAttribute(new Float32Array(RINGS * 2), 2); const mat = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uC: this.tone, uTime: G.uTime, uNoise: G.uNoise },
      vertexShader: 'attribute vec2 aK; varying vec2 k; varying vec3 vN, vW, vO; void main(){ k = aK; vO = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform vec3 uC; uniform float uTime; uniform sampler2D uNoise; varying vec2 k; varying vec3 vN, vW, vO; void main(){ vec3 to = cameraPosition - vW; float d = length(to), r = length(vO.xy), a = atan(vO.y, vO.x), f = 1. - abs(dot(vN / max(length(vN), 1e-5), to / max(d, 1e-4))), n = texture(uNoise, vec2(a * .4775, r * .5 - uTime * .22)).r; float tube = step(.93, r) * (.42 + .8 * f + .5 * smoothstep(.52, .72, n)), film = step(r, .93) * smoothstep(.35, .93, r) * smoothstep(.42, .75, n) * .20; float run = pow(max(.5 + .5 * sin(a * 2. - uTime * 3.), 1e-5), 4.); vec3 c = mix(uC, vec3(1., .82, .42), k.x * .55) * (tube + film) * (.30 + .85 * k.x + run * k.x * .8) * (1. - k.y); gl_FragColor = vec4(c * smoothstep(210., 90., d), 1.); }' });
    const make = (g: BufferGeometry) => { g.setAttribute('aK', this.state); const m = new InstancedMesh(g, mat, RINGS); m.frustumCulled = false; m.renderOrder = 19; m.visible = false; m.count = 0; scene.add(m); return m; }; this.hoop = make(new TorusGeometry(1, 0.034, 8, 72)); this.film = make(new CircleGeometry(0.94, 48)); this.film.instanceMatrix = this.hoop.instanceMatrix;
    for (const k of ['fish', 'bait', 'shell', 'pearl', 'spark', 'relic', 'post'] as Look[]) { const m = new InstancedMesh(model(k), GLINT, PREY); m.frustumCulled = false; m.renderOrder = 17; m.visible = false; scene.add(m); this.looks.set(k, m); } this.auras = new Auras(scene, PREY);
  }
  /** Clear away whatever is set out; `rest` is how long before anything else is. */
  clear(rest = 0) { this.run = this.hunt = null; this.n = 0; for (const p of this.prey) p.on = false; this.pause = rest; this.hoop.visible = this.film.visible = false; for (const m of this.looks.values()) m.visible = false; this.auras.flush(); }
  /** Leave a finished run alone for a little while before setting out another. */
  finish(a: Activity) { if (this.run === a) { this.run = null; this.at = this.n; } if (this.hunt === a) { this.hunt = null; for (const p of this.prey) p.on = false; } this.pause = 6; }
  /** How far the next ring is, and what is still about; for tests. */
  get state2() { return { ring: this.run?.id ?? null, next: this.run && this.at < this.n ? this.rings[this.at].p.toArray() : null, hunt: this.hunt?.id ?? null, prey: this.prey.filter((p) => p.on).map((p) => p.p.toArray()) }; }

  // ------------------------------------------------------------ setting out
  /** @param toward a heading to prefer to the one you are on. */
  private lay(a: Activity, p: RingPlay, me: Body, yaw: number, from: number) {
    const n = Math.min(RINGS, a.goal - from); for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) if (p.shape === 'sky' ? this.climb(p, me, n, turn) : this.trace(p, me, yaw + turn * 0.52, n)) { this.run = a; this.at = 0; this.n = n; this.aim(); this.tone.value.set(p.color); for (const r of this.rings) r.k = r.pop = 0; return true; } return false;
  }
  /** Turn every ring to face along the run. */
  private aim() { for (let i = 0; i < this.n; i++) { const a = this.rings[Math.max(0, i - 1)].p, b = this.rings[Math.min(this.n - 1, i + 1)].p; this.rings[i].dir.copy(b).sub(a); if (this.rings[i].dir.lengthSq() < 1e-6) this.rings[i].dir.copy(Zp); this.rings[i].dir.normalize(); } }
  /** A winding line of rings ahead. @returns false if the ground is in the way. */
  private trace(p: RingPlay, me: Body, yaw: number, n: number) {
    const F = this.field, seed = this.R() * TAU; let x = me.pos.x, z = me.pos.z, h = yaw, was = F.ground(x, z); for (let i = 0; i < n; i++) {
      h += Math.sin(i * 1.15 + seed) * (p.shape === 'low' || p.shape === 'petal' ? 0.42 : 0.2); const go = i ? p.gap : p.gap * 1.5; x -= Math.sin(h) * go; z -= Math.cos(h) * go; const g = F.ground(x, z), s = F.surf(x, z), y = this.level(p.shape, p, g, s, me.pos.y, i, was); if (y === null || !F.inside(x, z, me.flyer)) return false; was = g; this.rings[i].p.set(x, y, z); this.rings[i].r = p.r;
    } return true;
  }
  /** The height a ring belongs at, or null where one cannot go. */
  private level(k: Shape, p: RingPlay, g: number, s: number, y: number, i: number, was: number): number | null {
    switch (k) {
      case 'hoops': return g < s - 3.4 ? p.h + 0.35 * Math.sin(i * 1.9) : null;
      case 'current': return g < s - p.r * 2 - 1.4 ? clamp(Math.min(y, -2.4) - 0.3 * i, g + p.r + 0.5, s - p.r - 0.5) : null;
      case 'jet': return g < s - p.r * 2 - 2.4 ? clamp(y - 1.1 * i, g + p.r + 0.8, s - p.r - 0.8) : null;
      default: return g > Math.max(s, -50) + 0.15 && Math.abs(g - was) < p.gap * 0.42 ? g + p.h + p.h * 0.22 * Math.sin(i * 1.7) : null;
    }
  }
  /** Rings that wind up a column of warm air, or up a spiral ahead where there is none. */
  private climb(p: RingPlay, me: Body, n: number, turn: number) {
    let c: Column | null = null, d = 170; for (const k of this.field.columns) { const q = Math.hypot(k[0] - me.pos.x, k[1] - me.pos.z); if (k[5] - k[4] > 20 && q < d) { d = q; c = k; } } if (!c && turn > 3) return false;
    const cx = c ? c[0] : me.pos.x + 40 * Math.sin(turn), cz = c ? c[1] : me.pos.z + 40 * Math.cos(turn), rad = Math.max(p.gap * 0.62, (c?.[2] ?? 12) * 0.85), g = Math.max(this.field.ground(cx, cz), this.field.surf(cx, cz), -1), lo = g + p.h + p.r, hi = Math.max(lo + 12, (c?.[5] ?? g + 50) * 0.8), a0 = Math.atan2(me.pos.z - cz, me.pos.x - cx), step = p.gap / rad;
    for (let i = 0; i < n; i++) { const a = a0 + i * step, x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad; this.rings[i].p.set(x, Math.max(lerp(lo, hi, n > 1 ? i / (n - 1) : 0), this.field.ground(x, z) + p.r + 3), z); this.rings[i].r = p.r; } return true;
  }
  private scatter(a: Activity, p: CatchPlay, me: Body, from: number) {
    const F = this.field, R = this.R, n = p.at ? Math.min(PREY, p.at.length) : Math.min(PREY, a.goal - from + 2); let got = 0; for (const q of this.prey) q.on = false;
    for (let i = 0; i < n; i++) for (let t = 0; t < 14; t++) {
      const w = (i / n) * TAU + (R() - 0.5) * (0.8 + t * 0.3), d = lerp(p.from, p.to, R()), x = p.at ? p.at[i][0] : me.pos.x + Math.cos(w) * d, z = p.at ? p.at[i][1] : me.pos.z + Math.sin(w) * d, g = F.ground(x, z), s = F.surf(x, z), y = this.rest(p, me, g, s, R); if (y === null || (!p.at && !F.inside(x, z, me.flyer))) { if (p.at) break; continue; }
      const q = this.prey[got++]; q.on = true; q.home.set(x, y, z); q.p.copy(q.home); q.v.set(0, 0, 0); q.lit = q.k = 0; q.yaw = R() * TAU; break;
    } if (got) this.hunt = a; return got > 0;
  }
  /** The height something to catch belongs at, or null where it cannot be. */
  private rest(p: CatchPlay, me: Body, g: number, s: number, R: () => number): number | null {
    switch (p.look) {
      case 'bait': return g < s - 4 ? s + 0.04 : null; case 'post': return g > Math.max(s, -50) + 0.3 ? g + p.h : null; case 'relic': return g + p.h; case 'shell': return g < s - 0.8 ? g + p.h : null; case 'pearl': return g > -22 && Math.abs(g - me.pos.y) < 1.6 ? g + p.h : null;
      default: return me.flyer ? (g > 0.15 ? g + p.h * (0.7 + 0.6 * R()) : null) : g < s - 2.2 - me.size * 0.3 ? clamp(me.pos.y + (R() - 0.5) * 2 * p.h, g + 0.6 + me.size * 0.25, s - 0.7 - me.size * 0.15) : null;
    }
  }

  // ------------------------------------------------------------ time
  /** @param at how far along each activity already is. `heading` is the way the player faces, or the way a course should lead. */
  step(dt: number, t: number, me: Body, list: readonly Activity[], heading: (a: Activity) => number, at: (a: Activity) => number) {
    this.pause -= dt; this.wait -= dt; const run = list.find((a) => a.play.kind === 'rings') ?? null, hunt = list.find((a) => a.play.kind === 'catch') ?? null; if ((this.run && this.run !== run) || (this.hunt && this.hunt !== hunt)) this.clear();
    if (this.pause <= 0 && this.wait <= 0 && !me.air) {
      if (run && !this.run && run.play.kind === 'rings') { if (!this.lay(run, run.play, me, heading(run), Math.floor(at(run)))) this.wait = 1.5; } else if (hunt && hunt.play.kind === 'catch' && (!this.hunt || !this.prey.some((p) => p.on))) { if (!this.scatter(hunt, hunt.play, me, Math.floor(at(hunt)))) this.wait = 1.5; }
      /* left behind: pick it all up, and set it down again nearer */ const lost = run && this.run && run.play.kind === 'rings' && this.at < this.n && this.rings[this.at].p.distanceTo(me.pos) > (run.play.shape === 'sky' ? 240 : run.play.gap * 5 + 6); if (lost) { this.run = null; this.wait = 0.4; }
      if (this.hunt && hunt?.play.kind === 'catch' && !hunt.play.at) { let d = 1e9; for (const p of this.prey) if (p.on) d = Math.min(d, p.p.distanceTo(me.pos)); if (d > hunt.play.to * 2.4 + 4) { this.hunt = null; this.wait = 0.4; } }
    }
    this.hoops(dt, me); this.chase(dt, t, me);
  }
  private hoops(dt: number, me: Body) {
    const a = this.run; if (a && this.at < this.n) { const r = this.rings[this.at]; if (P.copy(me.pos).sub(r.p).length() < r.r + me.size * 0.12 && Math.abs(P.dot(r.dir)) < Math.max(0.6, r.r * 0.6)) { r.pop = 0.01; this.at++; this.onRing(a, r.p); } }
    let on = false; for (let i = 0; i < RINGS; i++) { const r = this.rings[i], gone = i < this.at; r.k = damp(r.k, a && i === this.at ? 1 : 0, 5, dt); if (r.pop > 0) r.pop = Math.min(1, r.pop + dt * 1.7); const show = i < this.n && (a ? !gone || (r.pop > 0 && r.pop < 1) : r.pop > 0 && r.pop < 1); on ||= show; S.setScalar(show ? r.r * (1 + r.pop * 0.8 + 0.03 * r.k) : 0); this.hoop.setMatrixAt(i, M.compose(r.p, Q.setFromUnitVectors(Zp, r.dir), S)); this.state.setXY(i, r.k, r.pop); }
    this.hoop.visible = this.film.visible = on; this.hoop.count = this.film.count = this.n; if (on) this.hoop.instanceMatrix.needsUpdate = this.state.needsUpdate = true;
  }
  private chase(dt: number, t: number, me: Body) {
    const a = this.hunt, p = a?.play; for (const [k, m] of this.looks) if (!p || p.kind !== 'catch' || p.look !== k) m.visible = false; if (!a || !p || p.kind !== 'catch') { this.auras.flush(); return; } const m = this.looks.get(p.look)!, F = this.field; this.col.set(COLOR[p.look]);
    for (let i = 0; i < PREY; i++) {
      const q = this.prey[i]; q.lit = Math.max(0, q.lit - dt); const seen = q.on && (!p.hidden || q.lit > 0); q.k = damp(q.k, seen ? 1 : 0, 7, dt); if (q.on && p.flee) this.dart(q, p, me, dt, t + i * 1.7); const d = q.p.distanceTo(me.pos), flat = Math.hypot(q.p.x - me.pos.x, q.p.z - me.pos.z);
      if (seen && this.hunt === a && (p.by === 'touch' ? d < p.r + me.size * 0.32 : p.by === 'dive' && (me.stoop > 0.35 || me.pull > 0) && flat < p.r && me.pos.y - F.surf(q.p.x, q.p.z) < 5)) { q.on = false; this.onCatch(a, q.p); }
      const bob = p.look === 'fish' || p.look === 'post' || p.look === 'bait' ? 0 : SIZE[p.look] * 0.18 * Math.sin(t * 1.8 + i), y = p.look === 'bait' && q.on ? F.surf(q.p.x, q.p.z) + 0.05 : q.p.y + bob; if (p.look === 'fish') Q.setFromAxisAngle(UP, q.yaw + 0.22 * Math.sin(t * 17 + i * 2)); else Q.setFromAxisAngle(UP, p.look === 'post' ? i : t * (p.look === 'bait' ? 0.5 : 0.9) + i); P.set(q.p.x, y, q.p.z); m.setMatrixAt(i, M.compose(P, Q, S.setScalar(SIZE[p.look] * q.k * (p.look === 'fish' ? clamp(me.size / 3, 0.7, 1.8) : 1))));
      if (q.k > 0.02) this.auras.set(i, P, this.col, SIZE[p.look] * (p.look === 'bait' ? 0.9 : 2.4), q.k * (p.look === 'bait' ? 0.30 : 0.42)); else this.auras.out(i);
    } m.visible = true; m.instanceMatrix.needsUpdate = true; this.auras.flush();
  }
  /** Silver and gone: away from the mouth, with a jink in it, and never far from home. */
  private dart(q: Prey, p: CatchPlay, me: Body, dt: number, t: number) {
    const v = p.flee!, near = v * 2, d = D.copy(q.p).sub(me.pos).length(), fear = clamp(1.3 - d / near, 0, 1); if (d > 1e-3) D.multiplyScalar(1 / d); P.copy(q.home).sub(q.p).multiplyScalar(1 / (v * 3)); D.multiplyScalar(fear).addScaledVector(P, 1 - fear * 0.55); const s = Math.sin(t * 2.7) * (0.35 + 0.5 * fear), x = D.x; D.x += D.z * s + 0.25 * Math.sin(t * 0.7); D.z += -x * s + 0.25 * Math.cos(t * 0.6); D.y = D.y * 0.5 + 0.12 * Math.sin(t * 1.3); D.clampLength(0.25, 1).multiplyScalar(v * (0.35 + 0.65 * fear));
    q.v.lerp(D, 1 - Math.exp(-4 * dt)); P.copy(q.p).addScaledVector(q.v, dt); const g = this.field.ground(P.x, P.z), s2 = this.field.surf(P.x, P.z), lo = g + (me.flyer ? p.h * 0.5 : 0.5 + me.size * 0.12), hi = me.flyer ? g + p.h * 2.2 : s2 - 0.6; if (lo > hi) { q.v.multiplyScalar(-0.6); return; } q.p.set(P.x, clamp(P.y, lo, hi), P.z); q.yaw = Math.atan2(-q.v.x, -q.v.z);
  }
  /** A roar, or an echo, has gone out from here. @returns how many it reached. */
  call(at: Vector3) { const a = this.hunt, p = a?.play; if (!a || p?.kind !== 'catch') return 0; let n = 0; for (const q of this.prey) { if (!q.on) continue; const d = q.p.distanceTo(at); if (p.hidden) { if (d < 48) { q.lit = 9; n++; } } else if (p.by === 'call' && d < p.r && this.hunt === a) { q.on = false; n++; this.onCatch(a, q.p); } } return n; }
}
