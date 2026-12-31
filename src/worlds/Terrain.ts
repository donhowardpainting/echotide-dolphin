import { BufferAttribute, BufferGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RedFormat, Vector3 } from 'three';
import type { Country } from '../core/countries';
import { G } from '../core/globals';
import { clamp, fbm2, lerp, noise2, smooth } from '../core/math';
import { seaMaterial } from '../core/materials';
import { BIOMES, canyonX, presence, SITES } from '../core/biomes';
import { shapeHome } from '../wonders/ground';
import { GRID } from './grid';
import { FOOTPRINT, islandHeight } from './islandShape';
import { shoal, waveHeight } from './Waves';
import { GROUND_FRAG, LAMP_GLSL, LAMPS } from './lamps';
import type { GroundFn } from './regionGround';

export const REEF_R = 118; export const REEF_C = { x: 14, z: -22 };
/** Where the sunlit plateau breaks into the canyon. */
export const edgeX = (z: number) => 34 + 9 * Math.sin(z * 0.034) + 4 * Math.sin(z * 0.09 + 1);
/** Metres from the middle of the playable sea; over `REEF_R` the current leans you home. Each biome extends the edge round itself. */
export function afar(x: number, z: number) { if (TIDE.free) return 0; let d = Math.hypot(x - REEF_C.x, z - REEF_C.z); if (d > REEF_R && !TIDE.abroad) for (const b of SITES) d = Math.min(d, REEF_R + Math.max(0, Math.hypot(x - b.x, z - b.z) - b.r - 4)); return d; }
/** The middle of an animal's round, drawn in until the whole round lies inside this sea: one that ran over the edge would be pulled out by its habits and in by the current, for ever. */
export function range(a: { x: number; z: number }, orbit: number, to: { x: number; z: number }) { if (TIDE.free) { to.x = a.x; to.z = a.z; return to; } const x = a.x - REEF_C.x, z = a.z - REEF_C.z, k = TIDE.abroad || afar(a.x, a.z) > REEF_R ? Math.min(1, Math.max(10, REEF_R - 18 - orbit) / Math.max(1, Math.hypot(x, z))) : 1; to.x = REEF_C.x + x * k; to.z = REEF_C.z + z * k; return to; }
/** How far inside the edge of this sea a place is, metres, and in `to` the middle of the part of it that place belongs to. */
export function haven(x: number, z: number, to: { x: number; z: number }) { if (TIDE.free) { to.x = x; to.z = z; return 1e3; } let k = (TIDE.abroad ? 108 : REEF_R) - Math.hypot(x - REEF_C.x, z - REEF_C.z); to.x = REEF_C.x; to.z = REEF_C.z; if (!TIDE.abroad) for (const b of SITES) { const q = b.r + 4 - Math.hypot(x - b.x, z - b.z); if (q > k) { k = q; to.x = b.x; to.z = b.z; } } return k; }
/** How far past the usual line the player may go before any current leans on them, metres. The next sea opens long before that, so it is only felt by somebody it cannot open for. */
export const LEE = 60;
export const channelX = (z: number) => 7 * Math.sin(z * 0.055 + 0.4) - 1;
const islet = (x: number, z: number) => { const a = Math.hypot(x + 104, (z + 132) * 1.15), b = Math.hypot(x + 60, z + 176); return 17.5 * Math.exp(-((a / 31) ** 2)) + 13 * Math.exp(-((b / 17) ** 2)); };

function shape(x: number, z: number): { y: number; rock: number } {
  const ch = Math.abs(x - channelX(z)), open = smooth(2.6, 8.5, ch), m = noise2(x * 0.052 + 3.1, z * 0.052 - 7.7) + 0.5 * noise2(x * 0.12, z * 0.12 + 5);
  const mound = smooth(-0.13, 0.20, m) * open;
  let y = -10.6 + 1.3 * noise2(x * 0.028, z * 0.028) + 0.22 * noise2(x * 0.3, z * 0.3) + mound * (2.3 + 1.6 * noise2(x * 0.09 + 20, z * 0.09)) + mound * 0.5 * fbm2(x * 0.4, z * 0.4, 3);
  let rock = mound; const d = x - edgeX(z) + 5 * noise2(x * 0.07, z * 0.07);
  if (d > -5) { const k = smooth(-2, 30, d), ledge = 2.6 * noise2(x * 0.11 + 9, z * 0.08) + 1.8 * Math.sin(d * 0.75 + 3 * noise2(x * 0.05, z * 0.05)) * k * (1 - k) * 3; y = lerp(y, -52 + 4 * noise2(x * 0.03, z * 0.03), k) + ledge * smooth(-4, 6, d) * (1 - k * 0.6); rock = Math.max(rock, smooth(-4, 3, d) * (1 - smooth(26, 34, d))); }
  const far = Math.hypot(x - REEF_C.x, z - REEF_C.z); y -= 9 * smooth(REEF_R - 10, REEF_R + 60, far) * (x < edgeX(z) ? 1 : 0);
  const isl = islet(x, z); y += isl; rock = Math.max(rock * (1 - smooth(2, 9, isl)), smooth(0.2, 0.6, noise2(x * 0.09, z * 0.09)) * smooth(9, 13, isl)); return { y, rock };
}

/** The kelp canyon and the trench the ship lies in, cut into the finished seabed. */
function carve(x: number, z: number, o: { y: number; rock: number }) {
  const k = presence(BIOMES.kelp, x, z), w = presence(BIOMES.wreck, x, z);
  if (k > 0) { const d = Math.abs(x - canyonX(z)) + 2.6 * noise2(x * 0.09, z * 0.09), wall = smooth(8.5, 17, d), ledge = 1.5 * Math.sin(d * 1.1 + 4 * noise2(x * 0.06, z * 0.06)) * wall * (1 - wall) * 3; o.y = lerp(o.y, -17.5 + 0.8 * noise2(x * 0.12, z * 0.12) + wall * (12.4 + 2.6 * noise2(x * 0.07 + 4, z * 0.07)) + ledge, k); o.rock = lerp(o.rock, smooth(0.04, 0.4, wall), k); }
  if (w > 0) { const n = noise2(x * 0.06 + 7, z * 0.06), d = Math.hypot(x - BIOMES.wreck.x, z - BIOMES.wreck.z) / BIOMES.wreck.r; o.y = lerp(o.y, -34 + 1.7 * n + 0.3 * noise2(x * 0.3, z * 0.3) + 4 * smooth(0.5, 0.95, d) * noise2(x * 0.1, z * 0.1 + 9), w); o.rock = lerp(o.rock, smooth(0.12, 0.4, n) * 0.5 + smooth(0.62, 0.8, d) * 0.7, w); }
  return o;
}

const { N, CELL, SIZE, X: OX, Z: OZ } = GRID;
/** While a crossing is under way the current stops leaning swimmers back toward the middle. Abroad, the sea is a plain circle. */
export const TIDE = { open: false, abroad: false, /** Between the seas: no edge, no middle, and a floor that goes on for ever. */ free: false };
type Heights = Float32Array<ArrayBuffer>;
/** One seabed, ready to be drawn and walked on. */
export interface Bed { h: Heights; rk: Heights; g: BufferGeometry; tex: DataTexture }
const NEAR = new Vector3();
const heightTex = () => { const t = new DataTexture(new Uint16Array(N * N), N, N, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; return t; };
/** Sand, living rock, beach, turf and snow: one skin for every seabed. */
export const seabed = () => seaMaterial({
      vhead: 'attribute float aRock; varying float vRock;', local: 'vRock = aRock;', uniforms: LAMPS, fhead: LAMP_GLSL + `varying float vRock; vec4 tri(vec3 w, float k, float o){ return texture(uNoise, vW.xz * k + o) * w.y + texture(uNoise, vW.zy * k + o) * w.x + texture(uNoise, vW.xy * k + o) * w.z; }`,
      frag: `vec2 q = vW.xz; float dist = distance(vW, cameraPosition); vec4 n1 = texture(uNoise, q * .043), n2 = texture(uNoise, q * .21), n3 = texture(uNoise, q * 1.3), n4 = texture(uNoise, q * 5.7);
        float slope = 1. - N.y; float rock = smoothstep(.30, .62, vRock + (n2.r - .5) * .8 + slope * .7);
        /* sand: wind-row ripples, then fine ripples and grains once you are small enough to see them */
        float warp = (n1.r - .5) * 9. + (n2.r - .5) * 1.4; float ph = dot(q, vec2(.62, .78)) * 11. + warp * 1.6; float rp = sin(ph); float c1 = cos(ph); float near = exp(-dist * .05), tiny = exp(-dist * .55);
        float ph2 = dot(q, vec2(.80, -.60)) * 74. + warp * 5.; vec3 Ns = normalize(N + vec3(.62, 0., .78) * -c1 * .30 * near * (1. - rock) + vec3(.80, 0., -.60) * -cos(ph2) * .16 * tiny + vec3(n3.b - .5, 0., n3.a - .5) * .55 * near + vec3(n4.b - .5, 0., n4.a - .5) * .9 * tiny);
        vec3 sand = SAND * vec3(1., .945, .88) * (.62 + .10 * rp * near + .16 * (n1.r - .5) + .34 * (n4.g - .55) * exp(-dist * .2)); sand = mix(sand, SAND * vec3(.55, .46, .36), smoothstep(.60, .82, n2.g) * .30);
        float gr = texture(uNoise, q * 23.).g; sand *= 1. + (gr - .55) * .75 * tiny;
        /* living rock: coralline pinks, ochres and turf over limestone */
        vec3 tw = pow(max(abs(N), 1e-5), vec3(4.)); tw /= max(tw.x + tw.y + tw.z, 1e-4); vec4 r0 = tri(tw, .17, .4), r1 = tri(tw, .43, 0.), r2 = tri(tw, 1.1, .2), r3 = tri(tw, 3.1, .6); float e = (r3.r - .5) * .55 + (r2.r - .5) * .35; vec3 rk = mix(vec3(.135, .105, .082), vec3(.40, .33, .25), r2.g * .6 + r3.g * .4); rk = mix(rk, vec3(.56, .235, .20), smoothstep(.50, .58, r1.r + e) * .72); rk = mix(rk, vec3(.105, .150, .060), smoothstep(.54, .62, r0.r + e * .9) * .75); rk = mix(rk, vec3(.62, .41, .12), smoothstep(.60, .67, (1. - r0.g * .72) + e * .8) * .75); rk = mix(rk, vec3(.70, .50, .46), smoothstep(.62, .68, r1.g * .72 + e * .7) * .6); rk *= .38 + .62 * r3.g + .42 * r2.g;
        vec3 Nr = normalize(N + vec3(r2.b - .5, 0., r2.a - .5) * 2.4 + vec3(r3.b - .5, 0., r3.a - .5) * 1.9 * near + vec3(n4.b - .5, 0., n4.a - .5) * tiny);
        alb = mix(sand, rk, rock); N = normalize(mix(Ns, Nr, rock)); ao = mix(1., .62 + .5 * n3.g, rock * near); gloss = .03;
        vec3 beach = uLand[0]; sand *= mix(vec3(1.), beach / SAND * 1.12, smoothstep(-9., -1., vW.y));
        if (vW.y > -1.2) { /* dry land: wet strand, dune, turf, bare rock and snow */
          float wetl = smoothstep(.75, .1, vW.y + (n2.r - .5) * .5), up = vW.y + (n2.r - .5) * 1.5 + (n1.r - .5) * 1.6; vec3 dry = beach * (.86 + .10 * rp * near + .30 * (n4.g - .55) * exp(-dist * .2) + .22 * (n1.r - .5)); dry *= 1. + (gr - .55) * .9 * tiny; dry = mix(dry, beach * vec3(.50, .47, .45), wetl);
          float veg = smoothstep(1.05, 1.85, up) * smoothstep(.62, .40, slope); vec3 gn = mix(uLand[2] * .40, uLand[2] * .92, n3.r) * (.5 + .85 * n3.g); gn = mix(gn, beach * .55, smoothstep(.62, .80, n2.g) * .55);
          vec4 k0 = tri(tw, .023, .1), k1 = tri(tw, .087, .5), k2 = tri(tw, .53, .3); float fissure = texture(uNoise, vec2(dot(vW.xz, vec2(.041, .053)) + k0.g * .05, vW.y * .0065)).r; float strata = texture(uNoise, vec2(dot(vW.xz, vec2(.012, .009)), vW.y * .085 + k0.r * .12)).g; vec3 crag = uLand[1] * (.50 + .75 * k1.g + .45 * k2.g) * mix(.72, 1.18, strata) * mix(.50, 1.22, smoothstep(.34, .60, fissure)); crag = mix(crag, uLand[2] * .7, smoothstep(.55, .72, k0.r + N.y * .30) * .6);
          float bare = smoothstep(.20, .36, slope + (n2.r - .5) * .16) * smoothstep(.6, 1.8, vW.y), snow = smoothstep(uLandK.x - 3., uLandK.x + 4., vW.y + (n1.r - .5) * 14.) * smoothstep(.50, .28, slope);
          float k = smoothstep(-1.2, -.3, vW.y); alb = mix(alb, mix(mix(mix(dry, gn, veg), crag, bare), vec3(.88, .91, .95), snow), k); vec3 Nb = normalize(N + vec3(k2.b - .5, k1.a - .5, k2.a - .5) * 1.7 + vec3(k1.b - .5, 0., k1.a - .5) * 1.6), Nv = normalize(mix(Ns, vec3(0., 1., 0.), .0) + vec3(n3.b - .5, 0., n3.a - .5) * 2.4 * veg); N = normalize(mix(N, mix(Nv, Nb, bare), k)); gloss = mix(gloss, .55, wetl * k * (1. - bare)); ao = mix(ao, .72 + .4 * k1.g, bare * k);
        }
        ${GROUND_FRAG} float bs = blobShadow(vW); alb *= mix(.55, 1., bs); ao *= bs;`,
    });
/** Height field sampled exactly as it is drawn, so a 12 cm crab's feet touch the triangles. */
export class Terrain {
  readonly mesh: Mesh; private h: Heights = new Float32Array(N * N); private rk: Heights = new Float32Array(N * N); private h0: Heights; private rk0: Heights; private g = new BufferGeometry(); tex: DataTexture; /** The home reef's own, kept while you are away. */ private readonly home: Bed;
  constructor() {
    const pos = new Float32Array(N * N * 3), idx = new Uint32Array((N - 1) * (N - 1) * 6);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = OX + i * CELL, z = OZ + j * CELL, s = shape(x, z); this.h[k] = s.y; this.rk[k] = s.rock; pos[k * 3] = x; pos[k * 3 + 1] = s.y; pos[k * 3 + 2] = z; }
    this.h0 = this.h.slice(); this.rk0 = this.rk.slice();
    let q = 0; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    const g = this.g; g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N * N * 3), 3)); g.setAttribute('aRock', new BufferAttribute(this.rk, 1)); g.setAttribute('uv', new BufferAttribute(new Float32Array(N * N * 2), 2)); g.setIndex(new BufferAttribute(idx, 1)); this.normals(0, 0, N - 1, N - 1);
    this.tex = heightTex(); G.uHeight.value = this.tex; this.upload(); this.home = { h: this.h, rk: this.rk, g, tex: this.tex };
    this.mesh = new Mesh(g, seabed()); this.mesh.frustumCulled = false;
  }
  /** Dig the biomes and the wonders. Called once, after the reef has been planted on the older ground, so the reef stays exactly where it was. */
  dig() {
    const p = this.g.attributes.position; for (let k = 0; k < N * N; k++) { const x = OX + (k % N) * CELL, z = OZ + Math.floor(k / N) * CELL; const o = { y: this.h0[k], rock: this.rk0[k] }, dug = presence(BIOMES.kelp, x, z) + presence(BIOMES.wreck, x, z) > 0; if (dug) carve(x, z, o); if (!shapeHome(x, z, o) && !dug) continue; this.h0[k] = this.h[k] = o.y; this.rk0[k] = this.rk[k] = o.rock; p.setY(k, o.y); }
    p.needsUpdate = this.g.attributes.aRock.needsUpdate = true; this.normals(0, 0, N - 1, N - 1); this.upload();
  }
  private normals(i0: number, j0: number, i1: number, j1: number) {
    const v = new Vector3(), n = this.g.attributes.normal, at = (a: number, b: number) => this.h[clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { v.set(at(i - 1, j) - at(i + 1, j), CELL * 2, at(i, j - 1) - at(i, j + 1)).normalize(); n.setXYZ(j * N + i, v.x, v.y, v.z); }
    n.needsUpdate = true;
  }
  private upload() { const d = this.tex.image.data as unknown as Uint16Array; for (let k = 0; k < N * N; k++) d[k] = DataUtils.toHalfFloat(this.h[k]); this.tex.needsUpdate = true; }
  /** Raise this country's coast out of the cached seabed. Only the island's footprint is touched. */
  sculpt(c: Country) {
    const p = this.g.attributes.position, r = this.g.attributes.aRock, col = (v: number, o: number) => Math.round((v - o) / CELL), i0 = col(FOOTPRINT.x0, OX), i1 = col(FOOTPRINT.x1, OX), j0 = col(FOOTPRINT.z0, OZ), j1 = col(FOOTPRINT.z1, OZ);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i, s = islandHeight(c, OX + i * CELL, OZ + j * CELL, this.h0[k]); this.h[k] = s ? s.y : this.h0[k]; this.rk[k] = s ? this.rk0[k] * smooth(-3, -7, s.y) : this.rk0[k]; p.setY(k, this.h[k]); }
    p.needsUpdate = r.needsUpdate = true; this.normals(i0 - 1, j0 - 1, i1 + 1, j1 + 1); this.upload();
  }
  /** Work out another region's seabed beside the one in use, a row at a time. */
  *dredge(f: GroundFn): Generator<void, Bed> {
    const h = new Float32Array(N * N), rk = new Float32Array(N * N), pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), tex = heightTex(), d = tex.image.data as unknown as Uint16Array;
    for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const k = j * N + i, x = OX + i * CELL, z = OZ + j * CELL, o = f(x, z); h[k] = o.y; rk[k] = o.rock; pos[k * 3] = x; pos[k * 3 + 1] = o.y; pos[k * 3 + 2] = z; d[k] = DataUtils.toHalfFloat(o.y); } yield; }
    for (let j = 0; j < N; j++) { const up = Math.max(j - 1, 0) * N, dn = Math.min(j + 1, N - 1) * N, at = j * N; for (let i = 0; i < N; i++) { NEAR.set(h[at + Math.max(i - 1, 0)] - h[at + Math.min(i + 1, N - 1)], CELL * 2, h[up + i] - h[dn + i]).normalize().toArray(nor, (at + i) * 3); } if (j % 8 === 7) yield; }
    const g = new BufferGeometry(), H = this.home.g; g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aRock', new BufferAttribute(rk, 1)); g.setAttribute('uv', H.attributes.uv); g.setIndex(H.index); tex.needsUpdate = true; return { h, rk, g, tex };
  }
  /** Put a seabed in place of this one, at once; null is the home reef's. */
  lay(b: Bed | null) { const o = b ?? this.home; this.h = o.h; this.rk = o.rk; this.g = this.mesh.geometry = o.g; this.tex = o.tex; G.uHeight.value = o.tex; }
  /** Give a seabed back. What it shares with the home reef stays. */
  static fill(b: Bed) { b.g.setIndex(null); b.g.deleteAttribute('uv'); b.g.dispose(); b.tex.dispose(); }
  /** Water surface over this ground, with waves shoaling toward the beach. */
  surf(x: number, z: number, t: number) { return waveHeight(x, z, t) * shoal(-this.height(x, z)); }
  slope(x: number, z: number, o: Vector3, e = CELL) { return o.set(this.height(x + e, z) - this.height(x - e, z), 0, this.height(x, z + e) - this.height(x, z - e)).multiplyScalar(0.5 / e); }
  /** Height of the home reef, wherever you are. */ homeHeight(x: number, z: number) { const h = this.h; this.h = this.home.h; const y = this.height(x, z); this.h = h; return y; }
  private cell(x: number, z: number) { if (TIDE.free) { x = OX + ((((x - OX) % SIZE) + SIZE) % SIZE); z = OZ + ((((z - OZ) % SIZE) + SIZE) % SIZE); } const u = clamp((x - OX) / CELL, 0, N - 1.001), v = clamp((z - OZ) / CELL, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v); return { k: j * N + i, fx: u - i, fz: v - j }; }
  height(x: number, z: number) { const { k, fx, fz } = this.cell(x, z), h = this.h, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1]; return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz); }
  rock(x: number, z: number) { const { k, fx, fz } = this.cell(x, z), r = this.rk; return lerp(lerp(r[k], r[k + 1], fx), lerp(r[k + N], r[k + N + 1], fx), fz); }
}
