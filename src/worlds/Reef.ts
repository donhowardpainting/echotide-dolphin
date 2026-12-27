import { BackSide, BufferAttribute, BufferGeometry, DepthTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Points, Scene, ShaderMaterial, UnsignedIntType, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { Creature, type Env } from '../creatures/Creature';
import { Jellies, School } from '../creatures/School';
import { G } from '../core/globals';
import { clamp, damp, rng } from '../core/math';
import { SEA, seaUniforms } from '../core/materials';
import type { FormId, OceanForm } from '../core/forms';
import { Particles, Pulses, Rings, Splashes, BUBBLE, MIST, SAND, SPARK, SPRAY } from './Effects';
import { Flora } from './Flora';
import { channelX, Terrain } from './Terrain';
import { WAVE_GLSL, waveHeight } from './Waves';
import surfaceFrag from '../shaders/surface.frag.glsl?raw';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), UP = V(0, 1, 0), F = V(), A = V(), B = V();

/** The living reef. It never unloads and never pauses while you are in it: every body you leave keeps swimming. */
export class Reef {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(60, 1, 0.05, 2600); readonly creatures: Creature[] = [];
  readonly ter = new Terrain(); readonly flora: Flora; readonly school: School; readonly jellies: Jellies; readonly fx: Particles; readonly rings: Rings; readonly pulses = new Pulses(); readonly splashes = new Splashes();
  readonly env: Env; private statics = new Group(); private ocean: Mesh; private bg: Mesh; private snow: Points; private shadowRT: WebGLRenderTarget; above = 0; t = 0; private rnd; energyT = 0;

  constructor(private r: WebGLRenderer, readonly seed: number, q: { detail: number; shadow: number }, on: Pick<Env, 'landed' | 'thread'> & { splash(c: Creature, v: number, out: boolean): void }) {
    const s = this.scene, root = new Group(); s.add(this.statics, root); this.statics.add(this.ter.mesh); this.flora = new Flora(root, this.statics, this.ter, seed, q.detail); this.rnd = rng(seed);
    this.fx = new Particles(s); this.rings = new Rings(s); this.school = new School(s, 280, seed); this.jellies = new Jellies(s, 11, seed);
    this.env = { t: 0, ter: this.ter, flora: this.flora, rnd: () => this.rnd(), landed: on.landed, thread: on.thread, splash: (c, v, out) => { this.splash(c, v, out); on.splash(c, v, out); } };
    const add = (f: OceanForm, n: number) => { for (let i = 0; i < n; i++) { const c = new Creature(f, this.creatures.length, this.env.rnd); this.creatures.push(c); s.add(c.skin.mesh); } };
    add('dolphin', 3); add('whale', 1); add('manta', 3); add('turtle', 3); add('fish', 5); add('crab', 12);

    // Ocean skin: rings that widen with distance, displaced where they stand.
    const ringN = 170, seg = 180, pos = new Float32Array((ringN * seg + 1) * 3), idx: number[] = []; for (let i = 0; i < ringN; i++) { const r = 0.25 * Math.pow(9200, i / (ringN - 1)) + i * 0.22; for (let j = 0; j < seg; j++) { const a = ((j + (i % 2) * 0.5) / seg) * Math.PI * 2; pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], (i * seg + j + 1) * 3); } } for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j); for (let i = 0; i < ringN - 1; i++) for (let j = 0; j < seg; j++) { const a = 1 + i * seg + j, b = 1 + i * seg + ((j + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const og = new BufferGeometry(); og.setAttribute('position', new BufferAttribute(pos, 3)); og.setIndex(idx);
    this.ocean = new Mesh(og, new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: true, uniforms: seaUniforms({ uSplash: G.uSplash }), defines: { NO_SHADOW: '' },
      vertexShader: `uniform float uTime; varying vec3 vW; varying vec2 vQ; varying float vFade; ${WAVE_GLSL} void main(){ vec2 q = position.xz + cameraPosition.xz; float r = length(position.xz); vFade = 1. - smoothstep(90., 620., r); vec3 n; float c; vec3 d = gerstner(q, uTime, vFade, n, c); vQ = q; vW = vec3(q.x, 0., q.y) + d; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: SEA + WAVE_GLSL + surfaceFrag })); this.ocean.frustumCulled = false; this.ocean.renderOrder = 10; s.add(this.ocean);
    const bgG = new BufferGeometry(); bgG.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.bg = new Mesh(bgG, new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: seaUniforms({ uAbove: { value: 0 } }), defines: { NO_SHADOW: '' }, vertexShader: 'varying vec3 vD; void main(){ gl_Position = vec4(position.xy, .99999, 1.); vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); }', fragmentShader: `${SEA} varying vec3 vD; uniform float uAbove; void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(uAbove > .5 ? (d.y > 0. ? sky(d) : mix(sky(vec3(d.x, .02, d.z)), PELAGIC * .8, smoothstep(0., -.03, d.y))) : waterCol(d, max(0., -cameraPosition.y)), 1.); }` })); (this.bg.material as ShaderMaterial).side = DoubleSide; this.bg.frustumCulled = false; this.bg.renderOrder = 5; s.add(this.bg);
    // Marine snow, wrapped around the lens so there is always something to feel speed against.
    const sn = 900, sp = new Float32Array(sn * 3); for (let i = 0; i < sn * 3; i++) sp[i] = this.rnd(); const sg = new BufferGeometry(); sg.setAttribute('position', new BufferAttribute(sp, 3));
    this.snow = new Points(sg, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: seaUniforms({ uPx: G.uPx, uBox: { value: 14 } }), vertexShader: `uniform float uTime, uPx, uBox; varying float vA; varying vec3 vW; void main(){ vec3 p = position * uBox + vec3(sin(uTime * .3 + position.y * 40.) * .15, -uTime * .03, 0.); p = mod(p - cameraPosition, uBox) - .5 * uBox + cameraPosition; vW = p; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float d = length(v.xyz); vA = smoothstep(uBox * .5, uBox * .25, d) * smoothstep(uBox * .01, uBox * .05, d) * step(p.y, -.1); gl_PointSize = clamp((.0011 * uBox + .0009 * uBox * position.x) * uPx * .55 / d, 1., 9.); }`, fragmentShader: `#define NO_SHADOW\n${SEA} varying float vA; varying vec3 vW; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(mix(SURF, FOAM, .75) * (.55 + caustic(vW, 2.)), vA * smoothstep(1., .2, r) * .42); }` })); this.snow.frustumCulled = false; this.snow.renderOrder = 19; s.add(this.snow);

    this.shadowRT = new WebGLRenderTarget(q.shadow, q.shadow, { depthTexture: new DepthTexture(q.shadow, q.shadow, UnsignedIntType) }); this.bakeShadow(); this.reset();
  }
  /** The sun does not move, so the reef's own shadows are photographed once at boot. */
  bakeShadow() {
    const c = new OrthographicCamera(-84, 84, 84, -84, 1, 190), d = G.uSunW.value; c.position.set(6, -10, -20).addScaledVector(d, 90); c.lookAt(6, -10, -20); c.updateMatrixWorld(); const m = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false }), s = new Scene(); s.overrideMaterial = m; s.add(this.statics);
    G.uShadow.value = null; this.r.setRenderTarget(this.shadowRT); this.r.clear(); this.r.render(s, c); this.r.setRenderTarget(null); this.scene.add(this.statics); G.uShadow.value = this.shadowRT.depthTexture; G.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); m.dispose();
  }

  reset() {
    this.rnd = rng(this.seed); this.t = 0; this.env.t = 0; for (const a of this.flora.arches) a.done = -99; this.fx.clear(); this.rings.clear(); this.pulses.clear(); this.splashes.clear(); this.school.reset(); G.uEnergy.value = 0; this.energyT = 0; let k: Partial<Record<FormId, number>> = {};
    for (const c of this.creatures) {
      const i = (k[c.form] = (k[c.form] ?? -1) + 1); c.player = c.yours = false; c.follow = null; c.glow = 0; c.leapT = 7 + this.rnd() * 14; c.phase = this.rnd() * 6;
      if (c.form === 'dolphin') { c.anchor.set([0, 6, -12][i], 0, [2, -20, -30][i]); c.orbit = [7, 8, 10][i]; c.depth = [-5, -4.6, -4][i]; }
      else if (c.form === 'whale') { c.anchor.set(66, 0, -24); c.orbit = 26; c.depth = -13; } else if (c.form === 'manta') { c.anchor.set([9, -16, 30][i], 0, [-26, -46, 14][i]); c.orbit = [9, 11, 12][i]; c.depth = [-5.2, -5, -6.5][i]; }
      else if (c.form === 'turtle') { c.anchor.set([-6, 12, -18][i], 0, [-8, 6, -28][i]); c.orbit = [5.5, 6, 7][i]; c.depth = [-6.6, -6, -5.4][i]; } else if (c.form === 'fish') { c.anchor.set([3, -6, 10, 16, -10][i], 0, [-3, -13, -27, -12, 4][i]); c.orbit = 2.4; c.depth = -7.6; }
      else { const p = i === 0 ? V(channelX(4) + 0.4, 0, 4) : i === 1 ? V(channelX(-6) - 1.4, 0, -6) : this.flora.crabSpots[i % this.flora.crabSpots.length]; c.anchor.copy(p); c.orbit = 1.3; c.depth = 0; }
      const a = this.rnd() * 6.28, r = c.form === 'crab' ? this.rnd() * 0.6 : c.orbit, x = c.anchor.x + Math.cos(a) * r, z = c.anchor.z + Math.sin(a) * r, dir = c.id % 2 ? 1 : -1; const y = c.form === 'crab' ? Creature.ground(x, z, this.env) + 0.034 : Math.max(c.depth, this.ter.height(x, z) + c.m.clear + 0.6); c.place(x, y, z, Math.atan2(Math.sin(a) * dir, -Math.cos(a) * dir)); c.pose(0.016);
    }
  }
  find(f: OceanForm, near: Vector3, not?: Creature | null) { let b: Creature | null = null, d = 1e9; for (const c of this.creatures) if (c.form === f && c !== not) { const q = c.pos.distanceToSquared(near) * (c.yours ? 0.15 : 1); if (q < d) { d = q; b = c; } } return b!; }

  private splash(c: Creature, v: number, out: boolean) {
    const p = c.pos; if (c.form === 'crab') { this.sand(p, 7, 0.10); return; }
    const k = c.size / 2.5, s = clamp(v / 10, 0.3, 1.5), n = Math.round(clamp(230 * s * Math.sqrt(k), 14, 420)); if (v > 2.4) this.splashes.fire(p.x, p.z, clamp(s * Math.sqrt(k) * 0.9, 0.4, 3)); const y = waveHeight(p.x, p.z, this.t), R = this.env.rnd;
    for (let i = 0; i < n; i++) { const a = R() * 6.28, u = R(), o = (0.7 + u) * s * 2.1 * Math.sqrt(k), r = R() * 0.5 * k; this.fx.emit(SPRAY, p.x + Math.cos(a) * r, y + 0.1, p.z + Math.sin(a) * r, Math.cos(a) * o + c.vel.x * 0.28, (1.6 + R() * 6.4) * s * Math.sqrt(k), Math.sin(a) * o + c.vel.z * 0.28, (0.018 + Math.pow(R(), 5) * 0.15) * Math.sqrt(k), 0.8 + R() * 1.1); }
    for (let i = 0; i < n * 0.12; i++) { const a = R() * 6.28, u = R(); this.fx.emit(MIST, p.x + Math.cos(a) * 0.4 * k, y + 0.2, p.z + Math.sin(a) * 0.4 * k, Math.cos(a) * 1.6 * u + c.vel.x * 0.2, (1.5 + 4 * R()) * s, Math.sin(a) * 1.6 * u + c.vel.z * 0.2, (0.5 + R() * 0.8) * Math.sqrt(k), 0.9 + R() * 0.8); }
    if (out) for (let i = 0; i < n * 0.8; i++) { const u = R(), a = R() * 6.28, g = c.size * 0.12 * (1.3 - u); this.fx.emit(SPRAY, p.x + Math.cos(a) * g, y + 0.1, p.z + Math.sin(a) * g, c.vel.x * u * 0.8 + Math.cos(a) * 0.7, c.vel.y * u * 0.92, c.vel.z * u * 0.8 + Math.sin(a) * 0.7, (0.018 + Math.pow(R(), 4) * 0.11) * Math.sqrt(k), 1 + R() * 0.7); }
    for (let i = 0; i < n * 0.3; i++) { const a = R() * 6.28, r = R() * k; this.fx.emit(BUBBLE, p.x + Math.cos(a) * r, y - 0.4 - R() * 1.6 * k, p.z + Math.sin(a) * r, Math.cos(a) * 1.2, -1.5 * R(), Math.sin(a) * 1.2, 0.015 + Math.pow(R(), 3) * 0.09, 1 + R() * 2); }
  }
  sand(p: Vector3, n: number, sp: number) { const R = this.env.rnd; for (let i = 0; i < n; i++) { const a = R() * 6.28, u = R(); this.fx.emit(SAND, p.x + Math.cos(a) * 0.05, p.y - 0.02, p.z + Math.sin(a) * 0.05, Math.cos(a) * sp * (0.4 + u) * 3, sp * (0.6 + R() * 2.6), Math.sin(a) * sp * (0.4 + u) * 3, 0.03 + R() * 0.08, 0.9 + R() * 1.1); } }

  /** Everything Space can do in the sea. Returns how many living things it touched. */
  ability(c: Creature): number {
    const p = c.pos, f = c.forward(F).clone(), sc = this.school, R = this.env.rnd; c.act = 1; let hits = 0; const count = (r: number) => { for (const o of this.creatures) if (o !== c && o.pos.distanceTo(p) < r) { hits++; } hits += sc.within(p, r) > 20 ? 1 : 0; };
    if (c.form === 'dolphin') { const o = p.clone().addScaledVector(f, 1.35); for (let i = 0; i < 5; i++) this.rings.fire(0, o, f, 15, 0.12, 2.9, 1.5, '#6CF6FF', i * 0.13, 1.5 - i * 0.14); this.pulses.fire(o, 24, 52, '#6CF6FF', 1.35); count(30); for (const o2 of this.creatures) if (o2 !== c && o2.pos.distanceTo(p) < 30) o2.glow = Math.max(o2.glow, 0.24); }
    else if (c.form === 'whale') { const o = p.clone().addScaledVector(f, 6); for (let i = 0; i < 4; i++) { this.rings.fire(1, o, UP, 0, 1.5, 34, 3.2, i % 2 ? '#1FB6C1' : '#6CF6FF', i * 0.42, 0.34); this.rings.fire(0, o, f, 13, 1.6, 12, 2.7, '#6CF6FF', i * 0.3, 1); } this.pulses.fire(o, 24, 120, '#6CF6FF', 1.6); this.pulses.fire(o, 15, 90, '#1FB6C1', 1.5); this.energyT = Math.max(this.energyT, 7); sc.herd = { c: p.clone().addScaledVector(f, 17).add(V(0, 1.5, 0)), t: 11, r: 6.5, dir: f.clone().multiplyScalar(3.4) }; count(70); }
    else if (c.form === 'crab') { c.snapK = 1; const o = p.clone().addScaledVector(f, 0.13).add(V(0, 0.03, 0)), d = f.clone().multiplyScalar(0.5).add(UP).normalize(); for (let i = 0; i < 3; i++) this.rings.fire(2, o, d, 0.85 - i * 0.12, 0.025, 0.17 + i * 0.05, 2.3, '#F7FBF9', i * 0.16, 0.8); this.pulses.fire(o, 3.2, 6, '#FFB84D', 1.2); this.sand(o, 26, 0.16); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.28; A.set(1, 0, 0).cross(d).normalize(); B.crossVectors(d, A); A.multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); this.fx.emit(BUBBLE, o.x + A.x * 0.03, o.y, o.z + A.z * 0.03, A.x * 0.10 + d.x * 0.6, d.y * 0.7 + R() * 0.2, A.z * 0.10 + d.z * 0.6, 0.003 + R() * 0.007, 1.8 + R() * 1.6); } count(7); }
    else if (c.form === 'manta') { c.barrel = Math.PI * 2 * (c.turnV < 0 ? 1 : -1); c.dash = 0.8; for (let i = 0; i < 4; i++) this.rings.fire(0, p, f, -1.5, 1.2, 3.6, 1.3, '#F2DFB6', i * 0.18, 0.8); this.pulses.fire(p, 12, 22, '#F2DFB6', 1); count(16); }
    else if (c.form === 'turtle') { c.dash = 1.5; for (let i = 0; i < 4; i++) this.rings.fire(0, p, f, -2.4, 0.5, 1.7, 1.1, '#1FB6C1', i * 0.1, 1.2); this.pulses.fire(p, 9, 14, '#1FB6C1', 1); count(12); }
    else { sc.burst = 1; c.dash = 1.2; this.pulses.fire(p, 10, 14, '#FFB84D', 1.2); for (let i = 0; i < 24; i++) this.fx.emit(SPARK, p.x, p.y, p.z, (R() - 0.5) * 3, (R() - 0.5) * 3, (R() - 0.5) * 3, 0.05, 0.9, R()); count(10); }
    return hits;
  }

  step(dt: number, player: Creature | null, ctl: Parameters<Creature['step']>[1]) {
    this.t = this.env.t = G.uTime.value; const R = this.env.rnd; this.energyT = Math.max(0, this.energyT - dt); G.uEnergy.value = damp(G.uEnergy.value, this.energyT > 0 ? 1 : 0, 1.2, dt);
    for (const c of this.creatures) {
      c.step(dt, c === player ? ctl : null, this.env); if (c.air && c.airT < 1.1 && c.pos.distanceToSquared(this.cam.position) < 900) for (let i = 0; i < 3; i++) if (R() < dt * 45) { const f = c.forward(F), u = (R() - 0.35) * c.size * 0.8, g = c.size * 0.09; this.fx.emit(SPRAY, c.pos.x - f.x * u + (R() - 0.5) * g, c.pos.y - f.y * u - g, c.pos.z - f.z * u + (R() - 0.5) * g, c.vel.x * 0.55 + R() - 0.5, c.vel.y * 0.45, c.vel.z * 0.55 + R() - 0.5, 0.02 + R() * 0.05, 0.9 + R() * 0.5); }
      if (c.air || c.form === 'crab') { if (c.form === 'crab' && c === player && c.speed > 0.4 && c.grounded && c.exhale(dt, 9)) this.sand(c.pos, 1, 0.05); continue; }
      const fast = c.speed / c.m.cruise; if ((c === player || fast > 1.5) && c.form !== 'fish' && c.exhale(dt, (fast > 1.4 ? 90 : 12) * (c.form === 'dolphin' ? 1 : 0.5))) { const f = c.forward(F), k = c.size * 0.5, sd = R() < 0.5 ? -1 : 1, w = c.size * 0.11; this.fx.emit(BUBBLE, c.pos.x - f.x * k + Math.cos(c.yaw) * w * sd, c.pos.y - f.y * k, c.pos.z - f.z * k - Math.sin(c.yaw) * w * sd, c.vel.x * 0.12, c.vel.y * 0.12, c.vel.z * 0.12, (0.008 + Math.pow(R(), 3) * 0.035) * Math.sqrt(c.size / 2.5), 0.8 + R() * 1.3); }
      if (c.glow > 0.3 && R() < dt * 14) this.fx.emit(SPARK, c.pos.x + (R() - 0.5) * c.size * 0.5, c.pos.y + (R() - 0.5) * c.size * 0.2, c.pos.z + (R() - 0.5) * c.size * 0.5, 0, 0.3, 0, 0.03 * Math.sqrt(c.size), 1.4, R());
    }
    this.school.leader = player?.form === 'fish' ? player.pos : null; const th = this.creatures.filter((c) => c.size > 1.2 && !c.air).map((c) => ({ p: c.pos, r: c.form === 'whale' ? 8.5 : 1.9 + c.speed * 0.13 })); this.school.step(dt, this.ter, th);
    this.fx.step(dt, this.t); this.rings.step(dt); this.pulses.step(dt); this.splashes.step(dt);
    let i = 0; for (const c of player ? [player, ...this.creatures.filter((k) => k !== player)] : this.creatures) if (i < 10 && !c.air && (c.form !== 'fish' || c === player)) G.uBlob.value[i++].set(c.pos.x, c.pos.y, c.pos.z, c.skin.shadow);
  }
  /** Call after posing the camera. */
  prepare() {
    const c = this.cam.position; this.above = c.y > waveHeight(c.x, c.z, G.uTime.value) ? 1 : 0; (this.bg.material as ShaderMaterial).uniforms.uAbove.value = this.above; this.snow.visible = !this.above; const y = Math.max(0.6, c.y - this.ter.height(c.x, c.z)); (this.snow.material as ShaderMaterial).uniforms.uBox.value = clamp(y * 3.5, 3.5, 16); this.school.draw();
  }
}
