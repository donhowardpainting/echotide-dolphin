import { AdditiveBlending, DoubleSide, FrontSide, NormalBlending, ShaderMaterial, type IUniform, type Side } from 'three';
import { G } from './globals';
import { GLSL_SEA_PALETTE } from './palette';
import { GROUND_GLSL } from '../worlds/grid';
import sea from '../shaders/sea.glsl?raw';

export const SEA = GLSL_SEA_PALETTE + GROUND_GLSL + sea;
export const seaUniforms = (extra: Record<string, IUniform> = {}) => ({ uTime: G.uTime, uEnergy: G.uEnergy, uSun: G.uSun, uSunW: G.uSunW, uNoise: G.uNoise, uCaustic: G.uCaustic, uShadow: G.uShadow, uShadowM: G.uShadowM, uPulse: G.uPulse, uPulseC: G.uPulseC, uBlob: G.uBlob, uWater: G.uWater, uAbsorb: G.uAbsorb, uSky: G.uSky, uCloud: G.uCloud, uLand: G.uLand, uLandK: G.uLandK, uHeight: G.uHeight, uMood: G.uMood, uLens: G.uLens, uWild: G.uWild, uSonar: G.uSonar, uSonarK: G.uSonarK, uSwell: G.uSwell, uFx: G.uFx, ...extra });

export interface SeaMat {
  /** GLSL before main() in each stage. */ vhead?: string; fhead?: string;
  /** Edits `p`, `n` in object space / `w` in world space. */ local?: string; world?: string;
  /** Edits alb, N, gloss, sss, ao, emis, alpha. In scope: vW, vO (object position), vUv, vPart, vTint, V. */ frag?: string;
  uniforms?: Record<string, IUniform>; side?: Side; transparent?: boolean; additive?: boolean; noShadow?: boolean; /** An animal: snow only dusts it, and its own lights are fainter. */ coat?: boolean; noFog?: boolean; /** GLSL expression over `c` and `vW` that replaces the sea's own fog. */ fog?: string;
}

/** One light model for every solid thing in the sea; each species only describes its shape and skin. */
export function seaMaterial(o: SeaMat) {
  return new ShaderMaterial({
    uniforms: seaUniforms(o.uniforms), side: o.side ?? FrontSide, transparent: !!o.transparent, depthWrite: !o.transparent, blending: o.additive ? AdditiveBlending : NormalBlending, defines: { ...(o.noShadow ? { NO_SHADOW: '' } : {}), ...(o.coat ? { COAT: '.16', SKIN: '' } : {}) },
    vertexShader: `uniform float uTime, uLens; varying vec3 vW, vN, vO, vTint; varying vec2 vUv; varying vec4 vPart;
#ifdef HAS_PART
attribute vec4 aPart;
#else
const vec4 aPart = vec4(0.);
#endif
${o.vhead ?? ''}
void main(){ vec3 p = position, n = normal; vUv = uv; vO = position; vPart = aPart; vTint = vec3(1.);
#ifdef USE_INSTANCING_COLOR
  vTint = instanceColor.rgb;
#endif
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  { ${o.local ?? ''} }
  vec4 w = M * vec4(p, 1.); vN = mat3(M) * n; vN /= max(length(vN), 1e-5);
  { ${o.world ?? ''} }
  vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${SEA} uniform float uLens; varying vec3 vW, vN, vO, vTint; varying vec2 vUv; varying vec4 vPart;
${o.fhead ?? ''}
void main(){ vec3 N = vN / max(length(vN), 1e-5), V = normalize(cameraPosition - vW); ${(o.side ?? FrontSide) === DoubleSide ? 'if (!gl_FrontFacing) N = -N;' : ''}
  vec3 alb = vec3(.5), emis = vec3(0.); float gloss = .15, sss = 0., ao = 1., alpha = 1.;
  { ${o.frag ?? ''} }
  float sh = shadowAt(vW, N); vec3 c = light(alb, N, V, vW, gloss, sss, sh, ao) + emis;
  gl_FragColor = vec4(${o.fog ?? (o.noFog ? 'c' : 'submerge(c, vW)')}, alpha); }`,
  });
}
export const usePart = (m: ShaderMaterial) => { m.defines.HAS_PART = ''; return m; };
export { DoubleSide };
