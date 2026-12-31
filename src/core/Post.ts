import { AdditiveBlending, Color, DepthTexture, HalfFloatType, Matrix4, NoBlending, Scene, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from 'three';
import { flatCam, fsQuad, G } from './globals';
import { SEA, seaUniforms } from './materials';
import { GLSL_PALETTE, PAL } from './palette';
import joint from '../shaders/joint.glsl?raw';
import shaft from '../shaders/shaft.glsl?raw';
import finalSrc from '../shaders/final.glsl?raw';
import type { WorldId } from './forms';

export interface Lens { on: boolean; cx: number; cy: number; p: number; inner: WorldId }
export interface Grade { exposure: number; bloom: number; wet: number; rush: number; /** Which Photo Mode look to lay over it; see final.glsl. */ look?: number; /** How strongly it is graded, and whether the lens is under water. */ film?: number; under?: number }
const RIM: Record<WorldId, Color> = { star: new Color(PAL.SOLAR), planet: new Color(PAL.SOLAR).multiplyScalar(1.3), ocean: new Color(PAL.FOAM), micro: new Color(PAL.BIO), atom: new Color(PAL.SOLAR), savanna: new Color(PAL.SOLAR).multiplyScalar(1.4), cretaceous: new Color(PAL.EMBER).multiplyScalar(1.5) };

/**
 * Last line of defence. One NaN texel would be smeared by the bloom and drawn black, so anything that is not an ordinary number is
 * replaced by its good neighbours before a filter ever sees it. The test reads the exponent bits because drivers with fast maths
 * are free to throw `isnan` away.
 */
const SANE = `bool wild(vec3 c){ uvec3 b = floatBitsToUint(c) & uvec3(0x7f800000u); return b.x == 0x7f800000u || b.y == 0x7f800000u || b.z == 0x7f800000u; }
vec3 sane(vec3 c){ return wild(c) ? vec3(0.) : clamp(c, 0., 4096.); }
vec3 sane(sampler2D t, vec2 u){ vec3 c = texture(t, u).rgb; if (!wild(c)) return clamp(c, 0., 4096.); vec2 px = 1. / vec2(textureSize(t, 0)); vec3 s = vec3(0.); float n = 0.;
  for (int i = 1; i < 25; i++) { float r = float(i), a = r * 2.4; vec3 q = texture(t, u + vec2(cos(a), sin(a)) * px * (1. + r * .5)).rgb; if (!wild(q)) { float w = 1. / r; s += clamp(q, 0., 4096.) * w; n += w; } } return n > 0. ? s / n : vec3(.02); }
`;

/** Joins adjacent scales through a lens, adds water light shafts, blooms and grades. */
/** Four samples a pixel are worth their memory up to about 1080p. Beyond that pixels are small enough that two look the same. */
export const samplesFor = (msaa: number, pixels: number) => (pixels > 2.4e6 ? Math.min(msaa, 2) : msaa);

export class Post {
  readonly rtA: WebGLRenderTarget; readonly rtB: WebGLRenderTarget; private rtC: WebGLRenderTarget; private rtS: WebGLRenderTarget; private rtS2: WebGLRenderTarget; private sB = new Scene(); private mips: WebGLRenderTarget[] = [];
  private sJ = new Scene(); private sS = new Scene(); private sD = new Scene(); private sU = new Scene(); private sF = new Scene(); /** Soft shade where things meet: only on the richest setting. */ private sO = new Scene(); private rtO1: WebGLRenderTarget | null = null; private rtO2: WebGLRenderTarget | null = null; private uo; private readonly tint = new Vector3(1, 1, 1); private readonly at = new Vector3();
  /** Between two seas: haze, and the last picture of the one before. */ private sM: Scene | null = null; private rtO: WebGLRenderTarget | null = null; private misty = false; private readonly um = { tA: { value: null as unknown }, tDepth: { value: null as unknown }, tShaft: { value: null as unknown }, tOld: { value: null as unknown }, uShA: { value: 0 }, tAO: { value: null as unknown }, uAO: { value: 0 }, uShTint: { value: this.tint }, uInv: { value: new Matrix4() }, uEye: { value: new Vector3() }, uHaze: { value: 0 }, uReach: { value: 14 }, uOld: { value: 0 }, uGain: { value: 1 } };
  private steps: number; private uj; private us; private ub; private ud; private uu; private uf;

  constructor(private r: WebGLRenderer, private readonly msaa: number, steps: number) {
    const mk = (samples: number, depth: boolean) => { const t = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples, depthBuffer: depth }); if (depth) t.depthTexture = new DepthTexture(4, 4, UnsignedIntType); return t; };
    this.rtA = mk(msaa, true); this.rtB = mk(msaa, true); this.rtC = mk(0, false); this.rtS = mk(0, false); this.rtS2 = mk(0, false); for (let i = 0; i < 6; i++) this.mips.push(mk(0, false));
    this.steps = steps; this.uj = { tAO: { value: null as unknown }, uAO: { value: 0 }, tA: { value: null as unknown }, tB: { value: null as unknown }, tShaft: { value: this.rtS2.texture }, uNoise: G.uNoise, uC: { value: new Vector2(0.5, 0.5) }, uR: { value: 0 }, uP: { value: 0 }, uAsp: { value: 1 }, uOn: { value: 0 }, uTime: G.uTime, uShA: { value: 0 }, uShB: { value: 0 }, uShTint: { value: this.tint }, uRim: { value: new Color() } };
    this.sJ.add(fsQuad({ uniforms: this.uj, fragmentShader: SANE + joint, blending: NoBlending }));
    this.us = { tDepth: { value: null as unknown }, tScene: { value: null as unknown }, uFx: G.uFx, uAir: { value: 0 }, uSunS: { value: new Vector3() }, uCaustic: G.uCaustic, uNoise: G.uNoise, uBeam: { value: 1 }, uInv: { value: new Matrix4() }, uCam: { value: new Vector3() }, uSunW: G.uSunW, uTime: G.uTime, uSteps: { value: steps } };
    this.sS.add(fsQuad({ uniforms: this.us, fragmentShader: SANE + shaft, blending: NoBlending }));
    /* 4x4 box exactly cancels the interleaved-gradient dither */
    this.ub = { t: { value: this.rtS.texture }, uPx: { value: new Vector2() } }; this.sB.add(fsQuad({ uniforms: this.ub, blending: NoBlending, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; void main(){ float s = 0.; for (float x = -2.; x < 2.; x++) for (float y = -2.; y < 2.; y++) s += texture(t, vUv + vec2(x + .5, y + .5) * uPx * 1.25).r; gl_FragColor = vec4(vec3(s / 16.), 1.); }` }));
    /* eight looks round each point, along a turning spiral: how much of what is near stands in front of the open water */
    this.uo = { tDepth: { value: null as unknown }, uInv: { value: new Matrix4() }, uPx: { value: new Vector2() }, uRad: { value: 0.5 }, uLens: { value: 1 } };
    this.sO.add(fsQuad({ uniforms: this.uo, blending: NoBlending, fragmentShader: `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uPx; uniform float uRad, uLens;
      vec3 at(vec2 u){ vec4 h = uInv * vec4(u * 2. - 1., texture(tDepth, u).r * 2. - 1., 1.); return h.xyz / h.w; }
      void main(){ float z = texture(tDepth, vUv).r; vec3 P = at(vUv), n = cross(dFdx(P), dFdy(P)); float ao = 1., ln = length(n); if (z < .9999 && ln > 1e-12) { n /= ln; float R = uRad * (1. + .02 * -P.z), r = clamp(uLens * R / max(-P.z, .01), 2. * uPx.y, .09), a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, o = 0.;
        for (float i = 0.; i < 8.; i++) { float k = (i + .6) / 8.; a += 2.4; vec3 v = at(vUv + vec2(cos(a) * uPx.x / uPx.y, sin(a)) * r * k) - P; float d2 = dot(v, v); o += max(dot(v, n) - .025 * R, 0.) / (d2 / R + .08 * R) * smoothstep(4. * R * R, .4 * R * R, d2); }
        ao = 1. - clamp(o * .20, 0., .72) * exp(P.z * .045); } gl_FragColor = vec4(vec3(ao), 1.); }` }));
    this.ud = { t: { value: null as unknown }, uPx: { value: new Vector2() }, uTh: { value: 0 } };
    this.sD.add(fsQuad({ uniforms: this.ud, blending: NoBlending, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uTh; vec3 s(vec2 o){ vec3 c = clamp(texture(t, vUv + o * uPx).rgb, 0., 14.); float l = max(c.r, max(c.g, c.b)); return uTh > 0. ? c * smoothstep(uTh, uTh + .8, l) / (1. + l * .1) : c; }
      void main(){ gl_FragColor = vec4((s(vec2(-1.)) + s(vec2(1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(0.))) * .2, 1.); }` }));
    this.uu = { t: { value: null as unknown }, uPx: { value: new Vector2() }, uFx: G.uFx };
    this.sU.add(fsQuad({ uniforms: this.uu, transparent: true, blending: AdditiveBlending, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform vec4 uFx; void main(){ if (uFx.x < .5) { /* four reads between texels do nearly as well as nine */ vec3 q = vec3(0.); for (float x = -1.; x < 2.; x += 2.) for (float y = -1.; y < 2.; y += 2.) q += texture(t, vUv + vec2(x, y) * uPx * .85).rgb; gl_FragColor = vec4(q * .2, 1.); return; } vec3 c = texture(t, vUv).rgb * .25; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture(t, vUv + vec2(cos(a), sin(a)) * uPx * 1.5).rgb * .09375; } gl_FragColor = vec4(c * .8, 1.); }` }));
    this.uf = { tC: { value: this.rtC.texture }, tBloom: { value: this.mips[0].texture }, uExp: { value: 1 }, uWet: { value: 0 }, uTime: G.uTime, uAsp: { value: 1 }, uBloom: { value: 0.3 }, uRush: { value: 0 }, uLook: { value: 0 }, uGrade: { value: 0 }, uLow: { value: new Vector3(1, 1, 1) }, uHigh: { value: new Vector3(1, 1, 1) } };
    this.sF.add(fsQuad({ uniforms: this.uf, fragmentShader: GLSL_PALETTE + SANE + finalSrc, blending: NoBlending }));
  }
  setSize(w: number, h: number) {
    this.rtA.samples = this.rtB.samples = samplesFor(this.msaa, w * h);
    for (const t of [this.rtA, this.rtB, this.rtC]) t.setSize(w, h); this.rtO?.setSize(w, h); this.rtS.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); this.rtS2.setSize(this.rtS.width, this.rtS.height); this.rtO1?.setSize(this.rtS.width, this.rtS.height); this.rtO2?.setSize(this.rtS.width, this.rtS.height); this.ub.uPx.value.set(1 / this.rtS.width, 1 / this.rtS.height);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.uj.uAsp.value = this.uf.uAsp.value = w / h;
  }
  /** Shafts for whichever target holds the ocean this frame. */
  shafts(src: WebGLRenderTarget, cam: PerspectiveCamera, strength: number) {
    this.uj.uShA.value = src === this.rtA ? strength : 0; this.uj.uShB.value = src === this.rtB ? strength : 0; if (strength <= 0) return;
    this.us.uAir.value = 0; this.us.uSteps.value = G.uFx.value.x > 1.5 ? Math.round(this.steps * 1.3) : this.steps; this.tint.copy(G.uBeam.value); this.us.tDepth.value = src.depthTexture; this.us.uBeam.value = G.uMood.value.x; this.us.uCam.value.copy(cam.position); this.us.uInv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); this.beam();
  }
  private beam() { this.r.setRenderTarget(this.rtS); this.r.render(this.sS, flatCam); this.soften(this.rtS, this.rtS2); }
  private soften(from: WebGLRenderTarget, to: WebGLRenderTarget) { this.ub.t.value = from.texture; this.r.setRenderTarget(to); this.r.render(this.sB, flatCam); }
  /** Over the water: light fanning out past whatever stands before the sun. Nothing at all unless the sun is in front of the lens. */
  rays(src: WebGLRenderTarget, cam: PerspectiveCamera, strength: number) {
    if (strength <= 0 || G.uFx.value.x < 0.5) return; const v = this.at.copy(G.uSun.value).transformDirection(cam.matrixWorldInverse), front = -v.z; if (front < 0.05) return; v.applyMatrix4(cam.projectionMatrix); const off = Math.max(Math.abs(v.x), Math.abs(v.y)), k = Math.min(1, front * 2.5) * Math.max(0, Math.min(1, (1.9 - off) / 0.8)); if (k <= 0) return;
    const S = G.uSky.value[3], top = Math.max(S.x, S.y, S.z, 0.01); this.tint.set(S.x / top, (S.y / top) * 0.90, (S.z / top) * 0.72); this.us.uAir.value = 1; this.us.tScene.value = src.texture; this.us.tDepth.value = src.depthTexture; this.us.uSunS.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, k); if (src === this.rtA) this.uj.uShA.value = strength; else this.uj.uShB.value = strength; this.beam();
  }
  /** Soft shade in the hollows and where bodies meet the ground, `radius` metres wide. */
  shade(src: WebGLRenderTarget, cam: PerspectiveCamera, radius: number, strength: number) {
    if (src !== this.rtA) return; if (G.uFx.value.x < 1.5 || strength <= 0) { if (this.rtO1) { this.rtO1.dispose(); this.rtO2!.dispose(); this.rtO1 = this.rtO2 = null; } return; }
    if (!this.rtO1) { const mk = () => new WebGLRenderTarget(this.rtS.width, this.rtS.height, { depthBuffer: false }); this.rtO1 = mk(); this.rtO2 = mk(); }
    const u = this.uo; u.tDepth.value = src.depthTexture; u.uInv.value.copy(cam.projectionMatrixInverse); u.uPx.value.set(1 / this.rtS.width, 1 / this.rtS.height); u.uRad.value = radius; u.uLens.value = cam.projectionMatrix.elements[5] * 0.5; this.r.setRenderTarget(this.rtO1); this.r.render(this.sO, flatCam); this.soften(this.rtO1, this.rtO2!); this.uj.tAO.value = this.um.tAO.value = this.rtO2!.texture; this.uj.uAO.value = this.um.uAO.value = strength;
  }
  /** Count texels that are not a number, infinite or below zero: in the scene as its shaders wrote it, and after the lens pass has cleaned it. */
  audit() {
    const count = (t: WebGLRenderTarget) => { const n = t.width * t.height * 4, b = new Uint16Array(n); this.r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); let bad = 0, neg = 0; for (let i = 0; i < n; i += 4) { let k = 0, m = 0; for (let j = i; j < i + 3; j++) { if ((b[j] & 0x7c00) === 0x7c00) k = 1; else if (b[j] > 0x8000) m = 1; } bad += k; neg += m; } return { bad, neg }; };
    const a = count(this.rtA), c = count(this.rtC); return { scene: a.bad, negative: a.neg, final: c.bad + c.neg, pixels: this.rtA.width * this.rtA.height };
  }
  noShafts() { this.uj.uAO.value = this.um.uAO.value = 0; this.uj.uShA.value = this.uj.uShB.value = 0; this.misty = false; }
  // ------------------------------------------------------------ between two seas
  /** Have the haze compiled and its memory set aside before it is needed. */
  readyHaze() {
    if (!this.rtO) this.rtO = new WebGLRenderTarget(this.rtC.width, this.rtC.height, { type: HalfFloatType, depthBuffer: false }); if (this.sM) return; this.sM = new Scene();
    this.sM.add(fsQuad({ uniforms: seaUniforms(this.um), defines: { NO_SHADOW: '' }, blending: NoBlending, fragmentShader: `${SEA}${SANE} varying vec2 vUv; uniform sampler2D tA, tDepth, tShaft, tOld, tAO; uniform float uAO, uShA, uHaze, uReach, uOld, uGain; uniform vec3 uShTint, uEye; uniform mat4 uInv;
      float thick(float L, float r){ return (1. - exp(-pow(max(L / r, 1e-4), 2.4))) * uHaze; }
      void main(){ vec3 c = sane(tA, vUv) * (uAO > 0. ? mix(1., texture(tAO, vUv).r, uAO) : 1.); float z = texture(tDepth, vUv).r; vec4 h = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 d = h.xyz / h.w - uEye; float L = length(d); d /= max(L, 1e-4);
        if (uEye.y < 0.) c = mix(c, waterCol(d, -uEye.y), thick(L, uReach)); else if (z < .9999) c = mix(c, sky(normalize(vec3(d.x, .05, d.z))) * .92, thick(L, uReach * 3.5));
        c += texture(tShaft, vUv).rgb * uShA * uShTint; gl_FragColor = vec4(uOld > 0. ? mix(c, sane(tOld, vUv) * uGain, uOld) : c, 1.); }` }));
    const was = this.r.getRenderTarget(); this.r.setRenderTarget(this.rtO); this.r.compile(this.sM, flatCam); this.r.setRenderTarget(was);
  }
  /** Lay haze over the sea just drawn: how much, how far one can still see through it, how much of the kept picture is left, and how much brighter it should be to look as it did. */
  haze(k: number, reach: number, old: number, gain: number, cam: PerspectiveCamera) { this.readyHaze(); const u = this.um; this.misty = true; u.uHaze.value = k; u.uReach.value = reach; u.uOld.value = old; u.uGain.value = gain; u.uEye.value.copy(cam.position); u.uInv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); }
  /** Keep the picture now on screen, to melt away over the next ones. */
  keep() { this.readyHaze(); [this.rtC, this.rtO] = [this.rtO!, this.rtC]; }
  /** Give the memory back. The shader stays. */ dropHaze() { this.rtO?.dispose(); this.rtO = null; }
  compose(l: Lens, g: Grade) {
    const r = this.r, u = this.uj, D = this.ud, U = this.uu; u.tA.value = this.rtA.texture; u.tB.value = this.rtB.texture; u.uOn.value = l.on ? 1 : 0; u.uC.value.set(l.cx, l.cy); u.uP.value = l.p; u.uR.value = Math.exp(Math.log(0.012) + (Math.log(2.6) - Math.log(0.012)) * l.p); u.uRim.value.copy(RIM[l.inner]);
    const mist = this.misty && !l.on; if (mist) { const m = this.um; m.tA.value = this.rtA.texture; m.tDepth.value = this.rtA.depthTexture; m.tShaft.value = this.rtS2.texture; m.uShA.value = u.uShA.value; m.tOld.value = this.rtO!.texture; }
    this.uf.tC.value = this.rtC.texture; r.setRenderTarget(this.rtC); r.render(mist ? this.sM! : this.sJ, flatCam);
    let src = this.rtC; this.mips.forEach((m, i) => { D.t.value = src.texture; D.uPx.value.set(0.75 / src.width, 0.75 / src.height); D.uTh.value = i === 0 ? 1.0 : 0; r.setRenderTarget(m); r.render(this.sD, flatCam); src = m; });
    const ac = r.autoClear; r.autoClear = false; for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; U.t.value = m.texture; U.uPx.value.set(1 / m.width, 1 / m.height); r.setRenderTarget(this.mips[i - 1]); r.render(this.sU, flatCam); } r.autoClear = ac;
    const f = this.uf; f.uExp.value = g.exposure; f.uBloom.value = g.bloom; f.uWet.value = g.wet; f.uRush.value = g.rush; f.uLook.value = g.look ?? 0; f.uGrade.value = g.film ?? 0; const w = g.under ?? 0; f.uLow.value.set(0.95 - 0.07 * w, 0.985 + 0.015 * w, 1.07 + 0.03 * w); f.uHigh.value.set(1.05 - 0.005 * w, 1.01, 0.945 + 0.02 * w); r.setRenderTarget(null); r.render(this.sF, flatCam);
  }
}
