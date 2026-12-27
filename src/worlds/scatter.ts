import { BufferGeometry, Color, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type Group, type ShaderMaterial } from 'three';
import { noise3, type Rng } from '../core/math';
import { seaMaterial, usePart, type SeaMat } from '../core/materials';
import { Geo } from '../creatures/Geo';

const UP = new Vector3(0, 1, 0), Q = new Quaternion(), M = new Matrix4(), S = new Vector3(), Y = new Quaternion(), T = new Vector3();
/** Scratch position; a `scale` callback may move the instance by writing to it. */
export const P = new Vector3();
export const SWAY = (k: string) => `{ float h = p.y * ${k}; vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float a = uTime * .9 + o.x * .35 + o.z * .27; w.x += h * h * (.9 * sin(a) + .35 * sin(a * 2.3 + p.y)); w.z += h * h * .6 * cos(a * .8 + 1.); }`;

export const BUMP = (s: string, k: string) => `{ vec4 t = texture(uNoise, vO.xz * ${s} + vO.y * .7); vec4 u = texture(uNoise, vO.yx * ${s} + vO.z * .7); N = normalize(N + vec3(t.b + u.a - 1., u.b - .5, t.a - .5) * ${k}); }`;

/** Rounded, noise-roughened stone or coral head, flat base sunk in the seabed. */
export function boulder(det: number, rough: number, seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, det), p = g.attributes.position, v = new Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = 1 + rough * (noise3(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7) + 0.5 * noise3(v.x * 4 + seed, v.y * 4, v.z * 4)); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
  // Icosahedron faces do not share vertices; radial normals plus the shader's detail read as smooth stone.
  const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const e = 0.05, r = (a: number, b: number, c: number) => { const l = Math.hypot(a, b, c); a /= l; b /= l; c /= l; return 1 + rough * (noise3(a * 1.7 + seed, b * 1.7, c * 1.7) + 0.5 * noise3(a * 4 + seed, b * 4, c * 4)); }, r0 = r(v.x, v.y, v.z), G = new Vector3(r(v.x + e, v.y, v.z) - r0, r(v.x, v.y + e, v.z) - r0, r(v.x, v.y, v.z + e) - r0).multiplyScalar(1 / e); G.addScaledVector(v, -G.dot(v)); v.addScaledVector(G, -1).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
export function grass(R: Rng) { const g = new Geo(); for (let i = 0; i < 13; i++) { const a = R() * 6.28, r = R() * 0.13, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.16 + R() * 0.26, l = R() * 6.28, w = 0.0055, b = g.n; for (let k = 0; k <= 4; k++) { const t = k / 4, bx = Math.cos(l) * 0.09 * t * t, bz = Math.sin(l) * 0.09 * t * t; for (const e of [-1, 1]) g.v(x + bx + Math.sin(l) * w * e * (1 - t * 0.8), h * t, z + bz - Math.cos(l) * w * e * (1 - t * 0.8), e * 0.5 + 0.5, t, [0, t, 0, 0]); } for (let k = 0; k < 4; k++) { const q = b + k * 2; g.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } return g.build(); }
export function starfish() { const g = new Geo(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28, c = Math.cos(a), s = Math.sin(a); g.tube([[0, 0.02, 0], [c * 0.5, 0.05, s * 0.5], [c, 0.0, s]], [0.26, 0.17, 0.04], 8, [0, 0, 0, 0], 3); } return g.build(); }

export interface Scatter { cols: Color[]; R: Rng; lean?: number; /** Hides instances without disturbing the random sequence. */ hide?: (x: number, z: number) => boolean; /** Dissolves, grain by grain, when the lens is about to swim through it. */ yields?: boolean }
const YIELD = 'float near = length(vW - cameraPosition) / uLens; if (near < 1. && near < .62 + .38 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;\n';
/** One instanced mesh of `g` at many places. */
export function scatter(root: Group, g: BufferGeometry, mat: SeaMat, at: Vector3[], scale: (p: Vector3, i: number) => [number, number, number], { cols, R, lean = 0, hide, yields }: Scatter) {
  if (!at.length) return null; const m = seaMaterial(yields ? { ...mat, frag: YIELD + (mat.frag ?? '') } : mat) as ShaderMaterial; if (g.getAttribute('aPart')) usePart(m); const im = new InstancedMesh(g, m, at.length), c = new Color();
  at.forEach((p, i) => { P.copy(p); const s = scale(p, i); T.set((R() - 0.5) * lean * 2, 1, (R() - 0.5) * lean * 2).normalize(); Q.setFromUnitVectors(UP, T).multiply(Y.setFromAxisAngle(UP, R() * 6.283)); if (hide?.(P.x, P.z)) S.setScalar(0); else S.set(...s); M.compose(P, Q, S); im.setMatrixAt(i, M); c.copy(cols[Math.floor(R() * cols.length)]).multiplyScalar(0.85 + R() * 0.3); im.setColorAt(i, c); });
  im.frustumCulled = false; root.add(im); return im;
}
