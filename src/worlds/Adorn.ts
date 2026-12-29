import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, Points, ShaderMaterial, TorusGeometry, Vector3, type Scene } from 'three';
import { G } from '../core/globals';
import { seaMaterial, usePart } from '../core/materials';
import { Geo } from '../creatures/Geo';

const N = 420, P = new Vector3(), F = new Vector3();
/** Colours of each trail; the prism runs through its list. */
const TRAIL: Record<string, string[]> = { cyan: ['#6CF6FF', '#2FA8FF'], gold: ['#FFD75E', '#FF9A2E'], magenta: ['#FF5FD6', '#9A4BFF'], prism: ['#FF5C7C', '#FFB84D', '#8BF08A', '#4FE3FF', '#7E8BFF', '#E07BFF'], pearl: ['#FFF6FB', '#FFC9E8', '#C9E2FF', '#E2D2FF'] };
/** Which light the skin shader lays round the body; see AURA in skinkit.ts. */
const AURAS: Record<string, number> = { none: 0, tidal: 1, ember: 2, biolume: 3, starlight: 4, compass: 5 };
interface Body { pos: Vector3; vel: Vector3; size: number; speed: number; air: boolean; form: string | null; gripping?: boolean; forward(o?: Vector3): Vector3; skin: { mesh: Mesh<BufferGeometry, ShaderMaterial>; veil: { z: number; w: number } } }

/** Crowns are about one unit wide, standing on the origin and facing -z. */
function crownMesh(id: string) {
  const g = new Geo(), glow = (hex: string, k: number, frag = '') => { const c = new Color(hex); return seaMaterial({ noShadow: true, frag: `vec3 k = vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}); float f = pow(max(1. - abs(dot(N, V)), 1e-5), 2.); alb = k * (.55 + .6 * vUv.y); emis = k * (${k.toFixed(2)} * (.4 + vUv.y) + .5 * f); gloss = .5; ${frag}` }); };
  if (id === 'coral') { for (let i = 0; i < 7; i++) { const a = (i / 7) * 2.6 - 1.3, x = Math.sin(a) * 0.46, z = -Math.cos(a) * 0.20 + 0.15, h = 0.62 - Math.abs(a) * 0.18, l = Math.sin(a) * 0.22; g.tube([[x, -0.12, z], [x + l * 0.5, h * 0.55, z], [x + l, h, z]], [0.085, 0.06, 0.03], 7, [0, 0, 0, 0], 3); for (const s of [-1, 1]) g.tube([[x + l * 0.45, h * 0.5, z], [x + l * 0.5 + s * 0.12, h * 0.78, z + 0.05]], [0.045, 0.02], 6, [0, 0, 0, 0], 2); } return new Mesh(g.build(), usePart(glow('#FF6A52', 0.16))); }
  if (id === 'horns') { for (const s of [-1, 1]) { g.tube([[s * 0.26, -0.12, 0], [s * 0.50, 0.24, 0.05], [s * 0.56, 0.62, -0.10], [s * 0.36, 0.92, -0.36]], [0.13, 0.10, 0.065, 0.008], 9, [0, 0, 0, 0], 5); g.tube([[s * 0.42, 0.10, 0.1], [s * 0.66, 0.22, 0.26], [s * 0.70, 0.42, 0.36]], [0.06, 0.04, 0.006], 7, [0, 0, 0, 0], 4); } return new Mesh(g.build(), usePart(glow('#6B4BFF', 0.25, 'alb = mix(vec3(.03, .02, .07), alb, smoothstep(.55, 1., vUv.y)); emis *= smoothstep(.25, 1., vUv.y) + .8 * step(.86, fract(vUv.y * 7.));'))); }
  if (id === 'fin') { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42, x = Math.sin(a) * 0.42, h = 0.98 - Math.abs(i - 2) * 0.20, l = Math.sin(a) * 0.36, z = Math.abs(i - 2) * 0.07; g.foil([[[x - 0.10, -0.12, z - 0.10], [x + 0.10, -0.12, z + 0.14], 0.05], [[x + l * 0.6 - 0.09, h * 0.55, z], [x + l * 0.6 + 0.09, h * 0.5, z + 0.22], 0.035], [[x + l, h, z + 0.22], [x + l + 0.02, h * 0.96, z + 0.30], 0.008]], 8, 5, [0, 0, 0, 0]); } g.tube([[-0.48, -0.06, 0.12], [-0.25, 0.0, -0.10], [0, 0.03, -0.16], [0.25, 0.0, -0.10], [0.48, -0.06, 0.12]], [0.05, 0.075, 0.09, 0.075, 0.05], 8, [0, 0, 0, 0], 4); return new Mesh(g.build(), usePart(glow('#38DCEB', 0.22))); }
  if (id === 'sunburst') { for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.9, s = Math.sin(a), c = Math.cos(a), h = i % 2 ? 0.56 : 0.92; g.tube([[s * 0.34, 0.06 + c * 0.24, 0.06], [s * (0.34 + h * 0.4), 0.06 + c * (0.24 + h * 0.4), 0.09], [s * (0.30 + h * 0.72), 0.06 + c * (0.20 + h * 0.72), 0.15]], [0.055, 0.036, 0.004], 7, [0, 0, 0, 0], 3); } g.tube(Array.from({ length: 15 }, (_, i) => { const a = (i / 14 - 0.5) * 3.3; return [Math.sin(a) * 0.36, 0.04 + Math.cos(a) * 0.26, 0.05] as [number, number, number]; }), Array.from({ length: 15 }, () => 0.052), 9, [0, 0, 0, 0]); g.blob([0, 0.30, 0.0], [0.10, 0.10, 0.07], 8, 12); return new Mesh(g.build(), usePart(glow('#FFB52E', 0.55))); }
  const m = new Mesh(new TorusGeometry(0.46, 0.050, 12, 56), glow('#FFC93C', 0.85)); m.geometry.rotateX(Math.PI / 2); m.geometry.translate(0, 0.42, 0); const halo = new Mesh(new TorusGeometry(0.46, 0.13, 8, 48), new MeshBasicMaterial({ color: '#7a4a08', transparent: true, blending: AdditiveBlending, depthWrite: false })); halo.geometry.rotateX(Math.PI / 2); halo.geometry.translate(0, 0.42, 0); m.add(halo); return m as Mesh;
}
/** Where a hat goes on this body, in its own units: on top of the front fifth, and as wide as what is there. */
const heads = new WeakMap<BufferGeometry, { y: number; z: number; w: number }>();
/** Bodies whose front end is no place for a hat: how far along to put it instead, how wide it may be, and how far to press it down, all as shares of the length. */
const HAT: Partial<Record<string, [at: number, wide: number, down: number]>> = { octopus: [0.14, 0.09, 0], squid: [0.18, 0.05, 0], 'giant-squid': [0.18, 0.04, 0], crab: [0.48, 0.11, 0], lion: [0.17, 0.055, 0.05], velociraptor: [0.10, 0.035, 0], trex: [0.10, 0.045, 0], bat: [0.18, 0.09, 0], bird: [0.13, 0.05, 0], pteranodon: [0.36, 0.045, 0], butterfly: [0.2, 0.05, 0], dragonfly: [0.1, 0.05, 0] };
function head(g: BufferGeometry, form: string) {
  let h = heads.get(g); if (h) return h; const p = g.attributes.position; let z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.count; i++) { z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); } const L = z1 - z0, H = HAT[form], a = z0 + L * (H ? H[0] - 0.05 : 0.13), b = z0 + L * (H ? H[0] + 0.05 : 0.25); let y = -1e9, w = 0; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), x = Math.abs(p.getX(i)); if (z < a || z > b) continue; if (x < L * 0.05) y = Math.max(y, p.getY(i)); if (x < L * 0.16) w = Math.max(w, x); }
  h = { y: (y > -1e8 ? y : L * 0.1) - L * (H?.[2] ?? 0), z: (a + b) / 2, w: H ? L * H[1] : Math.min(L * 0.13, Math.max(L * 0.045, w)) }; heads.set(g, h); return h;
}

/** What the player has chosen to wear, drawn in one scene: a coloured wake, light on the skin, and something on the head. */
export class Adorn {
  private readonly pts: Points; private readonly p = new Float32Array(N * 3); private readonly c = new Float32Array(N * 3); private readonly d = new Float32Array(N * 2); private readonly life = new Float32Array(N); private i = 0; private due = 0; private hue = 0; private readonly rack = new Group(); private readonly crowns = new Map<string, Mesh>(); private was: Body | null = null; private readonly col = new Color(); private live = 0;
  constructor(readonly scene: Scene) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.p, 3)); g.setAttribute('aC', new BufferAttribute(this.c, 3)); g.setAttribute('aD', new BufferAttribute(this.d, 2)); this.pts = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPx: G.uPx, uTime: G.uTime }, vertexShader: 'attribute vec3 aC; attribute vec2 aD; uniform float uPx; varying vec3 c; varying float k; void main(){ c = aC; k = aD.y; vec4 v = viewMatrix * vec4(position, 1.); gl_Position = k > 0. ? projectionMatrix * v : vec4(9., 9., 9., 1.); gl_PointSize = clamp(aD.x * (.35 + .65 * k) * uPx / max(-v.z, .05), 1., 70.); }', fragmentShader: 'varying vec3 c; varying float k; void main(){ float r = length(gl_PointCoord * 2. - 1.); if (r > 1.) discard; gl_FragColor = vec4(c * (pow(max(1. - r, 1e-5), 2.2) + .7 * smoothstep(.34, .0, r)) * k * 1.15, 1.); }' })); this.pts.frustumCulled = false; this.pts.renderOrder = 21; this.pts.visible = false; scene.add(this.pts, this.rack);
  }
  step(dt: number, b: Body, trail: string) {
    const T = TRAIL[trail]; if (this.live > 0 || T) { this.live = 0; for (let i = 0; i < N; i++) if (this.life[i] > 0) { this.life[i] -= dt / 1.7; this.d[i * 2 + 1] = Math.max(0, this.life[i]); if (this.life[i] > 0) this.live++; } } this.pts.visible = this.live > 0 || !!T; if (!T) { this.flush(); return; }
    this.due += Math.min(90, 10 + b.speed * 7) * dt * (b.speed > 0.15 ? 1 : 0); this.hue += dt * 0.7; b.forward(F); while (this.due >= 1) { this.due--; const i = this.i, R = Math.random; this.i = (i + 1) % N; const s = b.size * 0.09, u = b.size * (0.30 + R() * 0.2) + R() * b.speed * dt; this.p.set([b.pos.x - F.x * u + (R() - 0.5) * s, b.pos.y - F.y * u + (R() - 0.5) * s, b.pos.z - F.z * u + (R() - 0.5) * s], i * 3); const f = trail === 'prism' ? (this.hue + R() * 0.12) % 1 * T.length : R() * (T.length - 1), a = Math.floor(f) % T.length; this.col.set(T[a]).lerp(TINT.set(T[(a + 1) % T.length]), f - Math.floor(f)); this.c.set([this.col.r, this.col.g, this.col.b], i * 3); this.d[i * 2] = (0.035 + R() * R() * 0.10) * Math.sqrt(b.size) ; this.d[i * 2 + 1] = this.life[i] = 1; this.live++; } this.flush();
  }
  private flush() { if (!this.pts.visible) return; const a = this.pts.geometry.attributes; a.position.needsUpdate = a.aC.needsUpdate = a.aD.needsUpdate = true; }
  /** Dress the body; call after it has been posed. */
  wear(b: Body, aura: string, crown: string) {
    if (this.was && this.was !== b) { this.was.skin.veil.z = this.was.skin.veil.w = 0; } this.was = b; b.skin.veil.z = AURAS[aura] ?? 0; b.skin.veil.w = b.skin.veil.z ? 0.72 : 0;
    for (const [id, m] of this.crowns) m.visible = id === crown; if (crown === 'none') return; let m = this.crowns.get(crown); if (!m) { m = crownMesh(crown); m.frustumCulled = false; this.crowns.set(crown, m); this.rack.add(m); }
    const S = b.skin.mesh, h = head(S.geometry, b.form ?? ''); S.updateMatrixWorld(); m.visible = S.visible; P.set(0, h.y - h.w * 0.12, h.z).applyMatrix4(S.matrixWorld); if (b.gripping) P.copy(b.pos).y += b.size * 0.42; /* an octopus on the ground holds its mantle up */ m.position.copy(P); m.quaternion.setFromRotationMatrix(S.matrixWorld.clone().extractRotation(S.matrixWorld)); m.scale.setScalar(S.matrixWorld.getMaxScaleOnAxis() * h.w * 1.7);
  }
  bare() { if (this.was) { this.was.skin.veil.z = this.was.skin.veil.w = 0; this.was = null; } for (const m of this.crowns.values()) m.visible = false; }
  clear() { this.life.fill(0); for (let i = 0; i < N; i++) this.d[i * 2 + 1] = 0; this.live = 0; this.flush(); }
  get motes() { return this.live; } get crown() { for (const [id, m] of this.crowns) if (m.visible) return id; return 'none'; }
}
const TINT = new Color();
