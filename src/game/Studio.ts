import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { Climate } from '../core/countries';
import type { Genome, Mode } from '../core/genome';
import { fsQuad, G, setClimate } from '../core/globals';
import { clamp, damp } from '../core/math';
import { still } from '../core/motion';
import { lightFur } from '../creatures/lod';
import { beastSkin, type BeastSkin } from '../eras/beastSkin';
import { chimera, stanceOf } from '../eras/chimera';
import { microbe, type MicrobeId } from '../microbe/forms';
import { IN } from '../microbe/matter';
import { Body } from '../microbe/model';

/** A strong warm key from the front left; the cyan rim and the warm kicker on the far side come from the skin itself. */
const LIGHTS: Climate = {
  water: { surf: '#1FB6C1', pelagic: '#0B4B64', abyss: '#071E2E', absorb: [0.05, 0.03, 0.03] }, light: { beam: [1, 1, 1], mood: [1, 1, 1, 1] }, sky: { zenith: [0.36, 0.50, 0.66], horizon: [0.38, 0.46, 0.54], haze: [0.5, 0.55, 0.6], light: [2.95, 2.65, 2.25], sun: [-0.52, 0.72, 0.62], cloud: 0 }, land: { sand: [0.12, 0.16, 0.2], rock: [0.1, 0.1, 0.1], veg: [0.1, 0.1, 0.1], snowline: 999, stackWide: 1, stackTall: 1 },
};
const PLAIN = 'varying vec3 vP; varying vec3 vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** Rings, ticks and a slow sweep; under the animal, its own soft shadow. */
const FLOOR = 'varying vec3 vP; uniform float uTime, uCalm; uniform vec4 uFoot; void main(){ vec2 p = vP.xz; float r = length(p), w = fwidth(r) * 1.4; float ring = 0.; for (int i = 1; i < 4; i++) ring += smoothstep(w, 0., abs(r - float(i) * .82)) * (1. - float(i) * .17); float a = atan(p.y, p.x), tick = smoothstep(.985, 1., cos(a * 36.)) * step(2.62, r) * step(r, 2.82); float sweep = pow(max(fract((a + uTime * .35) / 6.2832), 1e-5), 14.) * smoothstep(2.9, .5, r) * .35 * (1. - uCalm); float fade = smoothstep(3.0, 1.6, r); vec2 q = p / uFoot.xy; float sh = exp(-dot(q, q) * 1.6) * uFoot.z, pool = exp(-r * r * .42); vec3 c = vec3(.030, .085, .105) + vec3(.16, .20, .19) * pool + vec3(.22, .95, 1.1) * (ring * .42 + tick * .6 + sweep) * fade; gl_FragColor = vec4(c * (1. - .82 * sh), smoothstep(2.96, 2.90, r)); }';
const RIM = 'varying vec3 vP; varying vec3 vN; void main(){ float up = smoothstep(-.17, .17, vP.y), lip = smoothstep(.115, .15, vP.y), k = .5 + .5 * normalize(vN).x; gl_FragColor = vec4(mix(vec3(.004, .018, .026), vec3(.030, .085, .105), up) * (.6 + .7 * k) + vec3(.20, .95, 1.1) * lip * .9, 1.); }';
/** Light with dust in it: brightest up the middle of the cone and gone before it reaches the floor. */
const BEAM = 'varying vec3 vP; varying vec3 vN; uniform vec3 uTint; uniform float uTime; void main(){ float y = clamp(vP.y / 7. + .5, 0., 1.), k = .75 + .25 * sin(vP.x * 5. + uTime * .3) * sin(vP.z * 4. - uTime * .22); gl_FragColor = vec4(uTint * y * y * .075 * k, 1.); }';
const DUST = 'attribute float aS; uniform float uTime, uPx; varying float vA; void main(){ vec3 p = position; float t = uTime * (.03 + .03 * aS); p.y = mod(p.y + t, 4.2); p.x += .16 * sin(uTime * .21 + aS * 40.); p.z += .16 * cos(uTime * .17 + aS * 31.); vA = sin(p.y / 4.2 * 3.1416) * (.35 + .65 * aS); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); gl_PointSize = uPx * (.6 + aS) / max(gl_Position.w, .1); }';
const FLOOR_Y = 0.5;

/** A turntable in the dark: whatever is on the Lab's drawing board, alive and slowly turning. */
export class Studio {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(32, 1, 0.05, 60); private skin: BeastSkin | null = null; private old: BeastSkin | null = null; private key = ''; private g: Genome | null = null; private t = 0; private yaw = 0.9; private lift = 0.16; private hand = 0; private far = 6; private size = 1; private half = 1; private tall = 1; private mid = 0; private pop = 0; private zoomed = 1; private y = 1; private readonly foot = { x: 1, y: 1, z: 0.8, w: 0 }; private readonly calm = { value: 0 }; private readonly px = { value: 40 };
  /** The clear part of the screen, in CSS pixels. */ rect = { x: 0, y: 0, w: 1, h: 1 }; /** How it is moving, for a look at each thing it can do. Null is whatever its body plan is for. */ mode: Mode | null = null; /** Times the animal has been put together afresh. */ builds = 0;
  constructor() {
    const bg = fsQuad({ fragmentShader: 'varying vec2 vUv; void main(){ vec2 q = vUv - vec2(.5, .55); float d = length(q * vec2(1.25, 1.)); vec3 c = mix(vec3(.055, .165, .205), vec3(.006, .020, .034), smoothstep(.0, .70, d)); gl_FragColor = vec4(c, 1.); }' }); bg.renderOrder = -10; this.scene.add(bg);
    const floor = new Mesh(new PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: G.uTime, uFoot: { value: this.foot }, uCalm: this.calm }, vertexShader: PLAIN, fragmentShader: FLOOR })); floor.position.y = FLOOR_Y; this.scene.add(floor);
    const rim = new Mesh(new CylinderGeometry(2.95, 2.75, 0.32, 72, 1, true), new ShaderMaterial({ vertexShader: PLAIN, fragmentShader: RIM })); rim.position.y = FLOOR_Y - 0.165; this.scene.add(rim); if (lightFur()) return;
    for (const [x, z, tint] of [[-2.6, 1.6, [1, 0.86, 0.62]], [2.7, -1.5, [0.35, 0.95, 1.15]]] as const) { const m = new Mesh(new CylinderGeometry(0.16, 1.7, 7, 28, 1, true), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTint: { value: new Vector3(...tint) }, uTime: G.uTime }, vertexShader: PLAIN, fragmentShader: BEAM })); m.position.set(x * 0.55, FLOOR_Y + 3.4, z * 0.55); m.rotation.set(z * 0.11, 0, -x * 0.11); m.renderOrder = 5; this.scene.add(m); }
    const n = 70, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { const a = i * 2.4, r = 2.7 * Math.sqrt((i + 0.5) / n); p.set([Math.cos(a) * r, (i * 1.618) % 4.2, Math.sin(a) * r], i * 3); s[i] = (i * 0.618) % 1; } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aS', new BufferAttribute(s, 1));
    const dust = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uPx: this.px }, vertexShader: DUST, fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.55, .85, .95) * vA * .5 * pow(max(1. - d, 1e-5), 2.), 1.); }' })); dust.position.y = FLOOR_Y; dust.frustumCulled = false; dust.renderOrder = 6; this.scene.add(dust);
  }
  show(g: Genome) { this.g = g; }
  /** A microbe standing in for the animal, thousands of times life size. */ guest: MicrobeId | null = null; private body: Body | null = null;
  private host(dt: number) {
    if (this.body && this.body.id !== this.guest) { this.scene.remove(this.body.root); this.body.dispose(); this.body = null; } if (!this.guest) return; if (!this.body) { this.body = new Body(this.guest); this.scene.add(this.body.root); if (!still()) this.pop = 1; }
    const b = this.body.root; IN.uT.value += dt; IN.uFogD.value = 0; IN.uPulseK.value = 0; IN.uMe.value.set(1.6, 2.6, 1.8, 1.1); IN.uMeC.value.set(microbe(this.guest).glow); IN.uRim.value.set('#9fe8ff'); IN.uCalm.value = still() ? 1 : 0; b.position.set(0, FLOOR_Y + 1.02 + (still() ? 0 : 0.05 * Math.sin(this.t * 1.1)), this.guest === 'bacterium' ? 0.35 : 0); b.scale.setScalar(1.25 * (1 - 0.12 * this.pop)); this.body.step(dt, 0.3); this.foot.z = 0.35;
  }
  /** Drag to look round it; it starts turning again when you let go. */
  turn(dx: number, dy: number) { this.yaw -= dx * 0.009; this.lift = clamp(this.lift + dy * 0.005, -0.12, 0.85); this.hand = 1.6; }
  /** Nearer or further. */ zoom(k: number) { this.zoomed = clamp(this.zoomed * k, 0.55, 1.35); }
  /** Let the creature show its trick. */ flourish() { if (this.skin) this.skin.act.x = 1; }
  private build(g: Genome) {
    const k = JSON.stringify([g.plan, g.limbs, g.coat, g.color, g.parts, g.paint]); if (k === this.key) return; const first = !this.key; this.key = k; const drop = (s: BeastSkin | null) => { if (s) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); } };
    /* the last one is kept, unseen, until the one after: while it is, their shader does not have to be compiled again */ drop(this.old); this.old = this.skin; if (this.old) this.old.mesh.visible = false;
    const M = chimera(g); this.skin = beastSkin(M.geo, M.bones, M.unit, M.look, 'studio'); this.scene.add(this.skin.mesh); this.skin.act.x = 0.8; this.builds++; if (!first && !still()) this.pop = 1; M.geo.computeBoundingBox(); const b = M.geo.boundingBox!, winged = b.max.x > 1; this.half = Math.max((b.max.z - b.min.z) / 2, b.max.x * (winged ? 0.95 : 0.8)); this.tall = Math.max((b.max.y - b.min.y) / 2, winged ? b.max.x * 0.5 : 0); this.mid = (b.max.z + b.min.z) / 2; this.foot.x = Math.min(1.6, 0.35 + b.max.x * 0.55); this.foot.y = this.half * 0.95;
  }
  step(dt: number) {
    const g = this.g; if (!g) return; this.build(g); this.host(dt); this.skin!.mesh.visible = !this.guest; const quiet = still(); this.calm.value = Number(quiet); this.t += dt; G.uTime.value += dt; this.hand -= dt; if (this.hand < 0 && !quiet) this.yaw += dt * 0.42; const s = this.skin!, m: Mode = this.mode ?? (g.plan === 'flyer' ? 'fly' : g.plan === 'swimmer' ? 'swim' : 'walk'), air = m === 'fly' || m === 'glide', wet = m === 'swim' || m === 'dive', foot = m === 'walk', calm = quiet ? 0.35 : 1; this.size = damp(this.size, g.size, 8, dt); this.pop = damp(this.pop, 0, 7, dt);
    const stand = stanceOf(g), h = foot ? stand : Math.max(stand + 0.2, air ? 1.15 : 0.95), size = this.size * (1 - 0.10 * this.pop); this.y = damp(this.y, h, 6, dt); s.mesh.scale.setScalar(size); s.mesh.rotation.x = damp(s.mesh.rotation.x, m === 'dive' ? -0.42 : m === 'fly' ? 0.10 : 0, 5, dt); s.mesh.rotation.z = damp(s.mesh.rotation.z, m === 'glide' && !quiet ? 0.14 * Math.sin(this.t * 0.7) : 0, 5, dt);
    s.mesh.position.set(0, FLOOR_Y + this.y * size + (foot || quiet ? 0 : Math.sin(this.t * 1.1) * 0.06), -this.mid * size); this.foot.z = damp(this.foot.z, foot ? 0.95 : 0.55, 5, dt); s.swim.set(s.swim.x + dt * calm * (air ? 5 : foot ? 3.2 : m === 'dive' ? 5 : 3.4), damp(s.swim.y, wet && g.plan === 'swimmer' ? 0.055 : wet ? 0.022 : 0, 6, dt), Math.sin(this.t * 0.5) * 0.35 * calm, damp(s.swim.w, m === 'fly' ? 0.62 : m === 'glide' ? 0.05 : wet && g.plan !== 'swimmer' ? 0.35 : 0.10, 6, dt));
    s.act.x = damp(s.act.x, 0, 1.2, dt); s.act.y = 0.10 + 0.05 * Math.sin(this.t) + s.act.x * 0.8; s.dir.set(damp(s.dir.x, foot ? 0.42 : wet ? 0.3 : 0.08, 6, dt), 0, 0, damp(s.dir.w, air ? 0.05 : m === 'dive' ? 0.75 : g.plan === 'flyer' && foot ? 0.9 : g.plan === 'swimmer' ? 0.2 : foot ? 0.8 : 0.5, 6, dt)); s.veil.x = damp(s.veil.x, g.parts.includes('chroma') && !quiet ? 0.42 * Math.max(0, Math.sin(this.t * 0.8 - 0.6)) : 0, 4, dt);
  }
  render(r: WebGLRenderer, rt: WebGLRenderTarget, W: number, H: number) {
    if (!this.g || !this.skin) return; if (G.host !== this) { G.host = this; setClimate(LIGHTS); G.uDusk.value = 0; G.uEchoK.value = 0; for (const b of G.uBlob.value) b.w = -1; for (const p of G.uPulse.value) p.w = -1; }
    const c = this.cam, R = this.rect, tiny = this.guest !== null, wide = tiny ? 1.05 : this.half, high = tiny ? 0.62 : this.tall, grow = 0.43 + 0.786 * (tiny ? 1 : this.size), /* bigger designs fill more of the frame, but never spill out of it */ th = Math.tan((c.fov * Math.PI) / 360), need = Math.max((wide * grow * 1.06) / ((th * R.w) / H), (high * grow * 1.4) / ((th * R.h) / H)); this.far = (need + wide * grow * 0.45) * this.zoomed; const at = new Vector3(0, FLOOR_Y + (tiny ? 1.02 : (this.skin.mesh.position.y - FLOOR_Y) * 0.92), 0), k = Math.cos(this.lift); this.px.value = rt.height * 0.022;
    c.position.set(at.x + Math.sin(this.yaw) * k * this.far, Math.max(0.6, at.y + Math.sin(this.lift) * this.far), at.z + Math.cos(this.yaw) * k * this.far); c.lookAt(at); c.aspect = W / H; c.setViewOffset(W, H, W / 2 - (R.x + R.w / 2), H / 2 - (R.y + R.h / 2), W, H); c.updateProjectionMatrix(); c.updateMatrixWorld(); r.setRenderTarget(rt); r.render(this.scene, c);
  }
}
