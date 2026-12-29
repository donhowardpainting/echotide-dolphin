import { Mesh, Vector3, Vector4, type BufferGeometry, type Scene, type ShaderMaterial } from 'three';
import { clamp, damp, smooth, TAU, wrapPi } from '../core/math';
import { seaMaterial, usePart } from '../core/materials';
import { Geo, mirror, type Section, type Station } from './Geo';
import { isDive, Temper, type HuntCore, type HuntMove } from './HuntCore';
import { lightFur } from './lod';
import type { PodSea } from './OrcaSwarm';
import { SCALE_TABLE } from './ScaleTable';
import { BODY, DORSAL, EYE, flap, FLUKE, KIT, PEC, spine } from './skinkit';

const L = SCALE_TABLE['blue-whale'].metres, HALF = L / 2, RADIUS = SCALE_TABLE['blue-whale'].bodyRadius;

/** Twenty-eight metres, sculpted at life size: a flat U of a head, a long clean trunk, and hardly any fin at all until the flukes. */
function blueWhaleGeo() {
  const g = new Geo(), light = lightFur(), st: Station[] = [
    [-14.0, 0.20, 0.08, 0.14, -0.30], [-13.7, 0.78, 0.22, 0.42, -0.30], [-12.9, 1.28, 0.38, 0.92, -0.26], [-11.6, 1.60, 0.58, 1.44, -0.18], [-10.0, 1.80, 0.90, 1.86, -0.08], [-8.2, 1.95, 1.34, 2.05, 0], [-6.0, 2.04, 1.70, 2.06, 0], [-3.4, 2.05, 1.86, 1.94, 0], [-0.6, 1.94, 1.86, 1.74, 0.02],
    [2.2, 1.70, 1.72, 1.48, 0.06], [4.8, 1.36, 1.46, 1.18, 0.12], [7.2, 0.96, 1.14, 0.88, 0.17], [9.2, 0.60, 0.82, 0.62, 0.20], [10.9, 0.34, 0.56, 0.44, 0.22], [12.1, 0.22, 0.34, 0.30, 0.22], [12.8, 0.08, 0.10, 0.10, 0.22],
  ];
  /* sixty-odd pleats from chin to navel: real grooves, which the shader deepens */ g.loft(st, light ? 78 : 130, light ? 84 : 176, [BODY, 0, 0, 0], (z, a) => { const s = Math.sin(a), under = clamp((-s - 0.10) * 2.6, 0, 1) * smooth(1.6, -1.2, z) * smooth(-13.9, -12.9, z); return 1 - under * 0.020 * (0.5 + 0.5 * Math.cos(a * 88)); });
  const pec: Section[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pec.push([[1.72 + 2.95 * t, -0.92 - 1.25 * t, -7.35 + 0.75 * t + 1.75 * t * t], [1.66 + 2.90 * t, -0.98 - 1.25 * t, -6.05 + 0.85 * t + 0.98 * t * t], 0.24 * (1 - t * 0.86)]); }
  g.foil(pec, light ? 16 : 30, 9, [PEC, 0, 0, 1]).foil(mirror(pec), light ? 16 : 30, 9, [PEC, 0, 0, -1]);
  /* the fin: a hook the size of a dinner tray, three quarters of the way back */ g.foil([[[0, 1.22, 6.65], [0, 1.04, 7.95], 0.13], [[0, 1.46, 7.05], [0, 1.36, 7.86], 0.09], [[0, 1.64, 7.48], [0, 1.59, 7.92], 0.045], [[0, 1.70, 7.86], [0, 1.69, 8.00], 0.01]], 12, 8, [DORSAL, 0, 0, 0]);
  const fl: Section[] = [[[0, 0.22, 11.55], [0, 0.22, 12.98], 0.21], [[0.85, 0.22, 11.95], [0.80, 0.22, 13.22], 0.16], [[1.85, 0.22, 12.45], [1.80, 0.22, 13.40], 0.10], [[2.85, 0.22, 13.02], [2.80, 0.22, 13.62], 0.055], [[3.45, 0.22, 13.52], [3.42, 0.22, 13.86], 0.022], [[3.66, 0.22, 13.88], [3.65, 0.22, 14.0], 0.005]];
  g.foil(fl, light ? 20 : 40, 9, [FLUKE, 0, 0, 1]).foil(mirror(fl), light ? 20 : 40, 9, [FLUKE, 0, 0, -1]);
  for (const s of [-1, 1]) { g.blob([s * 1.735, -0.42, -10.15], [0.07, 0.085, 0.10], 10, 14, [EYE, 0, 0, s]); g.tube([[s * 0.13, 0.62, -10.9], [s * 0.20, 0.79, -10.35], [s * 0.10, 0.90, -9.75]], [0.05, 0.15, 0.05], 8, [BODY, 0.1, 5, 0], 4); }
  g.tube([[0, 0.05, -13.2], [0, 0.32, -12.0], [0, 0.60, -10.9]], [0.02, 0.085, 0.06], 8, [BODY, 0.1, 0, 0], 4); return g.build();
}
const SKIN = {
  local: `${flap('float a = .22 * sin(uSwim.x * .5 + 1.) * uSwim.y * 6. + .10 * uSwim.w * aPart.w; p.y += s * s * 2.6 * a; p.z += s * s * .4 * cos(uSwim.x * .5) * uSwim.y * 4.;')} if (aPart.x > 2.5 && aPart.x < 3.5) { float a = clamp(-3.2 * uSwim.y * cos(uSwim.x - 4.4), -.5, .5); p.y -= (p.z - 11.6) * a * .8; n.z += a * n.y; } ${spine(-14, 28, 'y', '2.5', '.5')}
    { /* flukes thrown up before they come down */ float s = smoothstep(2., 13., p.z); p.y += uAct.x * s * s * 5.2; n.z -= uAct.x * s * .55 * n.y; }`,
  frag: `float y = vO.y, z = vO.z; vec4 n1 = texture(uNoise, vO.zy * .055 + vO.x * .03), n2 = texture(uNoise, vO.zx * .23 + vO.y * .17), n3 = texture(uNoise, vO.zy * .62 + vO.x * .41);
    vec3 deep = vec3(.066, .112, .158), slate = vec3(.215, .305, .370), pale = vec3(.56, .63, .655); float mot = smoothstep(.36, .64, n2.r * .62 + n3.g * .42); alb = mix(deep, slate, mot * .72 + .18 * n1.g); /* mottled like light through leaves, no two flanks the same */ alb = mix(alb, pale * .82, smoothstep(.62, .78, n3.r * .6 + n2.g * .45) * .42);
    float under = smoothstep(.12, -1.15, y + (n1.r - .5) * .9 + .55 * smoothstep(2., 9., z)); alb = mix(alb, pale * (.86 + .22 * n2.g), under * .84); if (vPart.x < .5) {
      float pl = smoothstep(-.08, -.42, y) * smoothstep(1.7, -1., z) * smoothstep(-13.9, -13., z), gr = .5 + .5 * cos(vUv.x * 552.92); alb *= mix(1., .46 + .54 * smoothstep(.06, .55, gr), pl); ao *= mix(1., .68 + .32 * gr, pl); float m = -.30 - .10 * smoothstep(-13.6, -11.5, z) + .16 * smoothstep(-11.6, -10.4, z) - .75 * smoothstep(-10.2, -9.2, z); alb = mix(alb, deep * .32, smoothstep(.055, .012, abs(y - m)) * smoothstep(-9.1, -9.7, z)); if (vPart.z > 4.5) alb = mix(alb, deep * .5, .65); }
    if (vPart.x > .5 && vPart.x < 1.5) alb = mix(alb, pale, smoothstep(.1, -.4, vTop) * .75); if (vPart.x > 2.5 && vPart.x < 3.5) alb = mix(alb * .9, pale * .8, smoothstep(.2, -.5, vTop) * .35);
    float rk = rakes(vO.zy * vec2(.10, .42) + vO.x * .07); alb = mix(alb, pale, rk * .26); N = bumpy(N, .012 * n3.g + .008 * n2.r - .004 * rk, .10); gloss = .40 + .20 * n3.r; sss = .05; ao *= .72 + .28 * smoothstep(-2., .6, y);
    { vec2 q = vec2(z + 10.15, y + .42) / .092; if (vPart.x > 3.5 && vPart.x < 4.5) { ball(q * .92, vec3(.060, .046, .036), .45, .8, alb, gloss, emis); sss = 0.; } else if (vPart.x < .5 && abs(vO.x) > 1.3) lids(q, deep * .7, vec3(.014), alb, N, ao); }
    { float fr = pow(max(1. - max(dot(N, V), 0.), 1e-5), 2.6); emis += vec3(1., .42, .10) * uAct.y * (.05 + .5 * fr); /* a warning, along the edges only */ float run = .5 + .5 * sin(z * .9 - uTime * 2.2 + n1.r * 5.); emis += mix(vec3(1.25, .86, .30), vec3(.36, .95, 1.), run * .45) * uAct.z * (fr * 1.1 + .55 * smoothstep(.60, .80, n3.g) * run); }`,
};

/** Deep open water past the edge of the reef, where there is room for something this long. */
export const DEEP = { x: 94, z: -14, orbit: 25, roam: 36, y: -19 };
export type WhaleMood = 'roam' | 'hunted' | 'yield' | 'depart';
const A = new Vector3(), B = new Vector3();

/** The largest animal there has ever been, going about its business; and, if a pod has come for it, wearing down with great dignity. */
export class BlueWhale {
  readonly id = 'blue-whale'; readonly pos = new Vector3(DEEP.x, DEEP.y, DEEP.z + DEEP.orbit); readonly vel = new Vector3(); yaw = Math.PI / 2; pitch = 0; roll = 0; speed = 2.6; readonly half = HALF; readonly radius = RADIUS; readonly size = L; mood: WhaleMood = 'roam'; t = 0; temper: Temper | null = null; private core: HuntCore | null = null;
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>; private readonly swim = new Vector4(0, 0.05, 0, 0); private readonly act = new Vector4(0, 0, 0, 0); private turnV = 0; private gold = 0; private spin = 0; private lean = 1; private shoveV = 0; /** Seconds of flinching from a blow. */ pain = 0; private seen = 0;
  /** What it does, for the game to hear. `at` is where. */ onMove: (stage: 'warn' | 'strike' | 'land' | 'reel', m: HuntMove | null) => void = () => {};
  constructor(scene: Scene) {
    const m = usePart(seaMaterial({ coat: true, noShadow: false, uniforms: { uSwim: { value: this.swim }, uAct: { value: this.act } }, vhead: 'uniform vec4 uSwim, uAct; varying float vTop;', local: `vTop = normal.y; ${SKIN.local}`, fhead: `uniform vec4 uAct; varying float vTop; ${KIT}`, frag: SKIN.frag })); this.mesh = new Mesh(blueWhaleGeo(), m); this.mesh.rotation.order = 'YXZ'; this.mesh.frustumCulled = false; scene.add(this.mesh); this.pose(0);
  }
  forward(o: Vector3) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  /** The middle of the flukes. */
  tail(o: Vector3) { return this.forward(o).multiplyScalar(-HALF * 0.9).add(this.pos); }
  reset() { this.mood = 'roam'; this.core = this.temper = null; this.pos.set(DEEP.x, DEEP.y, DEEP.z + DEEP.orbit); this.vel.set(0, 0, 0); this.yaw = Math.PI / 2; this.pitch = this.roll = this.turnV = this.gold = this.spin = this.pain = this.shoveV = 0; this.speed = 2.6; this.act.set(0, 0, 0, 0); this.pose(0); }
  place(x: number, y: number, z: number, yaw: number) { this.pos.set(x, y, z); this.yaw = yaw; this.pitch = this.roll = this.turnV = 0; this.pose(0); }
  /** The pod has come. */
  hunted(core: HuntCore) { this.core = core; this.temper = new Temper(core); this.temper.until = 3.5; this.mood = 'hunted'; this.t = 0; }
  release() { if (this.mood === 'hunted') this.mood = 'depart'; this.core = this.temper = null; this.t = 0; this.act.y = 0; }
  /** It has given all it had. It rises, breathes, and is let go. */
  yields() { this.mood = 'yield'; this.temper = this.core = null; this.t = 0; }
  /** Moved by a blow, a very little. */
  shove(d: Vector3, v: number) { this.vel.addScaledVector(d, v * 0.05); this.pain = 1; this.shoveV = v; }
  reel() { this.temper?.reel(); this.onMove('reel', null); }
  get striking(): HuntMove | null { return this.temper?.state === 'strike' ? this.core!.move : null; }

  step(dt: number, sea: PodSea) {
    this.t += dt; this.pain = Math.max(0, this.pain - dt * 2.2); const c = this.core, T = this.temper, p = this.pos; let wantY = DEEP.y, rate = 0.10, pace = 2.6, lift = 0, warn = 0;
    /* It circles its own deep water whatever happens, so there is always room under it. */ const an = Math.atan2(p.z - DEEP.z, p.x - DEEP.x) - 0.7, far = Math.hypot(p.x - DEEP.x, p.z - DEEP.z), ring = this.mood === 'hunted' ? DEEP.orbit * 0.9 : DEEP.orbit; let gx = DEEP.x + Math.cos(an) * ring, gz = DEEP.z + Math.sin(an) * ring;
    if (c && T) {
      const began = T.step(dt), m = c.move; if (began === 'warn' || began === 'strike' || began === 'reel') { if (began === 'strike' && m === 'roll') { this.spin = TAU; this.lean = c.roll() < 0.5 ? 1 : -1; } this.seen = 0; this.onMove(began, m); }
      rate = 0.16; pace = T.state === 'reel' ? 1.2 : c.command === 'surround' ? 3.4 : c.phase === 3 ? 3.6 : 5.0; pace *= 0.75 + 0.25 * c.k; wantY = -11 - 5 * Math.sin(this.t * 0.11); if (T.state === 'warn') warn = smooth(0, 0.5, T.t / T.until);
      if (T.state === 'warn' && m === 'fluke') lift = smooth(0, T.until, T.t); if (T.state === 'strike' && m === 'fluke') { lift = 1 - 1.5 * smooth(0, 0.42, T.t) + 0.5 * smooth(0.5, T.until, T.t); if (!this.seen && T.t > 0.38) { this.seen = 1; this.onMove('land', m); } } if (T.state === 'strike' && m === 'roll' && !this.seen && T.t > 0.55) { this.seen = 1; this.onMove('land', m); }
      if (isDive(m) && T.state === 'strike') { wantY = -40; pace = 6.4; } wantY += (-3.4 - wantY) * c.lift;
    } else if (this.mood === 'yield') { pace = 2.2; wantY = this.t < 9 ? -1.0 : -8; rate = 0.05; this.gold = damp(this.gold, this.t < 10 ? 1 : 0, 0.9, dt); if (this.t > 13) { this.mood = 'depart'; this.t = 0; } } else { this.gold = damp(this.gold, 0, 0.6, dt); wantY = DEEP.y + 5 * Math.sin(this.t * 0.05); if (this.mood === 'depart') { pace = 4.2; if (this.t > 12) this.mood = 'roam'; } }
    if (far > DEEP.roam) { gx = DEEP.x; gz = DEEP.z; rate *= 1.6; }
    const e = wrapPi(Math.atan2(p.x - gx, p.z - gz) - this.yaw); this.turnV = damp(this.turnV, clamp(e * 0.5, -rate, rate), 0.7, dt); this.yaw = wrapPi(this.yaw + this.turnV * dt); this.speed = damp(this.speed, pace, 0.45, dt);
    const nose = this.forward(A).multiplyScalar(HALF * 0.8), floor = Math.max(sea.ground(p.x, p.z), sea.ground(p.x + nose.x, p.z + nose.z), sea.ground(p.x - nose.x, p.z - nose.z)) + RADIUS + 1.6, roof = sea.surf(p.x, p.z) - RADIUS * 0.55; wantY = Math.min(Math.max(wantY, floor), roof);
    this.pitch = damp(this.pitch, clamp((wantY - p.y) * 0.055, -0.55, this.mood === 'yield' && this.t > 3 && this.t < 7 ? 0.34 : 0.45), 0.6, dt); this.vel.lerp(this.forward(B).multiplyScalar(this.speed), 1 - Math.exp(-0.9 * dt)); p.addScaledVector(this.vel, dt); p.y += (wantY - p.y) * (1 - Math.exp(-(isDive(c?.move ?? null) || (c?.lift ?? 0) > 0.3 ? 0.55 : 0.16) * dt)); if (p.y < floor) p.y = damp(p.y, floor, 2, dt);
    if (this.spin > 0) this.spin = Math.max(0, this.spin - (TAU / 2.0) * dt); this.roll = this.lean * (this.spin > 0 ? TAU - this.spin : 0) - this.turnV * 1.4 + (T?.state === 'reel' ? 0.35 * smooth(0, 0.6, T.t) * smooth(T.until, T.until - 0.8, T.t) : 0) + 0.05 * this.pain * Math.sin(this.t * 17) * Math.min(1, this.shoveV / 6);
    this.act.x = damp(this.act.x, lift, 9, dt); this.act.y = damp(this.act.y, warn, 6, dt); this.act.z = this.gold; this.pose(dt);
  }
  private pose(dt: number) {
    const m = this.mesh, k = this.speed / 6.4; m.position.copy(this.pos); m.rotation.set(this.pitch, this.yaw, this.roll); this.swim.x += dt * (0.62 + 0.95 * k); this.swim.y = 0.036 + 0.030 * k; this.swim.z = clamp(this.turnV * 3.4, -1, 1); this.swim.w = clamp(-this.turnV * 2, -0.5, 0.5); m.updateMatrixWorld();
  }
}
