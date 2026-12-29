import { DepthTexture, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, RedFormat, Scene, ShaderMaterial, UnsignedIntType, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Cue, EraVoice } from '../audio/AudioEngine';
import { ChaseCamera } from '../core/ChaseCamera';
import { CLIMATES, type EraClimate } from '../core/eras';
import type { Deed } from '../core/facts';
import { Thermals } from '../worlds/Thermals';
import { CUSTOM, type EraForm, type EraWorldId } from '../core/forms';
import { profile, type Genome } from '../core/genome';
import { G, setClimate } from '../core/globals';
import type { Ctl } from '../core/Input';
import { clamp, damp, lerp, rng, smooth, type Rng } from '../core/math';
import { SEA, seaUniforms } from '../core/materials';
import { INK, MIST, Particles, Pulses, Rings, SAND, SPARK, Splashes, SPRAY } from '../worlds/Effects';
import { oceanSkin, skyDome } from '../worlds/SeaSkin';
import { world } from '../core/WorldState';
import { Elements } from '../worlds/Elements';
import { shoal, waveHeight } from '../worlds/Waves';
import { Beast, BUILDS, customBuild, type Place, type Species } from './Beast';
import { chimera } from './chimera';
import { EraEcology } from './EraEcology';
import { EraFlora } from './EraFlora';
import { canyonZ, CAVE, EraTerrain, KOPJE, POOL, VOLCANO } from './EraTerrain';
import { Moths } from './Moths';
import { ERA_HEAD, eraUniforms } from './shade';

/** What an era tells the game about, so it can be heard, felt, scored and written down. */
export interface EraHooks { sound(k: EraVoice, b: Beast, near: number): void; shake(k: number): void; toast(t: string, s?: string): void; deed(d: Deed, b: Beast): void; score(n: number): void; hurt(cost: number): void; /** The sound of a movement. */ cue(k: Cue, much?: number): void; /** A moment worth a breath of slow motion. */ savour(sec?: number): void }
/** How the player is steering the camera this step. */
export interface Drive { ctl: Ctl; steer: boolean; held: boolean; /** Thumbs: a gentle push on the stick stalks. */ touch: boolean; /** A controller's stick, which can be pushed gently on purpose. */ analog?: boolean; turn: { x: number; y: number }; look: { x: number; y: number } }
interface Den { of: Species; n: number; at: [x: number, z: number]; orbit: number; depth?: number }
const DENS: Record<EraWorldId, Den[]> = {
  savanna: [{ of: 'lion', n: 1, at: [10, 18], orbit: 5 }, { of: 'lioness', n: 3, at: [13, 20], orbit: 5 }, { of: 'gazelle', n: 11, at: [-16, -20], orbit: 9 }, { of: 'hyena', n: 4, at: [46, -34], orbit: 8 }, { of: 'bat', n: 7, at: [CAVE.x, CAVE.z + 34], orbit: 15, depth: 9.5 }],
  cretaceous: [{ of: 'trex', n: 2, at: [-8, 20], orbit: 14 }, { of: 'velociraptor', n: 5, at: [6, 4], orbit: 7 }, { of: 'pteranodon', n: 6, at: [-22, -66], orbit: 30, depth: 34 }, { of: 'mosasaurus', n: 2, at: [104, -20], orbit: 26, depth: -11 }, { of: 'hadrosaur', n: 6, at: [-22, -24], orbit: 9 }, { of: 'triceratops', n: 2, at: [16, -30], orbit: 8 }, { of: 'xiphactinus', n: 7, at: [88, -14], orbit: 13, depth: -8 }],
};
/** Places a cry comes back from, with how high to look and how big they are: the cavern mouth, the great rocks and the water. */
const ECHOES: [x: number, z: number, up: number, r: number][] = [[CAVE.x, CAVE.z + CAVE.r - 1, 5.5, 8], [KOPJE.x, KOPJE.z, 3.5, 7.5], [POOL.x, POOL.z, 1, 9]];
/** Hot ground, once iron is forged or the plates crack: chimneys in the old sea, fumaroles on the plain. */
const VENTS: Record<EraWorldId, [number, number][]> = { savanna: [[-9, 2], [24, -4], [-26, -18], [2, -40]], cretaceous: [[96, -10], [106, 4], [88, -34], [-22, 6], [16, -10], [112, -26]] };
const APEX = new Set<Species>(['lion', 'trex', 'mosasaurus', 'velociraptor']);
const PACK: [number, number][] = [[-3.4, 2.6], [3.6, 3.2], [0.6, 5.4], [-6, 5.6], [6.4, 6]];
const F = new Vector3(), A = new Vector3(), UP = new Vector3(0, 1, 0);

/** A whole era: its land, light, weather and animals, built the first time anyone goes there. */
export class EraWorld implements Place {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(60, 1, 0.08, 2600); readonly chase = new ChaseCamera(); readonly ter: EraTerrain; readonly flora: EraFlora; readonly eco: EraEcology; readonly beasts: Beast[] = []; readonly fx: Particles; readonly rings: Rings; readonly pulses = new Pulses(); readonly splashes = new Splashes(); readonly moths: Moths | null; readonly elements: Elements; readonly thermals: Thermals | null; warm = 0;
  readonly view = { yaw: 0, pitch: 0 }; readonly rnd: Rng; t = 0; body: Beast; prev: Beast | null = null; target: Beast | null = null; above = 1; /** 0 daylight .. 1 dusk where the lens is. */ dusk = 0; /** Pings sent, and what the last one showed. */ pings = 0; echoes = 0; steps = 0;
  private readonly statics = new Group(); private readonly bg: Mesh; private readonly C: EraClimate; private readonly shadowRT: WebGLRenderTarget; private readonly shadowM = new Matrix4(); private flight: { t: number; dur: number; off: Vector3; q: Quaternion; fov: number } | null = null; private idle = 9; private echoAt = new Vector3(); private echoT = 9; private dove = 0; private stalked = 0; private custom: Beast | null = null; private aloft = false; private hushed = false; private wary = 0; private readonly seaLevel: number; private R: Rng;

  constructor(private r: WebGLRenderer, readonly era: EraWorldId, private seed: number, q: { detail: number; shadow: number }, private on: EraHooks) {
    this.C = CLIMATES[era]; this.R = rng(seed ^ 0xe4a); this.rnd = () => this.R(); const s = this.scene, sav = era === 'savanna'; this.seaLevel = sav ? -60 : 0; s.add(this.statics); setClimate(this.C); this.ter = new EraTerrain(this.statics, era); this.flora = new EraFlora(s, this.statics, this.ter, era, seed, q.detail); this.fx = new Particles(s); this.rings = new Rings(s); this.moths = sav ? new Moths(s, (x, z) => this.flora.ground(x, z), seed) : null;
    s.add((this.bg = skyDome('vec3 c = uAbove > .5 ? sky(normalize(vec3(d.x, max(d.y, .012), d.z))) : waterCol(d, max(0., -cameraPosition.y)); if (uAbove > .5) { c = mix(c, uAir.rgb, .55 * exp(-max(d.y, 0.) * 11.)); vec2 g = d.xz / max(d.y + .4, .05) * 46.; vec2 id = floor(g); float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), st = smoothstep(.10, .0, length(fract(g) - .5)) * step(.955, h); c += vec3(.9, .95, 1.2) * st * uDusk * smoothstep(.05, .3, d.y) * (.6 + .4 * sin(uTime * 2. + h * 90.)); } gl_FragColor = vec4(c, 1.);', 'uniform vec4 uAir; uniform float uDusk;', { uAir: G.uAir, uDusk: G.uDusk }))); if (sav) this.waterhole(); else s.add(oceanSkin(0.55));
    for (const d of DENS[era]) for (let i = 0; i < d.n; i++) this.beasts.push(new Beast(d.of, BUILDS[d.of as Exclude<Species, 'custom'>], this.beasts.length, this.rnd, undefined, d.of === 'velociraptor' || d.of === 'gazelle' ? 0.94 + (i % 3) * 0.05 : d.of === 'hadrosaur' && i % 3 === 2 ? 0.62 : 1)); for (const b of this.beasts) s.add(b.skin.mesh);
    this.eco = new EraEcology(this.beasts, this, seed, { struck: (v, caught) => { this.on.sound('thud', v, 1); this.on.shake(0.6 + v.size * 0.05); this.on.score(caught ? 60 : 25); if (caught || this.body.leaping > 0 || this.stalked > 0) this.on.savour(0.34); this.on.deed('strike', this.body); if (this.stalked > 0) this.on.deed('stalk', this.body); }, hurt: (_b, cost, routed) => { this.on.shake(1.2 + cost * 2); this.on.hurt(cost); if (routed) this.on.toast('Driven off', 'Keep your distance and your strength returns'); }, dust: (at, size, wet) => this.dust(at, size, wet), roar: (b) => this.on.sound('roar', b, this.near(b.pos, 120)), pride: () => { if (this.body.species === 'lion') this.on.deed('pack', this.body); }, pack: () => this.on.deed('pack', this.body) });
    this.elements = new Elements(s, { height: (x, z) => this.ter.height(x, z), surf: (x, z) => this.surf(x, z), fx: this.fx, rings: this.rings, pulses: this.pulses }, seed, VENTS[era], q.detail);
    this.thermals = sav ? null : new Thermals(s, ([[26, 14, 11, 5], [-62, -24, 13, 5.5], [70, -66, 13, 5]] as const).map(([x, z, r, up]) => { const y = Math.max(0, this.ter.height(x, z)); return [x, z, r, up, y + 0.5, y + 58]; })); this.chase.floor = (x, z) => this.ground(x, z);
    this.shadowRT = new WebGLRenderTarget(q.shadow, q.shadow, { format: RedFormat, depthTexture: new DepthTexture(q.shadow, q.shadow, UnsignedIntType) }); this.body = this.beasts[0]; this.bakeShadow(); this.reset();
  }
  get name() { return this.era; }
  /** The sun of an era never moves, so everything that stands still is photographed once. */
  bakeShadow() {
    this.bind(); const c = new OrthographicCamera(-128, 128, 128, -128, 1, 330), d = G.uSunW.value.copy(G.uSun.value); c.position.set(4, 0, -62).addScaledVector(d, 165); c.lookAt(4, 0, -62); c.updateMatrixWorld(); const m = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false }), s = new Scene(); s.overrideMaterial = m; s.add(this.statics); G.uShadow.value = null; this.r.setRenderTarget(this.shadowRT); this.r.clear(); this.r.render(s, c); this.r.setRenderTarget(null); this.scene.add(this.statics); this.shadowM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); m.dispose(); G.host = null; this.bind();
  }
  /** Point the shared light, ground and shadow at this era. */
  bind() {
    if (G.host !== this) { G.host = this; setClimate(this.C); G.uHeight.value = this.ter.tex; G.uShadow.value = this.shadowRT.depthTexture; G.uShadowM.value.copy(this.shadowM); G.uEnergy.value = 0; for (const b of G.uBlob.value) b.w = -1; }
    const D = this.C.dusk, k = D ? this.dusk : 0, S = G.uSky.value, a = this.C.air, C = this.C.sky, mix = (v: Vector3, x: readonly number[], y: readonly number[]) => v.set(lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)); G.uDusk.value = k; if (D) { mix(S[0], C.zenith, D.zenith); mix(S[1], C.horizon, D.horizon); mix(S[2], C.haze, D.haze); mix(S[3], C.light, D.light); G.uAir.value.set(lerp(a[0], D.air[0], k), lerp(a[1], D.air[1], k), lerp(a[2], D.air[2], k), lerp(a[3], D.air[3], k)); } else G.uAir.value.set(...a);
    G.uEcho.value.set(this.echoAt.x, this.echoAt.y, this.echoAt.z, this.echoT < 8 ? this.echoT * 34 : -1); G.uEchoK.value = this.echoT < 8 ? Math.pow(1 - this.echoT / 8, 1.4) : 0;
  }
  private waterhole() {
    const m = new Mesh(new PlaneGeometry(58, 58).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: seaUniforms({ ...eraUniforms }), defines: { NO_SHADOW: '' }, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${SEA} ${ERA_HEAD} varying vec3 vW; void main(){ vec2 q = vW.xz; float dep = vW.y - groundAt(q); if (dep < -.05) discard; vec3 V = normalize(cameraPosition - vW), N = normalize(vec3(0., 1., 0.) + vec3(texture(uNoise, q * .16 + uTime * .02).b + texture(uNoise, q * .5 - uTime * .03).b - 1., 0., texture(uNoise, q * .16 + uTime * .02).a + texture(uNoise, q * .5 - uTime * .03).a - 1.) * .22); vec3 R = reflect(-V, N); R.y = abs(R.y); float F = .04 + .80 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 4.); vec3 c = mix(vec3(.10, .15, .11), sky(R), F) + uSky[3] * pow(max(dot(R, uSun), 1e-5), 300.) * 5.; gl_FragColor = vec4(air(c, vW), clamp(.45 + F, 0., 1.) * smoothstep(0., .28, dep)); }` })); m.position.set(POOL.x, 0, POOL.z); m.renderOrder = 9; this.scene.add(m);
  }

  // ------------------------------------------------------------ the place, as bodies feel it
  ground(x: number, z: number) { return this.flora.ground(x, z); } land(x: number, z: number) { return this.ter.height(x, z); } slope(x: number, z: number, o: Vector3) { return this.ter.slope(x, z, o, 1.5); } clear(p: Vector3, r: number) { this.flora.clear(p, r); if (this.era === 'savanna') this.walls(p, r); }
  surf(x: number, z: number) { return this.era === 'cretaceous' ? waveHeight(x, z, this.t) * shoal(-this.ter.height(x, z)) * 0.55 : this.seaLevel; }
  roof(x: number, z: number) { return this.era === 'savanna' ? this.flora.roof(x, z) : 1e3; }
  /** The cavern is solid except at its mouth. */
  private walls(p: Vector3, r: number) { const x = p.x - CAVE.x, z = p.z - CAVE.z, d = Math.hypot(x, z), over = p.y - CAVE.floor; if (d > CAVE.r + 4 || d < CAVE.r - 5 || over > CAVE.top + 2 || (z > 0 && Math.abs(Math.atan2(x, z)) < 0.40 && over < 9)) return; const inside = d < CAVE.r - 1.2, want = inside ? Math.min(d, CAVE.r - 3.2 - r) : Math.max(d, CAVE.r + 2 + r); p.x = CAVE.x + (x / d) * want; p.z = CAVE.z + (z / d) * want; }
  /** Warm air over the lava and up the flank of the mountain. */
  lift(p: Vector3) { if (this.era !== 'cretaceous') return 0; const c = Math.exp(-(((p.z - canyonZ(p.x)) / 13) ** 2)) * smooth(38, 20, p.x) * smooth(-132, -104, p.x) * 6.5, v = Math.exp(-((Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) / 34) ** 2)) * 8; return Math.max(Math.max(c, v) * smooth(112, 66, p.y), this.thermals?.lift(p) ?? 0); }
  private near(at: Vector3, far: number) { return clamp(1 - at.distanceTo(this.body.pos) / far, 0, 1); }
  stepped(b: Beast) { const heavy = b.size > 6, k = this.near(b.pos, heavy ? 60 : 12); if (k <= 0) return; if (b === this.body) this.steps++; if (b === this.body || heavy) this.on.sound('step', b, b === this.body ? 1 : k * k); if (heavy) { this.on.shake(k * k * (b === this.body ? 0.42 : 0.5) * (0.6 + 0.4 * b.gallop)); this.puff(b.pos.x, b.pos.y - b.m.stand, b.pos.z, 7, 0.5 + b.size * 0.03); } else if (b.gallop > 0.4) this.puff(b.pos.x, b.pos.y - b.m.stand, b.pos.z, 2, 0.16); }
  landed(b: Beast, v: number) { const y = b.pos.y - b.m.stand; if (v > 1.5) this.puff(b.pos.x, y, b.pos.z, 12, 0.2 + b.size * 0.05); if (b === this.body && v > 1.5) { this.on.shake(0.35 + v * 0.04); this.on.sound('thud', b, 0.35); } }
  dashed(b: Beast) { const k = this.near(b.pos, 40); if (k <= 0) return; b.forward(F); this.rings.fire(0, A.copy(b.pos).addScaledVector(F, -b.size * 0.2), F, -b.size * 0.8, b.size * 0.08, b.size * 0.5, 0.5, '#FFE2B0', 0, 0.5); if (b.m.gait === 'ground') this.puff(b.pos.x, b.pos.y - b.m.stand, b.pos.z, 10, 0.2 + b.size * 0.04); if (b === this.body) { if (this.springs(b) && b.lunge(this.eco.aim(b))) this.sprung(b, b.crouch > 0.5 ? 1 : 0.75); this.on.sound('dash', b, 1); this.on.shake(0.25); this.on.deed('dash', b); } }
  /** Cats and raptors put a pounce in their dash, from a stalk or at a run; from a standstill it is only a dash. */
  private springs(b: Beast) { return (b.species === 'lion' || b.species === 'velociraptor') && b.grounded && (b.crouch > 0.5 || b.gallop > 0.5); }
  private sprung(b: Beast, k: number) { this.stalked = b.crouch > 0.5 ? 2.2 : this.stalked; this.puff(b.pos.x - b.vel.x * 0.03, b.pos.y - b.m.stand, b.pos.z - b.vel.z * 0.03, 16, 0.34); this.on.shake(0.8 * k); this.on.cue('pounce', k); }
  splashed(b: Beast, v: number) { const p = b.pos, k = this.near(p, 60), y = this.surf(p.x, p.z), n = Math.round(60 * k); this.splashes.fire(p.x, p.z, 1.4); for (let i = 0; i < n; i++) { const a = this.R() * 6.28, u = this.R(); this.fx.emit(SPRAY, p.x + Math.cos(a) * u * 2, y + 0.1, p.z + Math.sin(a) * u * 2, Math.cos(a) * 3 * u + b.vel.x * 0.3, 2 + this.R() * v, Math.sin(a) * 3 * u + b.vel.z * 0.3, 0.03 + this.R() * 0.1, 1 + this.R()); } if (k > 0.3) this.on.sound('splash', b, k); }
  private puff(x: number, y: number, z: number, n: number, size: number) { for (let i = 0; i < n; i++) { const a = this.R() * 6.28, u = this.R(); this.fx.emit(SAND, x + Math.cos(a) * size * u, y + 0.08, z + Math.sin(a) * size * u, Math.cos(a) * size * 2.4 * u, size * (0.8 + this.R() * 1.6), Math.sin(a) * size * 2.4 * u, size * (0.35 + this.R() * 0.6), 0.6 + this.R() * 0.9); } }
  private dust(at: Vector3, size: number, wet: boolean) { if (at.distanceTo(this.cam.position) > 90) return; if (wet) { for (let i = 0; i < 30; i++) this.fx.emit(0, at.x + (this.R() - 0.5) * size, at.y, at.z + (this.R() - 0.5) * size, (this.R() - 0.5) * 4, this.R() * 2, (this.R() - 0.5) * 4, 0.03 + this.R() * 0.1, 1.2); return; } this.puff(at.x, at.y - 0.2, at.z, 16, 0.28 + size * 0.14); this.rings.fire(0, at, UP, 0, size * 0.2, size * 1.3, 0.45, '#FFE2B0', 0, 0.4); for (let i = 0; i < 14; i++) this.fx.emit(SPARK, at.x, at.y, at.z, (this.R() - 0.5) * 3, this.R() * 2.5, (this.R() - 0.5) * 3, 0.03, 0.6, 1); }

  // ------------------------------------------------------------ who is here
  reset() {
    this.R = rng(this.seed ^ 0xe4a); this.t = 0; this.echoT = 9; this.pings = this.echoes = this.steps = 0; this.stalked = this.dove = 0; this.fx.clear(); this.rings.clear(); this.pulses.clear(); this.splashes.clear(); this.moths?.reset(); this.elements.reset(); this.flight = null; this.prev = this.target = null; const n: Partial<Record<Species, number>> = {}; for (const b of this.beasts) { if (b.species === 'custom') continue; const i = (n[b.species] = (n[b.species] ?? -1) + 1), d = DENS[this.era].find((k) => k.of === b.species)!, a = i * 2.39996 + this.R(), far = b.species === 'trex' && i ? 1 : 0; b.home.set(d.at[0] + (far ? 26 : 0), 0, d.at[1] - (far ? 66 : 0)); b.orbit = d.orbit * (0.6 + this.R() * 0.7); b.depth = (d.depth ?? 0) * (0.8 + this.R() * 0.5); b.yours = false; b.slot.set(PACK[i % 5][0], 0, PACK[i % 5][1]); b.place(b.home.x + Math.cos(a) * b.orbit, b.m.gait === 'air' ? this.ter.height(b.home.x, b.home.z) + b.depth : b.depth, b.home.z + Math.sin(a) * b.orbit, a + 1.6, this); if (b.m.gait === 'air') b.depth = b.pos.y; b.act = b.glow = 0; b.pose(0.016); } this.eco.reset();
  }
  /** Where each kind of body first opens its eyes. */
  spawn(b: Beast) {
    const e = this; switch (b.species) { case 'lion': case 'lioness': b.place(9, 0, 22, 0.16, e); break; case 'bat': b.place(5, this.ter.height(5, -92) + 5.4, -92, 0.02, e); break; case 'trex': b.place(-8, 0, 26, 0.12, e); break; case 'velociraptor': b.place(-4, 0, 14, 0.14, e); break; case 'pteranodon': b.place(16, 46, -40, 1.05, e); break; case 'mosasaurus': b.place(98, -8, 6, 0.25, e); break; default: { const sw = b.m.gait === 'swim', air = b.m.gait === 'air'; if (this.era === 'savanna') b.place(7, this.ter.height(7, 12) + (air ? 8 : 0), 12, 0.12, e); else if (sw) b.place(94, -6.5, 4, 0.3, e); else b.place(-6, this.ter.height(-6, 18) + (air ? 14 : 0), 18, 0.12, e); } }
    if (b.species === 'lion' || b.species === 'velociraptor') for (const o of this.beasts) if (o !== b && (o.species === 'lioness' || o.species === 'velociraptor')) { const s = Math.sin(b.yaw), k = Math.cos(b.yaw), x = b.pos.x + k * o.slot.x + s * o.slot.z, z = b.pos.z - s * o.slot.x + k * o.slot.z; o.place(x, 0, z, b.yaw + (o.id % 3 - 1) * 0.2, e); } return b;
  }
  /** Be this kind of animal here, at once. */
  embody(f: EraForm | 'custom', fresh = false) { if (!fresh && this.body.form === f && this.body.player) return this.body; const near = this.beasts.filter((b) => b.form === f && b.species !== 'lioness'), b = near[0]; if (!b) return null; this.inhabit(b); if (fresh || !b.yours) this.spawn(b); this.snap(); return b; }
  private inhabit(b: Beast) { for (const o of this.beasts) o.player = false; const from = this.body === b ? null : this.body; if (from) { this.prev = from; from.yours = true; } b.away = 0; b.skin.mesh.visible = true; this.eco.handover(from, b); b.player = true; b.yours = true; b.low = false; this.body = b; this.target = null; this.idle = 9; }
  /** Release whatever the Lab built, here, and become it. */
  release(g: Genome) { const p = profile(g); this.dismiss(); const b = (this.custom = new Beast('custom', customBuild(g, p), this.beasts.reduce((m, o) => Math.max(m, o.id), 0) + 1, this.rnd, chimera(g), g.size)); this.beasts.push(b); this.scene.add(b.skin.mesh); this.sense = g.ability; return b; }
  dismiss() { const c = this.custom; if (!c) return; this.custom = null; this.scene.remove(c.skin.mesh); c.skin.mesh.geometry.dispose(); this.beasts.splice(this.beasts.indexOf(c), 1); if (this.prev === c) this.prev = null; if (this.body === c) this.inhabit(this.beasts[0]); if (this.prev === c) this.prev = null; }
  get hasCustom() { return !!this.custom; }
  private sense: Genome['ability'] = 'dash';
  snap() { const b = this.body; this.flight = null; this.chase.snap(this.rig, b.yaw, b.pitch * 0.8); this.poseCam(); }
  private reach(b: Beast) { return 13 + b.size * 3 + this.body.size * 2.2 + (this.body.flyer ? 16 : 0); }
  findTarget(clear: (x: number, y: number) => boolean = () => true): Beast | null { if (this.flight) return null; const v = new Vector3(), cam = this.cam; let best: Beast | null = null, bs = 1e9; for (const b of this.beasts) { if (b === this.body || b.away > 0 || !b.form) continue; const d = b.pos.distanceTo(this.body.pos); if (d > this.reach(b)) continue; v.copy(b.pos).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.05) continue; v.applyMatrix4(cam.projectionMatrix); if (Math.abs(v.x) > 0.86 || Math.abs(v.y) > 0.82 || !clear(v.x, v.y)) continue; const s = Math.hypot(v.x * cam.aspect, v.y) * 0.8 + d / this.reach(b) - (b === this.target ? 0.3 : 0) + (b.form === this.body.form ? 0.4 : 0); if (s < bs) { bs = s; best = b; } } return best; }
  /** Leave one body, which goes on living, and fly into another. */
  possess(b: Beast) { const cam = this.cam; this.inhabit(b); this.flight = { t: 0, dur: clamp(1 + cam.position.distanceTo(b.pos) * 0.012, 1.1, 2), off: cam.position.clone().sub(b.pos), q: cam.quaternion.clone(), fov: cam.fov }; const p = this.chase, r = b.m.rig; p.yaw.set(b.yaw); p.pitch.set(b.pitch * 0.8); p.roll.set(0); p.side.set(0); p.aim = p.cine = 0; p.fit(r); }
  get busy() { return !!this.flight; } settle() { this.flight = null; }
  /** The camera stands further back from a bigger body. */ private get rig() { const r = this.body.m.rig, k = this.body.grown; return k === 1 ? r : { ...r, back: r.back * k, up: r.up * k }; }
  get stealthy() { return this.body.crouch > 0.5; }

  // ------------------------------------------------------------ what a body can do
  /** F, or the red button. @returns what it was, or null if it could not. */
  strike() { const b = this.body; if (b.stun > 0 || b.biting > 0.1 || (b.m.gait === 'ground' && !b.grounded)) return false; this.stalked = b.crouch > 0.5 ? 2.2 : 0; b.pounce(this.eco.aim(b)); if (b.m.hop && !b.grounded) { b.leaping = 0.9; this.sprung(b, 0.7); } this.on.sound('bite', b, 1); this.on.shake(b.size > 6 ? 0.5 : 0.2); if (b.species === 'pteranodon') b.pitch = Math.min(b.pitch, -0.35); return true; }
  dash() { const b = this.body; if (!b.burst.ready && b.burst.wait > 0.3) this.on.sound('spent', b, 1); if (b.low) b.low = false; b.burst.ask(); }
  crouch(on = !this.body.low) { if (this.body.m.gait !== 'ground') return false; this.body.low = on; return on; }
  /** How far the last echo has travelled, and whether it still lights anything. */
  get echo() { const on = this.echoT < 8; return { radius: on ? this.echoT * 34 : 0, active: on && Math.pow(1 - this.echoT / 8, 1.4) > 0.02 }; }
  /** Sound sent out, and a picture of whatever it touches coming back. */
  sonar(strength = 1) {
    const b = this.body, o = b.mouth(new Vector3()), f = b.forward(new Vector3()); this.echoAt.copy(o); this.echoT = 0; this.pings++; b.act = 1; for (let i = 0; i < 5; i++) this.rings.fire(0, o, f, 9 + b.size, 0.05 + b.size * 0.08, 2.4 + b.size * 0.8, 1.5, i % 2 ? '#B78CFF' : '#6CF6FF', i * 0.11, 0.85 * strength); this.rings.fire(1, o, UP, 0, 0.3, 26, 1.6, '#6CF6FF', 0, 0.5); this.rings.fire(1, o, UP, 0, 0.3, 26, 1.6, '#8E6CFF', 0.28, 0.4); this.pulses.fire(o, 34, 95, '#6CF6FF', 0.7 * strength); let n = 0; for (const k of this.beasts) if (k !== b && k.away <= 0 && k.pos.distanceTo(o) < 55) { k.glow = 1; n++; } if (this.moths) for (const p of this.moths.pos) if (p.distanceTo(o) < 45) n++; this.echoes = n; this.on.sound('sonar', b, 1); this.on.cue('ping');
    /* and the shape of the country, each part of it as the front arrives */ if (this.era === 'savanna') for (const [x, z, up, r] of ECHOES) { const d = Math.hypot(x - o.x, z - o.z); if (d > 100) continue; A.set(x, this.ter.height(x, z) + up, z); const late = d / 34; this.rings.fire(1, A, UP, 0, r * 0.75, r * 1.05, 2.2, '#6CF6FF', late, 0.4); this.rings.fire(0, A, F.set(o.x - x, 0, o.z - z).normalize(), 0, r * 0.7, r, 2, '#B78CFF', late + 0.05, 0.6); } return n;
  }
  private roar(color: string, reach: number) {
    const b = this.body, o = b.mouth(new Vector3()), f = b.forward(new Vector3()).setY(0.05).normalize(), big = b.size > 6 ? 1 : 0, y = b.pos.y - b.m.stand + 0.25; b.act = 1; for (let i = 0; i < 4; i++) { this.rings.fire(0, o, f, 11 + b.size, 0.1 * b.size, (1.4 + 0.25 * i) * b.size + 1.5, 1.1, i % 2 ? '#FFE2B0' : color, i * 0.13, 0.8); if (i < 3) this.rings.fire(0, A.set(b.pos.x, y, b.pos.z), UP, 0, b.size * 0.4, 13 + b.size * 2.4, 1.5, color, i * 0.2, 0.7); } this.rings.fire(1, o, UP, 0, 0.5, 18 + b.size * 2, 1.5, color, 0.05, 0.22); this.pulses.fire(o, 38, reach, color, 1.1); this.on.shake(big ? 3.4 : 1.7); this.on.sound('roar', b, 1); this.puff(b.pos.x, y - 0.2, b.pos.z, big ? 40 : 14, big ? 1.5 : 0.5); /* the ground answers: a wall of dust going out as fast as the voice */ for (let i = 0, n = big ? 72 : 48; i < n; i++) { const a = (i / n) * 6.283 + this.R() * 0.1, v = (6 + this.R() * 3) * (big ? 1.7 : 1), r0 = b.size * 0.45; this.fx.emit(SAND, b.pos.x + Math.cos(a) * r0, y - 0.1, b.pos.z + Math.sin(a) * r0, Math.cos(a) * v, 0.5 + this.R() * 1.3, Math.sin(a) * v, (0.24 + this.R() * 0.34) * (big ? 2 : 1), 0.9 + this.R() * 0.8); } return this.eco.startle(b, reach);
  }
  /** Space's ability. @returns a line about what it did. */
  ability(): string {
    const b = this.body, R = this.R; this.on.deed('ability', b); switch (b.species) {
      case 'lion': { const n = this.roar('#FFB84D', 62), m = this.eco.rally(b, 80); if (m) { this.eco.say('Pride rallied to your roar', 'defense', null); this.on.deed('pack', b); } return m ? `${m} lionesses answer${n ? `, ${n} animals run` : ''}` : 'Heard for 8 km'; }
      case 'bat': return `${this.sonar()} echoes came back`;
      case 'trex': { const n = this.roar('#FF7A3C', 85); return n ? `${n} animals run from you` : 'The ground answers'; }
      case 'velociraptor': { const o = b.mouth(new Vector3()); b.act = 1; for (let i = 0; i < 3; i++) this.rings.fire(1, o, UP, 0, 0.2, 9 + i * 5, 1.2, '#7BE0A8', i * 0.14, 0.4); this.pulses.fire(o, 30, 60, '#7BE0A8', 0.8); this.on.sound('pack', b, 1); const n = this.eco.rally(b, 90), v = this.eco.beasts.find((k) => this.eco.beasts.some((o2) => o2 !== b && o2.species === 'velociraptor' && o2.wits.prey === k)); if (n) { this.on.deed('pack', b); this.eco.say(v ? 'Raptor pack flanking the Edmontosaurus' : 'Raptor pack closing round you', 'hunt', null); } return n ? `${n} raptors answer the call` : 'No one in earshot'; }
      case 'pteranodon': b.dash = 1.1; b.pitch = Math.min(b.pitch, -0.62); b.pitV = -0.6; b.tuck = 0.8; b.swoop = 3.2; this.dove = 5; this.on.sound('swoop', b, 1); for (let i = 0; i < 3; i++) this.rings.fire(0, b.pos, b.forward(F), -5, 0.8, 3.4, 0.8, '#F2DFB6', i * 0.1, 0.5); return 'Fold the wings and fall';
      case 'mosasaurus': b.dash = 1.4; b.biting = 0.7; b.bite = 1; b.act = 1; this.on.sound('growl', b, 1); this.on.shake(0.8); for (let i = 0; i < 4; i++) this.rings.fire(0, b.pos, b.forward(F), -4 - i, 0.8, 4.4, 1.1, '#9FE6EE', i * 0.09, 0.6); for (let i = 0; i < 80; i++) this.fx.emit(0, b.pos.x + (R() - 0.5) * 3, b.pos.y + (R() - 0.5) * 2, b.pos.z + (R() - 0.5) * 3, (R() - 0.5) * 4, R() * 2, (R() - 0.5) * 4, 0.03 + R() * 0.1, 1.4); return 'From below, before they see you';
      default: return this.engineered(); }
  }
  private engineered(): string {
    const b = this.body, p = b.pos, R = this.R; b.act = 1; switch (this.sense) {
      case 'echolocation': return `${this.sonar()} echoes came back`;
      case 'electroreception': { const reach = b.m.gait === 'swim' ? 60 : 24; let n = 0; for (const k of this.beasts) if (k !== b && k.away <= 0 && k.pos.distanceTo(p) < reach) { k.glow = 1; n++; } for (let i = 0; i < 3; i++) this.rings.fire(1, p, UP, 0, 0.4, reach * 0.6, 1.8, '#FFE76C', i * 0.22, 0.35); this.pulses.fire(p, 22, reach, '#FFE76C', 1); this.on.sound('sonar', b, 0.5); return b.m.gait === 'swim' ? `${n} heartbeats felt` : `${n} felt. Air carries almost nothing`; }
      case 'ink': { for (let i = 0; i < 44; i++) { const a = R() * 6.28, u = R(); this.fx.emit(INK, p.x + Math.cos(a) * u, p.y + (R() - 0.4) * b.size * 0.3, p.z + Math.sin(a) * u, Math.cos(a) * 1.6 * u, (R() - 0.2) * 0.9, Math.sin(a) * 1.6 * u, 0.3 + R() * 0.5, 5 + R() * 3, R()); } for (const k of this.beasts) if (k.wits.foe === b || k.wits.prey === b) { k.wits.left = 0; k.wits.t = 99; } this.on.sound('swoop', b, 0.7); return 'Whatever was following has lost you'; }
      case 'roar': { const n = this.roar('#FFB84D', 40 + CUSTOM.threat * 0.5); return n ? `${n} animals run from you` : 'Nobody here is impressed yet'; }
      case 'venom': this.strike(); for (let i = 0; i < 26; i++) this.fx.emit(SPARK, p.x + (R() - 0.5) * b.size * 0.4, p.y + R() * 0.4, p.z + (R() - 0.5) * b.size * 0.4, (R() - 0.5) * 2, R() * 1.5, (R() - 0.5) * 2, 0.05, 0.9, 0); return 'One bite, then wait';
      default: b.burst.wait = 0; b.burst.ask(); b.dash = 1.3; for (let i = 0; i < 4; i++) this.rings.fire(0, p, b.forward(F), -6, b.size * 0.1, b.size * 0.8, 0.8, '#6CF6FF', i * 0.07, 0.8); for (let i = 0; i < 30; i++) this.fx.emit(MIST, p.x + (R() - 0.5), p.y - b.m.stand * 0.5, p.z + (R() - 0.5), -b.vel.x * 0.2, 0.6, -b.vel.z * 0.2, 0.35, 0.7); return 'Every fast fibre at once'; }
  }

  // ------------------------------------------------------------ time
  step(dt: number, d: Drive | null) {
    this.t = G.uTime.value; const b = this.body, C = this.chase, free = !this.flight || this.flight.t > 0.7; this.view.yaw = C.yaw.x; this.view.pitch = C.aim; if (d && !b.flyer && !d.ctl.direct && (d.steer || d.held) && this.idle > 0.25) C.absorb(); this.view.yaw = C.yaw.x;
    if (d?.touch && b.species === 'lion') { const push = Math.hypot(d.ctl.x, d.ctl.y); b.low = push > 0.05 && push < 0.6 && !d.ctl.boost; } else if (d?.analog && b.species === 'lion') { /* a stick barely pushed is a cat placing its feet */ const push = Math.hypot(d.ctl.x, d.ctl.y), soft = push > 0.05 && push < 0.34 && !d.ctl.boost; if (soft && !b.low) b.low = this.hushed = true; else if (this.hushed && (push > 0.5 || d.ctl.boost)) b.low = this.hushed = false; if (!b.low) this.hushed = false; }
    this.eco.step(dt, b); for (const o of this.beasts) if (o.away <= 0) o.step(dt, o === b ? (d && free ? d.ctl : { x: 0, y: 0, boost: false }) : null, this); this.stalked = Math.max(0, this.stalked - dt); if (b.crouch > 0.5 && b.speed > 0.3 && b.m.gait === 'ground' && (this.wary -= dt) < 0) { this.wary = 0.35; if (this.eco.uneasy(b, 24)) this.on.cue('rustle'); } this.mood(b); this.thermals?.step(dt, b.flyer); this.elements.step(dt, this.cam.position); this.empower(dt);
    this.echoT += dt; const front = this.echoT < 3 ? { at: this.echoAt, r: this.echoT * 34 } : null; if (this.moths) { const bat = b.species === 'bat', got = this.moths.step(dt, this.t, front, bat ? b.pos : null, 0.75); if (got >= 0) { b.bite = 1; this.on.sound('eat', b, 1); this.on.score(15); this.on.deed('echo-catch', b); this.eco.say(`Moth caught by echo, ${this.moths.caught} so far`, 'strike', null, false, 'Feed'); this.eco.ate(b); for (let i = 0; i < 8; i++) this.fx.emit(SPARK, b.pos.x, b.pos.y, b.pos.z, (this.R() - 0.5) * 2, (this.R() - 0.5) * 2, (this.R() - 0.5) * 2, 0.02, 0.5, 0); } }
    if (b.species === 'pteranodon') { this.dove = Math.max(this.dove - dt, b.pitch < -0.5 && b.speed > 17 ? 2.5 : 0); const y = Math.max(this.surf(b.pos.x, b.pos.z), this.ground(b.pos.x, b.pos.z)); if (this.dove > 0 && b.pos.y - y < 6 && b.speed > 15) { this.dove = 0; const wet = this.ter.height(b.pos.x, b.pos.z) < 0; if (b.vel.y < -4) { b.swoop = 0; b.pull = 0.8; b.dash = Math.max(b.dash, 0.7); this.on.cue('plunge', wet ? 1 : 0.6); this.on.shake(wet ? 1.1 : 0.5); if (wet) this.on.savour(0.34); } this.on.deed('dive', b); this.on.score(60); this.eco.say(this.ter.height(b.pos.x, b.pos.z) < -0.5 ? 'You skimmed a fish from the surface' : 'Low swoop over the canopy', 'strike', null); if (this.ter.height(b.pos.x, b.pos.z) < -0.5) this.eco.ate(b); if (this.ter.height(b.pos.x, b.pos.z) < 0) this.splashed(b, 4); } }
    if (this.era === 'savanna') this.dusk = smooth(-44, -88, b.pos.z); this.fx.step(dt, this.t); this.rings.step(dt); this.pulses.step(dt); this.splashes.step(dt);
    C.gap = Math.max(0.12, Math.min(0.5, b.size * 0.2)); C.lead = b.turnV * (b.m.gait === 'ground' ? 0.55 : 1); C.low = b.m.gait === 'ground' ? b.crouch : 0; C.pace = b.leaping > 0 ? 1 : b.stoop > 0.05 ? 1.3 * b.stoop : b.pull > 0 ? 0.8 : b.crouch > 0.5 ? -1 : b.soar > 0.5 ? -0.5 : 0;
    const zoom = b.boostK * 0.9 + b.burst.surge * 0.8, r = this.rig, L = d?.look ?? { x: 0, y: 0 }; C.lookX = damp(C.lookX, -L.x * 0.9, 12, dt); C.lookY = damp(C.lookY, L.y * 0.5, 12, dt); C.brawl = damp(C.brawl, this.eco.embattled(b) ? 0.6 : 0, 2.2, dt); const steer = !!d?.steer, held = !!d?.held;
    if (d?.ctl.direct) C.follow(dt, r, { yaw: b.yaw, pitch: b.pitch, roll: b.flyer ? b.roll * 0.8 : b.roll, boost: zoom, turn: d.turn, held }); else if (b.flyer) C.step(dt, r, b.yaw, b.pitch, b.roll * 0.8, zoom); else { const water = b.m.gait === 'swim', x = d?.ctl.x ?? 0, y = d?.ctl.y ?? 0; C.orbit(dt, r, { heading: b.yaw, pitch: water ? b.pitch : b.pitch * 0.35, roll: water ? b.roll : 0, boost: zoom, steer, side: -clamp(x, -1, 1), away: steer ? clamp(y, -1, 1) : 0, turn: d?.turn ?? { x: 0, y: 0 }, held, rate: Math.min(1.5, b.m.turn * 0.75), recentre: true }); }
    this.idle = steer || held ? 0 : this.idle + dt; C.swing(dt, this.idle > 5 && !this.flight ? r.cine * (C.portrait > 0.5 ? 0.7 : 1) : 0, this.idle > 5 ? 0.6 : 3); if (this.flight) { this.flight.t += dt / this.flight.dur; if (this.flight.t >= 1) this.flight = null; } this.poseCam();
  }
  /** Say so once when warm air takes the wings, and once when they fold. */
  private mood(b: Beast) { if (!b.flyer) return; if (b.soar > 0.55 && !this.aloft) { this.aloft = true; this.on.cue('thermal'); } else if (b.soar < 0.2) this.aloft = false; if (b.stoop > 0.6 && !this.folded) { this.folded = true; this.on.cue('dive', b.size < 1 ? 0.45 : 1); } else if (b.stoop < 0.25) this.folded = false; } private folded = false;
  /** The same gifts the sea gets from the other scales: bigger hunters, quicker bodies, warm ground. */
  private empower(dt: number) {
    const g = world.grow, fast = world.speed - 1, rest = world.recharge - 1, b = this.body; for (const o of this.beasts) { if (APEX.has(o.species)) o.grown = g; if (o.away > 0) continue; if (rest > 0) o.burst.wait -= dt * (o === b ? rest : Math.min(rest, 0.6)); if (fast > 0) { const k = dt * (o === b ? fast : Math.min(fast, 0.14)); o.pos.x += o.vel.x * k; o.pos.z += o.vel.z * k; } }
    this.warm = this.elements.heat(b.pos); if (this.warm > 0) { b.burst.wait -= dt * 2.4 * this.warm; if (b.flyer) b.pos.y += 4 * this.warm * dt; }
  }
  private poseCam() {
    const b = this.body, cam = this.cam, C = this.chase; C.apply(cam, b.pos); cam.near = b.m.rig.near; const f = this.flight; if (f) { const k = smooth(0, 1, f.t); cam.position.lerp(A.copy(b.pos).add(f.off), 1 - k); cam.quaternion.copy(f.q).slerp(C.quat, k); cam.fov = lerp(f.fov, C.fov, k) + 9 * Math.sin(Math.PI * f.t); }
    const p = cam.position, g = this.ground(p.x, p.z) + Math.max(0.12, Math.min(0.5, b.size * 0.2)); if (p.y < g) p.y = g; const roof = this.roof(p.x, p.z) - 1; if (p.y > roof && b.pos.y < roof + 1) p.y = Math.max(roof, g);
    if (b.m.gait === 'swim') { const s = this.surf(p.x, p.z); if (Math.abs(p.y - s) < 0.4) p.y = s + (p.y > s && b.pos.y > -1.4 ? 0.4 : -0.4); } else if (this.era === 'cretaceous') p.y = Math.max(p.y, this.surf(p.x, p.z) + 0.5);
  }
  prepare(aspect: number) {
    const cam = this.cam, b = this.body; cam.aspect = aspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.above = cam.position.y > this.surf(cam.position.x, cam.position.z) ? 1 : 0; this.elements.prepare(); this.bind(); world.bind(this.era); (this.bg.material as ShaderMaterial).uniforms.uAbove.value = this.above; G.uTread.value.set(b.pos.x, b.pos.y - b.m.stand, b.pos.z, b.m.gait === 'ground' ? 0.35 + b.size * 0.24 : 0.01);
 G.uLens.value = clamp(this.chase.offset.length() * 0.42, 0.06, 6);
    const near = this.beasts.filter((o) => o.away <= 0).sort((o, q) => (o === b ? -1 : q === b ? 1 : o.pos.distanceToSquared(cam.position) - q.pos.distanceToSquared(cam.position))); G.uBlob.value.forEach((v, i) => { const o = near[i]; if (o) v.set(o.pos.x, o.pos.y - (o.m.gait === 'ground' ? o.m.stand * 0.45 : 0), o.pos.z, o.size * (o.m.gait === 'air' ? 0.22 : 0.27)); else v.w = -1; }); for (const o of this.beasts) o.skin.mesh.visible = o.away <= 0 && o.pos.distanceTo(cam.position) < 60 + o.size * 60;
  }
  /** Compact census for reviews and tests. */
  census() { const o: Record<string, number> = {}; for (const b of this.beasts) o[b.species] = (o[b.species] ?? 0) + 1; return o; }
}
