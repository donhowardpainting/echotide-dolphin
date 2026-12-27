import { Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { Climate } from '../core/countries';
import type { Genome } from '../core/genome';
import { fsQuad, G, setClimate } from '../core/globals';
import { clamp, damp } from '../core/math';
import { beastSkin, type BeastSkin } from '../eras/beastSkin';
import { chimera, STANCE } from '../eras/chimera';

/** Soft key light from the front left; the cyan rim comes from the skin itself. */
const LIGHTS: Climate = {
  water: { surf: '#1FB6C1', pelagic: '#0B4B64', abyss: '#071E2E', absorb: [0.05, 0.03, 0.03] }, light: { beam: [1, 1, 1], mood: [1, 1, 1, 1] }, sky: { zenith: [0.30, 0.42, 0.55], horizon: [0.34, 0.42, 0.48], haze: [0.5, 0.55, 0.6], light: [2.3, 2.1, 1.85], sun: [-0.45, 0.75, 0.62], cloud: 0 }, land: { sand: [0.12, 0.16, 0.2], rock: [0.1, 0.1, 0.1], veg: [0.1, 0.1, 0.1], snowline: 999, stackWide: 1, stackTall: 1 },
};
const FLOOR = 'varying vec2 vP; uniform float uTime; void main(){ float r = length(vP), w = fwidth(r) * 1.4; float ring = 0.; for (int i = 1; i < 5; i++) ring += smoothstep(w, 0., abs(r - float(i) * .82)) * (1. - float(i) * .17); float a = atan(vP.y, vP.x), tick = smoothstep(.985, 1., cos(a * 36.)) * step(3.05, r) * step(r, 3.28); float sweep = pow(max(fract((a + uTime * .35) / 6.2832), 1e-5), 14.) * smoothstep(3.3, .5, r) * .35; float fade = smoothstep(3.6, 1.4, r); gl_FragColor = vec4(vec3(.22, .95, 1.1) * (ring * .5 + tick * .7 + sweep) * fade + vec3(.02, .07, .09) * fade, clamp(.55 * fade + ring * .5, 0., 1.)); }';

/** A turntable in the dark: whatever is on the Lab's drawing board, alive and slowly turning. */
export class Studio {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(32, 1, 0.05, 60); private skin: BeastSkin | null = null; private key = ''; private g: Genome | null = null; private t = 0; private yaw = 0.9; private lift = 0.16; private hand = 0; private far = 6; private size = 1; private half = 1; private tall = 1; private mid = 0; /** The clear part of the screen, in CSS pixels. */ rect = { x: 0, y: 0, w: 1, h: 1 };
  constructor() {
    const bg = fsQuad({ fragmentShader: 'varying vec2 vUv; void main(){ vec2 q = vUv - vec2(.5, .52); float d = length(q * vec2(1.25, 1.)); vec3 c = mix(vec3(.035, .115, .150), vec3(.006, .020, .034), smoothstep(.0, .72, d)); gl_FragColor = vec4(c, 1.); }' }); bg.renderOrder = -10; this.scene.add(bg);
    const floor = new Mesh(new PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: G.uTime }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FLOOR })); floor.position.y = 0.5; this.scene.add(floor);
  }
  show(g: Genome) { this.g = g; }
  /** Drag to look round it; it starts turning again when you let go. */
  turn(dx: number, dy: number) { this.yaw -= dx * 0.009; this.lift = clamp(this.lift + dy * 0.005, -0.12, 0.85); this.hand = 1.6; }
  /** Let the creature show its trick. */ flourish() { if (this.skin) this.skin.act.x = 1; }
  private build(g: Genome) {
    const k = [g.plan, g.limbs, g.coat.join(), g.color].join('|'); if (k === this.key) return; this.key = k; if (this.skin) { this.scene.remove(this.skin.mesh); this.skin.mesh.geometry.dispose(); this.skin.mesh.material.dispose(); } const M = chimera(g); this.skin = beastSkin(M.geo, M.bones, M.unit, M.look, 'studio'); this.scene.add(this.skin.mesh); this.skin.act.x = 0.8; M.geo.computeBoundingBox(); const b = M.geo.boundingBox!; this.half = Math.max((b.max.z - b.min.z) / 2, b.max.x * (g.plan === 'flyer' ? 0.95 : 0.8)); this.tall = Math.max((b.max.y - b.min.y) / 2, g.plan === 'flyer' ? b.max.x * 0.5 : 0); this.mid = (b.max.z + b.min.z) / 2;
  }
  step(dt: number) {
    const g = this.g; if (!g) return; this.build(g); this.t += dt; G.uTime.value += dt; this.hand -= dt; if (this.hand < 0) this.yaw += dt * 0.42; const s = this.skin!, fly = g.plan === 'flyer', swim = g.plan === 'swimmer', walks = !fly && !swim; this.size = damp(this.size, g.size, 8, dt); const h = walks ? STANCE[g.plan] : fly ? 1.15 : 0.95;
    s.mesh.scale.setScalar(this.size); s.mesh.position.set(0, 0.5 + h * this.size + (walks ? 0 : Math.sin(this.t * 1.1) * 0.06), -this.mid * this.size); s.swim.set(this.t * (fly ? 5 : walks ? 3.2 : 3.4), swim ? 0.055 : 0, Math.sin(this.t * 0.5) * 0.35, fly ? 0.62 : 0.10); s.act.x = damp(s.act.x, 0, 1.2, dt); s.act.y = 0.10 + 0.05 * Math.sin(this.t) + s.act.x * 0.8; s.dir.set(walks ? 0.42 : 0.3, 0, 0, fly ? 0.05 : 1);
  }
  render(r: WebGLRenderer, rt: WebGLRenderTarget, W: number, H: number) {
    if (!this.g || !this.skin) return; if (G.host !== this) { G.host = this; setClimate(LIGHTS); G.uDusk.value = 0; G.uEchoK.value = 0; for (const b of G.uBlob.value) b.w = -1; for (const p of G.uPulse.value) p.w = -1; }
    const c = this.cam, R = this.rect, grow = 0.43 + 0.786 * this.size, /* bigger designs fill more of the frame, but never spill out of it */ th = Math.tan((c.fov * Math.PI) / 360), need = Math.max((this.half * grow * 1.06) / ((th * R.w) / H), (this.tall * grow * 1.75) / ((th * R.h) / H)); this.far = need + this.half * grow * 0.45; const at = new Vector3(0, 0.5 + (this.skin.mesh.position.y - 0.5) * (this.g.plan === 'flyer' ? 1.12 : 0.86), 0), k = Math.cos(this.lift);
    c.position.set(at.x + Math.sin(this.yaw) * k * this.far, Math.max(0.6, at.y + Math.sin(this.lift) * this.far), at.z + Math.cos(this.yaw) * k * this.far); c.lookAt(at); c.aspect = W / H; c.setViewOffset(W, H, W / 2 - (R.x + R.w / 2), H / 2 - (R.y + R.h / 2), W, H); c.updateProjectionMatrix(); c.updateMatrixWorld(); r.setRenderTarget(rt); r.render(this.scene, c);
  }
}
