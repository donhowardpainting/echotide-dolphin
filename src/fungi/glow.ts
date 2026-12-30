import { Color, DataTexture, DoubleSide, FrontSide, LinearFilter, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector3, Vector4, type IUniform, type Side } from 'three';
import { G } from '../core/globals';

/** Metres across the map of coloured light, and texels. */ export const POOL = 26, POOLS = 96;
const pools = new DataTexture(new Uint8Array(POOLS * POOLS * 4), POOLS, POOLS, RGBAFormat, UnsignedByteType); pools.minFilter = pools.magFilter = LinearFilter;
/** Light in the Hollow comes from what grows there. It is added up once, seen from above, and read back by everything it falls on. */
export const HOLLOW_LIGHT = {
  uT: { value: 0 }, uPools: { value: pools }, /** The light you carry: where, and how bright. */ uMe: { value: new Vector4(0, 1, 0, 1) }, /** Nodes going off. */ uFlare: { value: Array.from({ length: 6 }, () => new Vector4(0, 0, 0, 0)) }, uFlareC: { value: Array.from({ length: 6 }, () => new Vector3(0.4, 1, 0.9)) }, uDay: { value: 0 }, uNoise: G.uNoise, uSun: G.uSun,
} satisfies Record<string, IUniform>;
/** The same mushrooms up in the sunshine. */
export const DAY_LIGHT = { ...HOLLOW_LIGHT, uDay: { value: 1 } };

const SHARED = `uniform float uT, uDay; uniform sampler2D uNoise, uPools; uniform vec4 uMe, uFlare[6]; uniform vec3 uFlareC[6], uSun;
vec3 air(vec3 d){ return mix(vec3(.004, .017, .022), mix(vec3(.010, .034, .052), vec3(.034, .018, .066), smoothstep(.05, .85, d.y)), smoothstep(-.35, .3, d.y)); }
vec3 haze(vec3 c, vec3 w){ if (uDay > .5) return c; vec3 d = w - cameraPosition; float l = max(length(d), 1e-3); return mix(c, air(d / l), 1. - exp(-l * .075)); }
vec3 lit(vec3 alb, vec3 N, vec3 V, vec3 w, float ao, float sss){
  if (uDay > .5) { float s = max(dot(N, uSun), 0.); return alb * (mix(vec3(.16, .17, .12), vec3(.42, .55, .70), N.y * .5 + .5) * ao + vec3(1.35, 1.24, 1.02) * (s + sss * .22)); }
  vec4 m = texture2D(uPools, w.xz / ${POOL.toFixed(1)} + .5); vec3 o = mix(vec3(.016, .042, .046), vec3(.062, .064, .125), N.y * .5 + .5) * ao; o += m.rgb * 1.7 * exp(-max(w.y - .5, 0.) * .36) * (.50 + .30 * abs(N.y) + .5 * sss) * ao;
  o += vec3(.060, .075, .150) * max(dot(N, vec3(.24, .93, .28)), 0.); vec3 L = uMe.xyz - w; float d = dot(L, L); o += vec3(.95, .90, .72) * uMe.w * (.25 + .75 * max(dot(N, L / sqrt(d + 1e-4)), 0.)) * .30 / (1. + d * 3.2);
  for (int i = 0; i < 6; i++) { if (uFlare[i].w <= .004) continue; vec3 F = uFlare[i].xyz - w; float e = dot(F, F); o += uFlareC[i] * uFlare[i].w * (.35 + .65 * max(dot(N, F / sqrt(e + 1e-4)), 0.)) / (1. + e * 1.3); }
  float rim = pow(clamp(1. - abs(dot(N, V)), 1e-4, 1.), 3.2); return alb * o + rim * (m.rgb * .30 + vec3(.012, .022, .040)) * ao; }
`;
export const GLSL = SHARED;

/** Which way a cap is dressed. */ export const PLAIN = 0, WARTS = 1, ZONES = 2, BARK = 3, LACE = 4, GLASS = 5, FLECKS = 6;
export interface Coat { cap: string; edge: string; stem: string; gill: string; spot: string; /** The colour it glows, and how strongly: cap, gills, stem, extras. */ glow: string; k: [number, number, number, number]; pattern: number; gills: number }
const v3 = (h: string) => { const c = new Color(h); return new Vector3(c.r, c.g, c.b); };
/** Every mushroom there is. One program, however many kinds: only the numbers differ. */
export function mushroomMaterial(o: Coat, light: typeof HOLLOW_LIGHT) {
  return new ShaderMaterial({ side: DoubleSide, uniforms: { ...light, uCap: { value: v3(o.cap) }, uEdge: { value: v3(o.edge) }, uStem: { value: v3(o.stem) }, uGill: { value: v3(o.gill) }, uSpot: { value: v3(o.spot) }, uGlow: { value: v3(o.glow) }, uK: { value: new Vector4(...o.k) }, uPat: { value: o.pattern }, uGills: { value: o.gills } },
    vertexShader: `uniform float uT; attribute vec4 aPart, iFx; varying vec3 vW, vN, vO; varying vec2 vUv; varying vec4 vPart, vFx;
void main(){ vec3 p = position; vUv = uv; vO = position; vPart = aPart; float q = uT - iFx.y, on = step(0., q), hit = on * exp(-min(q, 9.) * 3.4) * sin(q * 21.), h = clamp(p.y, 0., 1.4);
  p.y *= 1. - .20 * hit * smoothstep(0., .5, h); p.xz *= 1. + .11 * hit * smoothstep(.2, .8, h); p.x += sin(uT * .8 + iFx.x) * .014 * h * h; p.z += cos(uT * .63 + iFx.x * 1.7) * .012 * h * h;
  vFx = vec4(iFx.x, on * exp(-min(q, 20.) * 1.25), iFx.z, iFx.w); mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(p, 1.); vN = mat3(M) * normal; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${SHARED} uniform vec3 uCap, uEdge, uStem, uGill, uSpot, uGlow; uniform vec4 uK; uniform int uPat; uniform float uGills; varying vec3 vW, vN, vO; varying vec2 vUv; varying vec4 vPart, vFx;
void main(){ vec3 N = vN / max(length(vN), 1e-6), V = normalize(cameraPosition - vW); if (!gl_FrontFacing) N = -N; float part = vPart.x, t = vPart.y, a = atan(vO.z, vO.x), ao = 1., k = 0., sss = .3; vec3 alb = uStem;
  vec4 n = texture2D(uNoise, vO.xz * .9 + vO.y * .37 + vFx.x), f = texture2D(uNoise, vec2(a * .8, vO.y * .42) + vFx.x);
  if (part < .5) { alb = uStem * (.66 + .62 * f.g); ao = mix(.45, 1., smoothstep(0., .4, vO.y)); k = uK.z * (.35 + .9 * f.r) * smoothstep(1.05, .0, t);
    if (uPat == ${BARK}) { vec4 b = texture2D(uNoise, vec2(vUv.x * 3., vO.y * 2.1)), c = texture2D(uNoise, vec2(vUv.x * 7., vO.y * .8 + .3)); float cr = smoothstep(.36, .56, b.g * .6 + c.r * .5); alb = mix(uStem * .34, uStem * 1.3, cr); alb = mix(alb, uCap, smoothstep(.54, .72, n.r) * .55); N = normalize(N + vec3(b.b - .5, 0., c.a - .5) * 1.5); k = uK.z * smoothstep(.44, .34, b.g * .6 + c.r * .5) * smoothstep(1., .15, vO.y); ao = .6 + .4 * cr; sss = .35; alb *= 1. + .5 * smoothstep(1.5, 6., vW.y); } }
  else if (part < 1.5) { alb = mix(uCap, uEdge, smoothstep(.35, 1., t + (n.r - .5) * .35)) * (.80 + .42 * n.g); k = uK.x * (.45 + .55 * t); sss = .55;
    if (uPat == ${WARTS}) { vec2 g = vO.xz * 9.5, id = floor(g), q = fract(g) - .5, j = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5); float d = length(q - (j - .5) * .5) + (n.r - .5) * .25, w = smoothstep(.16 + .18 * j.x, .10 + .16 * j.x, d) * step(.22, j.y); alb = mix(alb, uSpot, w); k += uK.w * w; }
    else if (uPat == ${ZONES}) { float z = t * 6.5 + n.r * 1.6, b = fract(z), s = floor(z); vec3 c = mix(uCap, uStem, fract(s * .37)); alb = mix(c, uSpot, smoothstep(.86, 1., t)) * (.55 + .7 * smoothstep(.0, .5, b)); alb *= .8 + .4 * n.g; k = uK.x * smoothstep(.88, 1., t); }
    else if (uPat == ${GLASS}) { float st = pow(abs(sin(a * uGills * .5)), 3.); alb = mix(uCap, uEdge, t) * (.75 + .5 * st); k = uK.x * (.45 + .55 * t) * (.6 + .6 * st); sss = 1.2; }
    else if (uPat == ${FLECKS}) alb = mix(alb, uSpot, smoothstep(.56, .70, texture2D(uNoise, vO.xz * 3.1 + vO.y).g) * .75); N = normalize(N + vec3(n.b - .5, 0., n.a - .5) * .5); }
  else if (part < 2.5) { float far = smoothstep(26., 5., length(cameraPosition - vW) * uGills / 30.), g = mix(.55, abs(sin(a * uGills * .5)), far); alb = uGill * (.42 + .72 * g); ao = .55 + .45 * g; k = uK.y * (.30 + .85 * g) * (.55 + .45 * smoothstep(0., .8, t)); sss = .6; }
  else if (part < 3.5) { alb = uSpot; k = uK.w * .6; sss = .8; if (uPat == ${LACE}) { vec2 g = vec2(vUv.x * 26., t * 9.); g.x += .5 * mod(floor(g.y), 2.); vec2 q = abs(fract(g) - .5); if (length(q) < .37) discard; k = uK.w * (.5 + .5 * t); } }
  else { alb = uSpot * (.7 + .5 * n.g); k = uK.w; }
  alb *= .86 + .28 * vFx.w; vec3 c = lit(alb, N, V, vW, ao, sss) + uGlow * k * vFx.z * (.80 + .20 * sin(uT * 1.1 + vFx.x)) * (1. + 1.6 * vFx.y) * (uDay > .5 ? .8 : 1.) + (uGlow * .7 + alb * .5) * vFx.y * .40;
  gl_FragColor = vec4(haze(c, vW), 1.); }` });
}
/** Ground, rock, logs and roots. `frag` may set alb, N, ao, sss and emis; in scope are vW, vO, vUv, vPart and V. */
export function earthMaterial(frag: string, o: { uniforms?: Record<string, IUniform>; side?: Side; vert?: string; head?: string; alpha?: boolean } = {}, light = HOLLOW_LIGHT) {
  return new ShaderMaterial({ side: o.side ?? FrontSide, uniforms: { ...light, ...o.uniforms },
    vertexShader: `uniform float uT; attribute vec4 aPart; varying vec3 vW, vN, vO; varying vec2 vUv; varying vec4 vPart; ${o.head ?? ''}
void main(){ vec3 p = position, n = normal; vUv = uv; vO = position; vPart = aPart; mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  { ${o.vert ?? ''} } vec4 w = M * vec4(p, 1.); vN = mat3(M) * n; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${SHARED} varying vec3 vW, vN, vO; varying vec2 vUv; varying vec4 vPart; ${o.head ?? ''}
void main(){ vec3 N = vN / max(length(vN), 1e-6), V = normalize(cameraPosition - vW), alb = vec3(.2), emis = vec3(0.); ${o.side === DoubleSide ? 'if (!gl_FrontFacing) N = -N;' : ''} float ao = 1., sss = 0.; { ${frag} } gl_FragColor = vec4(haze(lit(alb, N, V, vW, ao, sss) + emis, vW), 1.); }` });
}
/** Add up the light on the floor. Each source is a place, how far it carries, and a colour. */
export function bakePools(from: { x: number; z: number; r: number; c: Color }[]) {
  const D = pools.image.data as Uint8Array, F = new Float32Array(POOLS * POOLS * 3), k = POOLS / POOL; for (const s of from) { const cx = (s.x + POOL / 2) * k - 0.5, cz = (s.z + POOL / 2) * k - 0.5, r = s.r * k; for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(POOLS - 1, cz + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(POOLS - 1, cx + r); i++) { const d = Math.hypot(i - cx, j - cz) / r; if (d >= 1) continue; const w = (1 - d * d) ** 2, p = (j * POOLS + i) * 3; F[p] += s.c.r * w; F[p + 1] += s.c.g * w; F[p + 2] += s.c.b * w; } }
  for (let i = 0; i < POOLS * POOLS; i++) { for (let c = 0; c < 3; c++) { const v = F[i * 3 + c]; D[i * 4 + c] = Math.round(255 * (v / (v + 0.9))); } D[i * 4 + 3] = 255; } pools.needsUpdate = true;
}
