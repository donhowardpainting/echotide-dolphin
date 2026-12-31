import { AdditiveBlending, BackSide, Color, DoubleSide, FrontSide, NoBlending, NormalBlending, ShaderMaterial, Vector3, Vector4, type IUniform } from 'three';
import { fsQuad, G } from '../core/globals';

/** Shared by everything under the lens. `uBack` is the water behind it, `uRimC` the light from behind, both chosen by the subject. */
export const M = { uT: { value: 0 }, uBack: { value: new Color('#04222c') }, uRimC: { value: new Color('#6cf6ff') }, uCalm: { value: 0 } };

const HEAD = `attribute vec4 aPart; attribute vec3 aCol; uniform float uT, uCalm; varying vec3 vN, vV, vO, vC; varying vec4 vPart; varying vec2 vUv; varying float vH;
float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 wob(vec3 p, float t){ return vec3(sin(p.y * 1.7 + t) + sin(p.z * 2.3 - t * .7), sin(p.z * 1.9 + t * .8) + sin(p.x * 2.1 + t * 1.1), sin(p.x * 1.6 - t * .9) + sin(p.y * 2.4 + t * .6)); }`;
const VERT = (vert: string, world: string) => `${HEAD}
void main(){ float id = float(gl_InstanceID), h = hash(id + 1.); vec3 p = position, n = normal; vPart = aPart; vUv = uv; vH = h; vC = aCol;
#ifdef USE_INSTANCING_COLOR
  vC *= instanceColor;
#endif
  ${vert}
  vO = position; vec4 w = instanceMatrix * vec4(p, 1.); ${world}
  mat3 im = mat3(instanceMatrix); n /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); vN = normalize(normalMatrix * (im * n)); vec4 mv = modelViewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;
const FRAG = `uniform float uT; uniform vec3 uBack, uRimC; uniform sampler2D uNoise; varying vec3 vN, vV, vO, vC; varying vec4 vPart; varying vec2 vUv; varying float vH;
vec3 lit(vec3 alb, vec3 N, vec3 V, float gloss, float sss, float ao){
  vec3 K = normalize(vec3(.45, .75, .62)), B = normalize(vec3(-.7, .35, -.55)); float d = dot(N, K), wrap = max(0., (d + sss) / (1. + sss)), fr = pow(1. - max(0., dot(N, V)), 3.);
  vec3 c = alb * (vec3(1.5, 1.42, 1.28) * mix(wrap * wrap, wrap, .5) + mix(uBack * 1.6 + .10, vec3(.42, .5, .54), N.y * .5 + .5) * ao);
  c += alb * uRimC * max(0., dot(N, B) + .25) * .5 + uRimC * fr * (.16 + .3 * gloss) * ao; vec3 H = normalize(K + V); c += vec3(1., .97, .9) * pow(max(0., dot(N, H)), mix(8., 130., gloss)) * gloss * 1.1; return c; }
/** Things further off sink into the water. */ vec3 deep(vec3 c, float z){ return mix(c, uBack, smoothstep(3.9, 7.4, -z) * .88); }
/** x: distance to the edge of a cell, y: which cell. */ vec2 cells(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8., k = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5); float d = length(g + .5 + (o - .5) * .8 - f); if (d < a) { b = a; a = d; k = o.x; } else if (d < b) b = d; } return vec2(b - a, k); }`;

export interface Stuff { gloss?: number; sss?: number; /** Displace `p` and `n` before the instance places them. `h` is a number of its own for each. */ vert?: string; /** Displace `w` once it is placed. */ world?: string; /** Paint: `alb`, `N`, `gloss`, `sss`, `ao`, `emis`, `alpha`. */ frag?: string; /** See-through: blended, and never hides what is behind it. */ clear?: boolean; /** Light added on top, not laid over. */ glow?: boolean; double?: boolean; back?: boolean; uniforms?: Record<string, IUniform>; head?: string }
const kept = new Map<string, ShaderMaterial>();
/** A material by name. Compiled the first time it is wanted and kept, so coming back is quick. */
export function stuff(key: string, o: Stuff = {}) {
  let m = kept.get(key); if (m) return m; const f = (v: number) => v.toFixed(3);
  m = new ShaderMaterial({
    uniforms: { uT: M.uT, uCalm: M.uCalm, uBack: M.uBack, uRimC: M.uRimC, uNoise: G.uNoise, ...o.uniforms }, vertexShader: (o.head ?? '') + VERT(o.vert ?? '', o.world ?? ''), transparent: !!(o.clear || o.glow), depthWrite: !(o.clear || o.glow), blending: o.glow ? AdditiveBlending : NormalBlending, side: o.back ? BackSide : o.double ? DoubleSide : FrontSide,
    fragmentShader: `${o.head ?? ''}${FRAG} void main(){ vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), V = normalize(-vV), alb = vC, emis = vec3(0.); float gloss = ${f(o.gloss ?? 0.3)}, sss = ${f(o.sss ?? 0.4)}, ao = 1., alpha = 1., fres = 1. - max(0., dot(N, V)); ${o.frag ?? ''}
      ${o.glow ? 'gl_FragColor = vec4(emis * alpha, 1.);' : 'gl_FragColor = vec4(deep(lit(alb, N, V, gloss, sss, ao) + emis, vV.z), alpha);'} }`,
  }); kept.set(key, m); return m;
}

/** Skin of a cell: two layers of fat, thin enough to see through, and never still. Heads of the molecules show as a drifting honeycomb. */
export const FILM = (key: string, o: { swell?: number; dots?: number; fill?: number; back?: boolean; /** How much of it shows. */ show?: number } = {}) => stuff(`film-${key}`, {
  clear: true, back: o.back, gloss: 0.7, sss: 0.8,
  vert: `vec3 q = p * 1.6 + h * 40.; float t = uT * .8; vec3 k = wob(q, t); float amp = ${(o.swell ?? 0.03).toFixed(3)} * (1. - uCalm * .7); p += n * amp * (k.x * .4 + k.y * .4 + .5 * sin(uT * 1.3 + h * 6.)); n = normalize(n - amp * 1.4 * vec3(cos(q.x * 2.1 + t), cos(q.y * 1.7 + t), cos(q.z * 1.9 + t)));`,
  frag: `vec3 a = abs(normalize(vO)); vec2 u = (a.x > a.y && a.x > a.z ? vO.yz : a.y > a.z ? vO.xz : vO.xy) * ${(o.dots ?? 34).toFixed(1)} + vec2(sin(uT * .13 + vO.z * 2.), uT * .05); vec2 r = vec2(1., 1.732), q = mod(u, r) - r * .5, s = mod(u - r * .5, r) - r * .5; float d = min(length(q), length(s)), head = smoothstep(.44, .26, d); float edge = pow(fres, 2.2);
    alb = mix(vC, vec3(1., .97, .92), head * .35 + edge * .25); emis = vC * edge * .42 + uRimC * edge * edge * .3; alpha = ${(o.fill ?? 0.1).toFixed(3)} + head * .10 * (.25 + fres) + edge * .66;${o.back ? ' alpha *= .55;' : ''}${o.show ? ` alpha *= ${o.show.toFixed(2)}; emis *= ${o.show.toFixed(2)};` : ''}`,
});

/** Round points of light that always face you: motes, electrons, bubbles too small to have a shape. Their size is the scale of the instance. */
export const SPARK = (key: string, world = '', frag = '') => { let m = kept.get(`spark-${key}`); if (m) return m; m = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uT: M.uT, uCalm: M.uCalm, uRimC: M.uRimC },
  vertexShader: `uniform float uT, uCalm; varying vec2 vQ; varying vec3 vC; varying float vA; float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
    void main(){ float id = float(gl_InstanceID), h = hash(id + 1.), k = 1.; vec4 w = instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[0].xyz); vA = 1.; vC = vec3(1.);
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #endif
      ${world} vec4 mv = modelViewMatrix * w; mv.xy += position.xy * s * k * length(modelMatrix[0].xyz); vQ = position.xy; vA *= smoothstep(.25, .9, -mv.z); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 uRimC; varying vec2 vQ; varying vec3 vC; varying float vA; void main(){ float d = length(vQ), a = exp(-d * d * 5.) - .0067; if (d > 1.) discard; vec3 c = vC; ${frag} gl_FragColor = vec4(c * a * vA, 1.); }` }); kept.set(`spark-${key}`, m); return m; };

export type Cloud = { uA: IUniform<Vector4>; uMix: IUniform<number>; uPos: IUniform<Color>; uNeg: IUniform<Color>; uEye: IUniform<Vector3>; uSteps: IUniform<number> };
/** Where an electron is likely to be, added up along each line of sight. uA: shape now, shape next, radius now, radius next. The two colours are the two signs of the wave. */
export function orbital(u: Cloud) {
  return new ShaderMaterial({ uniforms: { ...u, uT: M.uT, uCalm: M.uCalm }, transparent: true, depthWrite: false, depthTest: false, side: BackSide, blending: AdditiveBlending,
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vP; uniform vec4 uA; uniform float uMix, uT, uSteps, uCalm; uniform vec3 uPos, uNeg, uEye;
      float ang(float c, vec3 d){ return c < .5 ? .56 : c < 1.5 ? d.x : c < 2.5 ? d.y : c < 3.5 ? d.z : c < 4.5 ? 2. * d.x * d.y : c < 5.5 ? (3. * d.y * d.y - 1.) * .55 : c < 6.5 ? 2. * d.x * d.z : .58; }
      vec2 psi(float c, float r0, vec3 p){ float r = length(p), s = ang(c, p / max(r, 1e-3)), x = (r - r0) / min(r0 * .42, (1.26 - r0) * .5); float g = exp(-x * x) + (c < .5 ? .35 * exp(-r * r / (r0 * r0 * .035)) : 0.); return vec2(s * s * g * min(1., .5 / r0), s); }
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      void main(){ vec3 d = normalize(vP - uEye); float b = dot(uEye, d), R = 1.3, q = b * b - dot(uEye, uEye) + R * R; if (q <= 0.) discard; q = sqrt(q); float t0 = max(0., -b - q), t1 = -b + q, dt = (t1 - t0) / uSteps, t = t0 + dt * hash(vec3(gl_FragCoord.xy, 1.)); vec3 c = vec3(0.);
        for (float i = 0.; i < uSteps; i++) { vec3 p = uEye + d * t; vec2 a = psi(uA.x, uA.z, p), e = psi(uA.y, uA.w, p); float k = mix(a.x, e.x, uMix), s = mix(a.y, e.y, uMix); vec3 w = p * 9.; float sh = .72 + .4 * (1. - uCalm) * sin(w.x + uT * 1.9 + sin(w.y * 1.3 - uT * 1.3)) * sin(w.z + sin(w.x * .8 + uT)); c += (s > 0. ? uPos : uNeg) * k * sh * dt; t += dt; }
        gl_FragColor = vec4(c * 2.4, 1.); }` });
}

/** The water behind everything: dark at the edges, with a slow drift of light. */
export const backdrop = () => { const m = fsQuad({ uniforms: { uT: M.uT, uBack: M.uBack, uRimC: M.uRimC, uNoise: G.uNoise, uAt: { value: new Vector3(0.5, 0.5, 1) } }, blending: NoBlending, fragmentShader: `varying vec2 vUv; uniform float uT; uniform vec3 uBack, uRimC, uAt; uniform sampler2D uNoise; void main(){ vec2 p = (vUv - uAt.xy) * vec2(uAt.z, 1.); float d = length(p), n = texture(uNoise, p * .32 + vec2(uT * .004, uT * .002)).r, k = texture(uNoise, p * .7 - uT * .003 + n * .2).g; vec3 c = uBack * (1.5 - smoothstep(0., 1.1, d) * 1.05) + uRimC * .055 * exp(-d * d * 4.) + uRimC * .035 * smoothstep(.5, .9, n * .7 + k * .4) * exp(-d); gl_FragColor = vec4(c, 1.); }` }); m.renderOrder = -10; return m; };
/** Lays the level above over the one below, opening from the middle outward. */
export const overlay = () => fsQuad({ uniforms: { t: { value: null }, uK: { value: 1 }, uAt: { value: new Vector3(0.5, 0.5, 1) } }, transparent: true, blending: NormalBlending, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform float uK; uniform vec3 uAt; void main(){ float d = length((vUv - uAt.xy) * vec2(uAt.z, 1.)); float a = uK * smoothstep(1. - uK * 1.5, 1.45 - uK * 1.1, d + uK * .35); gl_FragColor = vec4(max(texture(t, vUv).rgb, 0.), clamp(a, 0., 1.)); }` });
