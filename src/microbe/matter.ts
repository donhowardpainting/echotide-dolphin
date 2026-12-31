import { AdditiveBlending, BackSide, Color, DoubleSide, FrontSide, NormalBlending, ShaderMaterial, Vector4, type IUniform } from 'three';
import { G } from '../core/globals';

/** Shared by everything inside an animal. `uMe` is where you are and how brightly you shine, `uPulse` the front of your last glow. */
export const IN = { uT: { value: 0 }, uBeat: { value: 0 }, uMe: { value: new Vector4(0, 0, 0, 1) }, uMeC: { value: new Color('#5dffc8') }, uPulse: { value: new Vector4(0, 0, 0, -1) }, uPulseK: { value: 0 }, uFog: { value: new Color('#2a0612') }, uFogD: { value: 0.03 }, uRim: { value: new Color('#ff8a9a') }, uCalm: { value: 0 } };

const LIGHT = `uniform float uT, uBeat, uPulseK, uFogD, uCalm; uniform vec4 uMe, uPulse; uniform vec3 uMeC, uFog, uRim;
vec3 wet(vec3 alb, vec3 N, vec3 V, vec3 P, float gloss, float sss){
  float up = N.y * .5 + .5, nv = max(0., dot(N, V)), fr = pow(1. - nv, 2.6), d = dot(N, normalize(vec3(.35, .8, .45))) * .5 + .5; vec3 c = alb * (.20 + .62 * d * d + .12 * up);
  vec3 L = uMe.xyz - P; float dl = length(L), a = uMe.w / (1. + dl * dl * .055); L /= max(dl, .01); c += (alb * .8 + .03) * uMeC * a * (sss + (1. - sss) * max(0., dot(N, L)));
  c += uRim * alb * fr * .9 + uRim * fr * .10; c += vec3(1., .95, .92) * pow(max(0., dot(N, normalize(V + vec3(.3, .75, .4)))), mix(10., 90., gloss)) * gloss * .7; c += uMeC * pow(max(0., dot(N, normalize(V + L))), 24.) * a * gloss * .8; return c; }
/** The light of a glow as it goes by, and what it leaves behind for a moment. */ vec3 pulse(vec3 alb, vec3 P){ if (uPulseK <= 0.) return vec3(0.); float q = distance(P, uPulse.xyz), k = (q - uPulse.w) * .55; return uMeC * uPulseK * (exp(-k * k) * (.35 + alb) + step(q, uPulse.w) * alb * .55); }
vec3 deep(vec3 c, float z){ float f = 1. - exp(-pow(max(z, 0.) * uFogD, 1.5)); return mix(c, uFog, f); }`;

export interface Matter { /** Attributes of its own. */ attr?: string; /** Move `p` (and `n`) before it is placed. `h` is a number of its own for each instance. */ vert?: string; head?: string; /** Paint: `alb`, `N`, `gloss`, `sss`, `emis`, `alpha`. */ frag?: string; clear?: boolean; glow?: boolean; side?: 'back' | 'both'; uniforms?: Record<string, IUniform>; defines?: Record<string, string> }
/** Something wet and alive. Used for single meshes and for instanced ones alike. */
export function matter(o: Matter = {}) {
  const head = `varying vec3 vP, vN, vO, vC; varying vec2 vUv; varying float vZ, vH; ${o.head ?? ''}`, see = o.clear || o.glow;
  return new ShaderMaterial({ defines: o.defines ?? {}, uniforms: { ...IN, uNoise: G.uNoise, ...o.uniforms }, transparent: !!see, depthWrite: !see, blending: o.glow ? AdditiveBlending : NormalBlending, side: o.side === 'back' ? BackSide : o.side === 'both' ? DoubleSide : FrontSide,
    vertexShader: `${o.attr ?? ''} ${head} uniform float uT, uBeat, uCalm; float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      void main(){ vec3 p = position, n = normal; vUv = uv; vO = position; vC = vec3(1.); float h = 0.; mat4 M = modelMatrix;
      #ifdef USE_INSTANCING
        h = hash(float(gl_InstanceID) + 1.); M = modelMatrix * instanceMatrix;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #endif
        vH = h; ${o.vert ?? ''} vec4 w = M * vec4(p, 1.); mat3 m = mat3(M); n /= vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])); vN = normalize(m * n); vP = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${head} uniform sampler2D uNoise; ${LIGHT}
      void main(){ vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), V = normalize(cameraPosition - vP), alb = vC, emis = vec3(0.); float gloss = .4, sss = .5, alpha = 1., fres = 1. - max(0., dot(N, V)); ${o.frag ?? ''}
      ${o.glow ? 'float f = exp(-pow(max(vZ, 0.) * uFogD, 1.5)); gl_FragColor = vec4(emis * alpha * f, 1.);' : 'gl_FragColor = vec4(deep(wet(alb, N, V, vP, gloss, sss) + pulse(alb, vP) + emis, vZ), alpha);'} }` });
}
/** A membrane that never keeps still. */ export const WOBBLE = (amp: number, k = 2.2) => `{ float t = uT * 1.7 + h * 40., A = ${amp.toFixed(3)} * (1. - .6 * uCalm); vec3 q = position * ${k.toFixed(2)}; float w = sin(q.x * 1.7 + t) + sin(q.y * 2.1 - t * .8) + sin(q.z * 1.9 + t * 1.2); p += n * w * A; n = normalize(n - A * ${k.toFixed(2)} * vec3(cos(q.x * 1.7 + t) * 1.7, cos(q.y * 2.1 - t * .8) * 2.1, cos(q.z * 1.9 + t * 1.2) * 1.9)); }`;
