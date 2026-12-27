import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three';
import { clamp, fbm2, lerp, noise2, smooth } from '../core/math';
import { seaMaterial } from '../core/materials';

export const REEF_R = 118; export const REEF_C = { x: 14, z: -22 };
/** Where the sunlit plateau breaks into the canyon. */
export const edgeX = (z: number) => 34 + 9 * Math.sin(z * 0.034) + 4 * Math.sin(z * 0.09 + 1);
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

const N = 384, SIZE = 480, CELL = SIZE / (N - 1), OX = -240 + 10, OZ = -240 - 40;
/** Height field sampled exactly as it is drawn, so a 12 cm crab's feet touch the triangles. */
export class Terrain {
  readonly mesh: Mesh; private h = new Float32Array(N * N); private rk = new Float32Array(N * N);
  constructor() {
    const pos = new Float32Array(N * N * 3), rock = new Float32Array(N * N), nor = new Float32Array(N * N * 3), idx = new Uint32Array((N - 1) * (N - 1) * 6);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = OX + i * CELL, z = OZ + j * CELL, s = shape(x, z); this.h[k] = s.y; this.rk[k] = s.rock; pos[k * 3] = x; pos[k * 3 + 1] = s.y; pos[k * 3 + 2] = z; rock[k] = s.rock; }
    let q = 0; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    const v = new Vector3(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, at = (a: number, b: number) => this.h[clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)]; v.set(at(i - 1, j) - at(i + 1, j), CELL * 2, at(i, j - 1) - at(i, j + 1)).normalize(); v.toArray(nor, k * 3); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aRock', new BufferAttribute(rock, 1)); g.setAttribute('uv', new BufferAttribute(new Float32Array(N * N * 2), 2)); g.setIndex(new BufferAttribute(idx, 1));
    this.mesh = new Mesh(g, seaMaterial({
      vhead: 'attribute float aRock; varying float vRock;', local: 'vRock = aRock;', fhead: `varying float vRock; vec4 tri(vec3 w, float k, float o){ return texture(uNoise, vW.xz * k + o) * w.y + texture(uNoise, vW.zy * k + o) * w.x + texture(uNoise, vW.xy * k + o) * w.z; }`,
      frag: `vec2 q = vW.xz; float dist = distance(vW, cameraPosition); vec4 n1 = texture(uNoise, q * .043), n2 = texture(uNoise, q * .21), n3 = texture(uNoise, q * 1.3), n4 = texture(uNoise, q * 5.7);
        float slope = 1. - N.y; float rock = smoothstep(.30, .62, vRock + (n2.r - .5) * .8 + slope * .7);
        /* sand: wind-row ripples, then fine ripples and grains once you are small enough to see them */
        float warp = (n1.r - .5) * 9. + (n2.r - .5) * 1.4; float ph = dot(q, vec2(.62, .78)) * 11. + warp * 1.6; float rp = sin(ph); float c1 = cos(ph); float near = exp(-dist * .05), tiny = exp(-dist * .55);
        float ph2 = dot(q, vec2(.80, -.60)) * 74. + warp * 5.; vec3 Ns = normalize(N + vec3(.62, 0., .78) * -c1 * .30 * near * (1. - rock) + vec3(.80, 0., -.60) * -cos(ph2) * .16 * tiny + vec3(n3.b - .5, 0., n3.a - .5) * .55 * near + vec3(n4.b - .5, 0., n4.a - .5) * .9 * tiny);
        vec3 sand = SAND * vec3(1., .945, .88) * (.62 + .10 * rp * near + .16 * (n1.r - .5) + .34 * (n4.g - .55) * exp(-dist * .2)); sand = mix(sand, SAND * vec3(.55, .46, .36), smoothstep(.60, .82, n2.g) * .30);
        float gr = texture(uNoise, q * 23.).g; sand *= 1. + (gr - .55) * .75 * tiny;
        /* living rock: coralline pinks, ochres and turf over limestone */
        vec3 tw = pow(abs(N), vec3(4.)); tw /= tw.x + tw.y + tw.z; vec4 r0 = tri(tw, .17, .4), r1 = tri(tw, .43, 0.), r2 = tri(tw, 1.1, .2), r3 = tri(tw, 3.1, .6); float e = (r3.r - .5) * .55 + (r2.r - .5) * .35; vec3 rk = mix(vec3(.135, .105, .082), vec3(.40, .33, .25), r2.g * .6 + r3.g * .4); rk = mix(rk, vec3(.56, .235, .20), smoothstep(.50, .58, r1.r + e) * .72); rk = mix(rk, vec3(.105, .150, .060), smoothstep(.54, .62, r0.r + e * .9) * .75); rk = mix(rk, vec3(.62, .41, .12), smoothstep(.60, .67, (1. - r0.g * .72) + e * .8) * .75); rk = mix(rk, vec3(.70, .50, .46), smoothstep(.62, .68, r1.g * .72 + e * .7) * .6); rk *= .38 + .62 * r3.g + .42 * r2.g;
        vec3 Nr = normalize(N + vec3(r2.b - .5, 0., r2.a - .5) * 2.4 + vec3(r3.b - .5, 0., r3.a - .5) * 1.9 * near + vec3(n4.b - .5, 0., n4.a - .5) * tiny);
        alb = mix(sand, rk, rock); N = normalize(mix(Ns, Nr, rock)); ao = mix(1., .62 + .5 * n3.g, rock * near); gloss = .03;
        if (vW.y > -.4) { float veg = smoothstep(2.6, 4.2, vW.y + (n2.r - .5) * 3.); vec3 gn = mix(vec3(.055, .13, .030), vec3(.17, .27, .06), n3.r); alb = mix(mix(SAND * .92, SAND * vec3(.55, .5, .42), smoothstep(.55, .1, vW.y)), gn * (.5 + n3.g), veg); alb = mix(alb, vec3(.34, .31, .27) * (.6 + .6 * n3.g), smoothstep(.45, .65, slope)); N = normalize(N + vec3(n3.b - .5, 0., n3.a - .5) * 3. * veg); }
        float bs = blobShadow(vW); alb *= mix(.55, 1., bs); ao *= bs;`,
    })); this.mesh.frustumCulled = false;
  }
  private cell(x: number, z: number) { const u = clamp((x - OX) / CELL, 0, N - 1.001), v = clamp((z - OZ) / CELL, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v); return { k: j * N + i, fx: u - i, fz: v - j }; }
  height(x: number, z: number) { const { k, fx, fz } = this.cell(x, z), h = this.h, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1]; return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz); }
  rock(x: number, z: number) { const { k, fx, fz } = this.cell(x, z), r = this.rk; return lerp(lerp(r[k], r[k + 1], fx), lerp(r[k + N], r[k + N + 1], fx), fz); }
}
