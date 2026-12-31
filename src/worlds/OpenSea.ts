import { BufferAttribute, BufferGeometry, DoubleSide, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Material } from 'three';
import { fbm2, lerp, noise2, rng, smooth, TAU } from '../core/math';
import { PASSAGE } from '../core/voyage';
import { GRID } from './grid';
import { iceFrag, ribbons, rock, solid, stoneFrag, type Tuned } from './regionKit';
import type { Ground } from './regionGround';
import { Lump, rockStar, type Solids } from './Solids';
import { seabed } from './Terrain';
import type { Land } from './WorldRegions';

/** One tile of deep-sea floor, laid end to end for ever. It joins itself on every side, so there is never an edge to see. */
const { SIZE, X: OX, Z: OZ } = GRID, N = 96, STEP = SIZE / N, W = N + 1;
/** Seamounts: x, z within the tile, radius, and how near the light they come. */
const MOUNTS: readonly [x: number, z: number, r: number, top: number][] = [[252, 336, 66, -17], [112, 150, 56, -24], [336, 92, 46, -33], [62, 392, 38, -48], [424, 262, 46, -28]];
let table: { h: Float32Array; k: Float32Array } | null = null;
function floor() {
  if (table) return table; const h = new Float32Array(W * W), k = new Float32Array(W * W), raw = (x: number, z: number) => -116 + 9 * noise2(x * 0.013, z * 0.013) + 3.4 * fbm2(x * 0.045, z * 0.045, 3), seam = (a: number) => smooth(SIZE - 90, SIZE, a);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = i * STEP, z = j * STEP, u = seam(x), v = seam(z), n = j * W + i; let y = lerp(lerp(raw(x, z), raw(x - SIZE, z), u), lerp(raw(x, z - SIZE), raw(x - SIZE, z - SIZE), u), v), r = 0.12;
    for (const [mx, mz, mr, top] of MOUNTS) { const q = Math.hypot(x - mx, z - mz) / mr; if (q >= 1) continue; const e = smooth(1, 0.1, q + 0.10 * noise2(x * 0.06, z * 0.06) * (1 - q)); y = lerp(y, top + 3.5 * noise2(x * 0.09, z * 0.09), Math.pow(e, 1.35)); r = Math.max(r, smooth(0.02, 0.3, e)); }
    h[n] = y; k[n] = r;
  }
  return (table = { h, k });
}
/** The floor exactly as it is drawn, wherever you are. */
export function openGround(x: number, z: number): Ground {
  const { h, k } = floor(), wrap = (a: number) => (((a % SIZE) + SIZE) % SIZE) / STEP, u = Math.min(wrap(x - OX), N - 1e-4), v = Math.min(wrap(z - OZ), N - 1e-4), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = j * W + i, at = (t: Float32Array) => (a + b < 1 ? t[n] + (t[n + 1] - t[n]) * a + (t[n + W] - t[n]) * b : t[n + W + 1] + (t[n + W] - t[n + W + 1]) * (1 - a) + (t[n + 1] - t[n + W + 1]) * (1 - b)); return { y: at(h), rock: at(k) };
}
function tile() {
  const { h, k } = floor(), pos = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), idx = new Uint16Array(N * N * 6), v = new Vector3(), at = (i: number, j: number) => h[((j + N) % N) * W + ((i + N) % N)];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const n = j * W + i; pos.set([i * STEP, h[n], j * STEP], n * 3); v.set(at(i - 1, j) - at(i + 1, j), STEP * 2, at(i, j - 1) - at(i, j + 1)).normalize().toArray(nor, n * 3); }
  let q = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * W + i, b = a + 1, c = a + W; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = c + 1; }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aRock', new BufferAttribute(k, 1)); g.setAttribute('uv', new BufferAttribute(new Float32Array(W * W * 2), 2)); g.setIndex(new BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
/** The four tiles nearest the lens. */
class Floor implements Tuned {
  private readonly tiles: Mesh[] = []; private key = '';
  constructor(root: Land['root'], m: Material) { const g = tile(); for (let i = 0; i < 4; i++) { const t = new Mesh(g, m); root.add(t); this.tiles.push(t); } }
  tune() { /* the floor is as cheap as it can be already */ }
  update(eye: Vector3, force = false) {
    const i = Math.round((eye.x - OX) / SIZE) - 1, j = Math.round((eye.z - OZ) / SIZE) - 1, key = `${i}|${j}`; if (key === this.key && !force) return; this.key = key; this.tiles.forEach((t, n) => { t.position.set(OX + (i + (n % 2)) * SIZE, 0, OZ + (j + (n >> 1)) * SIZE); t.updateMatrix(); t.updateMatrixWorld(true); });
  }
}

const CELL = 44, M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(), UP = new Vector3(0, 1, 0);
/** Rises out of nothing at the edge of sight instead of appearing there. `r` is that edge, metres. */
const rise = (r: number) => `{ vec3 o = M[3].xyz; float e = smoothstep(${r.toFixed(1)}, ${(r * 0.78).toFixed(1)}, distance(o.xz, cameraPosition.xz)); w.xyz = o + (w.xyz - o) * e; }`;
interface Kind { mesh: InstancedMesh; max: number; reach: number; /** Something of this kind in this square of sea, or nothing. */ put(R: () => number, x: number, z: number): { y: number; s: [number, number, number] } | null; hard?: (x: number, y: number, z: number, s: [number, number, number], yaw: number) => Lump }
/** What floats and stands along the way. Each square of sea always holds the same things; only the squares near the lens are ever in memory. */
class Flotsam implements Tuned {
  private key = ''; private density = 1; private far = 1; private ice = false;
  constructor(root: Land['root'], private readonly kinds: Kind[], private readonly solids: Solids, private readonly seed: number) { for (const k of kinds) { k.mesh.count = 0; k.mesh.frustumCulled = false; root.add(k.mesh); } }
  tune(density: number, reach: number) { this.density = density; this.far = Math.min(1, reach); this.key = ''; }
  update(eye: Vector3, force = false) {
    const i = Math.floor(eye.x / CELL), j = Math.floor(eye.z / CELL), key = `${i}|${j}`, ice = Math.abs(PASSAGE.lat) > 57; if (key === this.key && ice === this.ice && !force) return; this.key = key; this.ice = ice; this.solids.clear();
    this.kinds.forEach((k, n) => {
      const reach = k.reach * this.far, c = Math.ceil(reach / CELL), at: { d: number; x: number; y: number; z: number; s: [number, number, number]; yaw: number }[] = [];
      for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) { const R = rng((this.seed ^ Math.imul(i + a, 73856093) ^ Math.imul(j + b, 19349663) ^ Math.imul(n + 1, 83492791)) >>> 0); if (R() > 0.35 + 0.65 * this.density) continue; const x = (i + a + R()) * CELL, z = (j + b + R()) * CELL, o = k.put(R, x, z), yaw = R() * TAU; if (o) at.push({ d: Math.hypot(x - eye.x, z - eye.z), x, z, yaw, ...o }); }
      at.sort((p, q) => p.d - q.d); at.length = Math.min(at.length, k.max); at.forEach((o, m) => { k.mesh.setMatrixAt(m, M.compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.yaw), S.set(...o.s))); if (k.hard && o.d < 120) this.solids.add(k.hard(o.x, o.y, o.z, o.s, o.yaw)); }); k.mesh.count = at.length; k.mesh.instanceMatrix.needsUpdate = true;
    });
  }
}

/** The open sea: a floor far below with mountains on it, golden weed at the surface, and ice where it is cold enough. */
export function* openSea(l: Land): Generator<void> {
  const g = l.root; l.tuned.push(new Floor(g, l.mat('floor', seabed))); yield; const R = l.R, n = (k: number) => Math.max(4, Math.round(k * (0.4 + 0.6 * l.q))), star = rockStar(0.3, 17), stone = rockStar(0.28, 23);
  /* hung upside down from the surface, and lifted on every swell */
  const weed = ribbons(R, 26, 4, 0.05, 0.75), wp = weed.attributes.position; for (let i = 0; i < wp.count; i++) wp.setY(i, -wp.getY(i)); weed.computeVertexNormals();
  const raft: Kind = { max: n(34), reach: 118, mesh: new InstancedMesh(weed, l.mat('sargassum', () => solid({ side: DoubleSide, noShadow: true, world: `{ float h = -p.y; vec3 q = M[3].xyz; float a = uTime * .7 + q.x * .3 + q.z * .21; w.x += h * h * (.34 * sin(a) + .1 * sin(a * 2.3 + h * 3.)); w.z += h * h * .26 * cos(a * .8 + 1.); w.y += .22 * sin(uTime * .8 + q.x * .2); } ${rise(112)}`, frag: 'alb = mix(vec3(.46, .34, .07), vec3(.80, .62, .16), vUv.y * .6 + .5 * texture(uNoise, vUv * vec2(1., 2.) + vPart.z).g); sss = 1.4; gloss = .22; ao = .55 + .45 * vUv.y;' })), n(34)), put: (Q2) => (Math.abs(PASSAGE.lat) > 50 || Q2() > 0.52 ? null : { y: -0.05, s: [2 + 3.4 * Q2(), 1 + 1.8 * Q2(), 2 + 3.4 * Q2()] }) };
  yield;
  const spire: Kind = { max: n(44), reach: 150, mesh: new InstancedMesh(rock(2, 0.28, 23), l.mat('spire', () => solid({ world: rise(146), frag: stoneFrag({ dark: '#1c2830', pale: '#5f7480', moss: '#5a2a4a', crust: '#c4683f', grow: 0.7 }) })), n(44)), put: (Q2, x, z) => { const o = openGround(x, z); if (Q2() > (o.rock > 0.4 ? 0.95 : 0.35)) return null; const s = (o.rock > 0.4 ? 1.6 : 3) + 4 * Q2() ** 2; return { y: o.y + s * 0.15, s: [s, s * (0.7 + 0.8 * Q2()), s * (0.8 + 0.4 * Q2())] }; }, hard: (x, y, z, s, yaw) => new Lump('rock', x, y, z, s, stone, yaw) };
  yield;
  const berg: Kind = { max: 16, reach: 230, mesh: new InstancedMesh(rock(3, 0.3, 17), l.mat('berg', () => solid({ world: `w.y += .22 * sin(uTime * .5 + M[3].x); ${rise(224)}`, frag: `${iceFrag(0.62)}if (vW.y > -.3) { alb = mix(vec3(.60, .76, .88), vec3(.95, .97, 1.), smoothstep(-.1, .55, N.y)); emis *= .25; } ` })), 16), put: (Q2) => { if (Math.abs(PASSAGE.lat) <= 57 || Q2() > 0.22) return null; const r = 4 + 7 * Q2() ** 1.5; return { y: -r * 0.6, s: [r, r * (0.95 + 0.3 * Q2()), r] }; }, hard: (x, y, z, s, yaw) => new Lump('iceberg', x, y, z, s, star, yaw, true) };
  yield; l.tuned.push(new Flotsam(g, [raft, spire, berg], l.solids, l.seed));
}
