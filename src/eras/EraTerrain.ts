import { BufferAttribute, BufferGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RGBAFormat, Vector3, type Group } from 'three';
import type { EraWorldId } from '../core/forms';
import { CLIMATES } from '../core/eras';
import { clamp, fbm2, lerp, noise2, smooth } from '../core/math';
import { seaMaterial } from '../core/materials';
import { GRID } from '../worlds/grid';
import { ERA_FRAG, ERA_HEAD, eraUniforms } from './shade';

/** One point of land: height, then how much of it is grass, bare rock, molten, and hidden from the sky. */
interface Spot { y: number; grass: number; rock: number; lava: number; dark: number }
export const CAVE = { x: 6, z: -158, r: 25, floor: 4.6, top: 17 } as const;
export const POOL = { x: -24, z: -16, r: 13 } as const;
export const KOPJE = { x: 34, z: -24 } as const;
export const VOLCANO = { x: -95, z: -165, rim: 12, top: 88 } as const;
export const coastX = (z: number) => 48 + 7 * Math.sin(z * 0.034 + 0.6) + 3 * Math.sin(z * 0.09);
export const canyonZ = (x: number) => -86 + 13 * Math.sin(x * 0.045);
/** How far into the canyon country a place is, 0..1. */
const canyonEnds = (x: number) => smooth(34, 12, x) * smooth(-128, -100, x);
const rnd01 = (x: number, z: number) => noise2(x, z) + 0.5;

const SHAPES: Record<EraWorldId, (x: number, z: number) => Spot> = {
  savanna(x, z) {
    const f = smooth(-42, -74, z), far = Math.hypot(x, z + 62); let y = 3.4 + 2.0 * noise2(x * 0.014 + 4, z * 0.014) + 0.6 * noise2(x * 0.05, z * 0.05 + 3) + f * (1.2 + 2.6 * noise2(x * 0.03 + 9, z * 0.03) + 0.8 * fbm2(x * 0.09, z * 0.09, 3)), rock = smooth(0.16, 0.42, noise2(x * 0.045 + 21, z * 0.045)) * (0.25 + 0.75 * f), grass = 1 - rock * 0.9;
    const p = Math.hypot(x - POOL.x, z - POOL.z) + 2.4 * noise2(x * 0.11, z * 0.11); y = lerp(-1.6, y, smooth(3, 24, p)); grass *= smooth(9, 17, p); const k = Math.hypot(x - KOPJE.x, z - KOPJE.z); y += 2.4 * smooth(17, 3, k); rock = Math.max(rock, smooth(15, 6, k) * 0.8); grass *= smooth(5, 15, k);
    const trail = Math.abs(x - 3 - 6 * Math.sin(z * 0.045)); if (z > -140) { grass *= lerp(1, smooth(0.8, 3.2, trail), 0.85); }
    const c = Math.hypot(x - CAVE.x, z - CAVE.z), mouth = smooth(0.55, 0.86, (z - CAVE.z) / Math.max(c, 0.1)); y = lerp(CAVE.floor + 0.5 * noise2(x * 0.2, z * 0.2), y, smooth(CAVE.r - 1, CAVE.r + 9, c) * (1 - mouth * smooth(CAVE.r + 16, CAVE.r, c) * 0.9)); y += (1 - mouth) * 13 * smooth(CAVE.r + 1, CAVE.r + 14, c) * smooth(CAVE.r + 52, CAVE.r + 20, c); rock = Math.max(rock, smooth(CAVE.r + 22, CAVE.r + 2, c) * (1 - mouth * 0.7)); const dark = smooth(CAVE.r + 3, CAVE.r - 5, c); grass *= smooth(CAVE.r + 2, CAVE.r + 14, c);
    grass *= lerp(1, 0.42, f); y += 26 * smooth(140, 230, far) * rnd01(x * 0.016, z * 0.016); rock = Math.max(rock, smooth(150, 200, far) * 0.6 * rnd01(x * 0.05, z * 0.05)); return { y: Math.max(y, -1.6), grass, rock, lava: 0, dark };
  },
  cretaceous(x, z) {
    let y = 3.6 + 2.2 * noise2(x * 0.017 + 8, z * 0.017) + 0.7 * noise2(x * 0.06, z * 0.06), rock = smooth(0.24, 0.46, noise2(x * 0.05 + 3, z * 0.05)) * 0.7, grass = 1 - rock, lava = 0;
    const w = canyonEnds(x), dz = Math.abs(z - canyonZ(x)) + 1.6 * noise2(x * 0.16, z * 0.16) * w; y += w * (13 + 3 * noise2(x * 0.05, z * 0.05)) * smooth(50, 24, dz); const cut = smooth(14.5, 7.5, dz) * w; y = lerp(y, 1.9 + 0.4 * noise2(x * 0.2, z * 0.2), cut) - 0.9 * smooth(4.6, 2.2, dz) * w; rock = Math.max(rock, smooth(22, 14, dz) * w); lava = smooth(4.3, 2.6, dz) * w;
    const d = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), a = Math.atan2(z - VOLCANO.z, x - VOLCANO.x), ridge = 1 + 0.16 * Math.sin(a * 9 + 3 * noise2(x * 0.02, z * 0.02)) * smooth(18, 60, d) + 0.12 * noise2(x * 0.06, z * 0.06), cone = 116 * Math.pow(Math.max(0, 1 - d / 122), 1.75) * ridge; y += cone; rock = Math.max(rock, smooth(3, 14, cone)); if (d < VOLCANO.rim + 5) { y = lerp(VOLCANO.top - 9, y, smooth(VOLCANO.rim - 5, VOLCANO.rim + 5, d)); lava = Math.max(lava, smooth(VOLCANO.rim - 1, VOLCANO.rim - 5, d)); }
    /* two lava runnels down the near flank */ for (const s of [0.62, 1.12]) { const off = Math.abs(a - s - 0.12 * Math.sin(d * 0.09)) * d; lava = Math.max(lava, smooth(2.6, 1.1, off) * smooth(14, 20, d) * smooth(88, 60, d)); }
    const c = x - coastX(z) + 3 * noise2(x * 0.05, z * 0.05); y = lerp(y, -8.5 + 2 * noise2(x * 0.05, z * 0.05), smooth(-16, 24, c)); y -= 13 * smooth(24, 64, c); const beach = smooth(-19, -11, c); grass *= 1 - beach; rock = Math.max(rock * (1 - beach), smooth(6, 20, c) * smooth(0.02, 0.3, noise2(x * 0.07, z * 0.07)) * 0.8);
    const far = Math.hypot(x, z + 62); y += 34 * smooth(150, 240, far) * rnd01(x * 0.014 + 5, z * 0.014) * smooth(10, -30, c); return { y, grass: grass * smooth(12, 3, cone), rock, lava, dark: 0 };
  },
};

const { N, CELL, X: OX, Z: OZ } = GRID, FAR = [205, 222, 245, 275, 315, 370, 450, 560, 720, 950, 1300, 1900];
/** Height field, drawn exactly as it is walked on, plus the country beyond it that nobody reaches. */
export class EraTerrain {
  readonly tex: DataTexture; readonly mesh: Mesh; private readonly far: Mesh; private readonly h = new Float32Array(N * N); private readonly g = new Float32Array(N * N);

  constructor(root: Group, readonly era: EraWorldId) {
    const f = SHAPES[era], pos = new Float32Array(N * N * 3), mask = new Float32Array(N * N * 4), idx = new Uint32Array((N - 1) * (N - 1) * 6), px = new Uint16Array(N * N * 4), hf = DataUtils.toHalfFloat;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = OX + i * CELL, z = OZ + j * CELL, s = f(x, z); this.h[k] = s.y; this.g[k] = s.grass; pos.set([x, s.y, z], k * 3); mask.set([s.grass, s.rock, s.lava, s.dark], k * 4); px.set([hf(s.y), hf(s.grass), hf(s.rock), hf(s.lava)], k * 4); }
    let q = 0; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.set([a, c, b, b, c, d], q); q += 6; }
    this.tex = new DataTexture(px, N, N, RGBAFormat, HalfFloatType); this.tex.minFilter = this.tex.magFilter = LinearFilter; this.tex.needsUpdate = true;
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('aMask', new BufferAttribute(mask, 4)); geo.setAttribute('uv', new BufferAttribute(new Float32Array(N * N * 2), 2)); geo.setIndex(new BufferAttribute(idx, 1)); geo.computeVertexNormals();
    const C = CLIMATES[era], V = (a: [number, number, number]) => new Vector3(...a), m = seaMaterial({ uniforms: { ...eraUniforms, uSoil: { value: C.soil.map(V) }, uBlade: { value: V(C.blade[1]) } }, fog: 'air(c, vW)', vhead: 'attribute vec4 aMask; varying vec4 vMask;', local: 'vMask = aMask;', fhead: `varying vec4 vMask; uniform vec3 uSoil[3], uBlade; ${ERA_HEAD}`, frag: GROUND });
    this.mesh = new Mesh(geo, m); this.mesh.frustumCulled = false; root.add(this.mesh);
    // Beyond the walls of the world: the same land, coarser with every ring.
    const seg = 120, fp: number[] = [], fm: number[] = [], fi: number[] = []; FAR.forEach((r, i) => { for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, x = 10 + Math.cos(a) * r, z = -40 + Math.sin(a) * r, s = f(x, z), hill = i < 3 ? 0 : smooth(240, 900, r) * 60 * Math.max(0, fbm2(x * 0.0042 + 3, z * 0.0042, 3) + 0.12), sea = era === 'cretaceous' && x > coastX(z) ? 0 : 1; fp.push(x, s.y + hill * sea - (i < 2 ? 1.6 : 0), z); fm.push(s.grass, Math.max(s.rock, smooth(14, 34, hill)), 0, 0); if (i) { const k = (i - 1) * seg, n = (j + 1) % seg; fi.push(k + j, k + n, k + seg + j, k + n, k + seg + n, k + seg + j); } } });
    const fg = new BufferGeometry(); fg.setAttribute('position', new BufferAttribute(new Float32Array(fp), 3)); fg.setAttribute('aMask', new BufferAttribute(new Float32Array(fm), 4)); fg.setAttribute('uv', new BufferAttribute(new Float32Array((fp.length / 3) * 2), 2)); fg.setIndex(fi); fg.computeVertexNormals(); this.far = new Mesh(fg, m); this.far.frustumCulled = false; root.add(this.far);
  }
  private cell(x: number, z: number) { const u = clamp((x - OX) / CELL, 0, N - 1.001), v = clamp((z - OZ) / CELL, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v); return { k: j * N + i, u: u - i, v: v - j }; }
  height(x: number, z: number) { const { k, u, v } = this.cell(x, z), H = this.h, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); }
  grass(x: number, z: number) { return this.g[this.cell(x, z).k]; }
  slope(x: number, z: number, o: Vector3, e = 1) { return o.set((this.height(x + e, z) - this.height(x - e, z)) / (2 * e), 0, (this.height(x, z + e) - this.height(x, z - e)) / (2 * e)); }
}

const GROUND = `vec2 q = vW.xz; float dist = distance(vW, cameraPosition), near = exp(-dist * .045), tiny = exp(-dist * .28); vec4 n1 = texture(uNoise, q * .031), n2 = texture(uNoise, q * .17), n3 = texture(uNoise, q * .83), n4 = texture(uNoise, q * 3.7); float slope = 1. - N.y;
  float rock = smoothstep(.34, .60, vMask.y + (n2.r - .5) * .7 + slope * 1.1), lush = smoothstep(.30, .72, vMask.x + (n2.g - .55) * .8) * (1. - rock);
  vec3 soil = uSoil[0] * (.72 + .56 * n3.r) * (.80 + .36 * n4.g); soil = mix(soil, uSoil[1] * (.7 + .8 * n3.g), smoothstep(.45, .70, n1.r + (n2.r - .5) * .6) * .55); vec3 turf = mix(uSoil[1], uBlade * .52, .55 + .45 * n2.r) * (.62 + .62 * n3.g) * (.86 + .3 * n4.r); vec3 c0 = mix(soil, turf, lush * .85);
  vec3 tw = pow(max(abs(N), 1e-5), vec3(4.)); tw /= max(tw.x + tw.y + tw.z, 1e-4); vec4 r1 = texture(uNoise, vW.xz * .13) * tw.y + texture(uNoise, vW.zy * vec2(.13, .30)) * tw.x + texture(uNoise, vW.xy * vec2(.13, .30)) * tw.z, r2 = texture(uNoise, vW.xz * .7) * tw.y + texture(uNoise, vW.zy * .7) * tw.x + texture(uNoise, vW.xy * .7) * tw.z;
  float band = .5 + .5 * sin(vW.y * 2.1 + r1.r * 7.); vec3 rk = uSoil[2] * (.50 + .75 * r1.r + .55 * r2.g) * mix(.80, 1.14, band); rk = mix(rk, uSoil[1] * 1.1, smoothstep(.62, .8, r1.g) * .35 * N.y); alb = mix(c0, rk, rock);
  N = normalize(N + vec3(n3.b - .5, 0., n3.a - .5) * (.7 + rock) * near + vec3(n4.b - .5, 0., n4.a - .5) * 1.1 * tiny + vec3(r2.b - .5, r2.a - .5, r1.b - .5) * 1.3 * rock);
  float wet = smoothstep(1.0, .12, vW.y); alb = mix(alb, uLand[0] * (.80 + .3 * n4.g) * mix(1., .52, smoothstep(.55, .05, vW.y)), smoothstep(2.1, 1.0, vW.y + (n2.r - .5) * .9) * (1. - rock)); gloss = .02 + wet * .30 * (1. - rock); ao = (.70 + .42 * n3.g) * mix(1., .20, vMask.w); alb *= mix(1., .55, vMask.w);
  float hot = smoothstep(.42, .72, vMask.z + (n3.r - .5) * .35); if (vMask.z > .02) { vec2 fl = q * .22 + vec2(uTime * .035, uTime * .012); float cr = texture(uNoise, fl + (texture(uNoise, q * .09 - uTime * .01).rg - .5) * .5).g, vein = smoothstep(.40, .86, cr); vec3 mag = mix(vec3(.10, .012, .004), vec3(3.4, .82, .08), vein) + vec3(2.2, 1.5, .5) * pow(max(vein, 1e-5), 5.); alb = mix(alb, vec3(.02), hot); emis += mag * hot + vec3(1.0, .20, .03) * vMask.z * (1. - hot) * .55; gloss *= 1. - hot; }
  ${ERA_FRAG}`;
