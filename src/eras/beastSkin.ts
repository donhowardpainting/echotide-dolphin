import { DoubleSide, Mesh, Vector3, Vector4, type BufferGeometry } from 'three';
import { seaMaterial, usePart } from '../core/materials';
import type { Skin } from '../creatures/models';
import { AURA, VEIL } from '../creatures/skinkit';
import { ERA_FRAG, ERA_HEAD, eraUniforms } from './shade';

/** How a coat is drawn, all 0..1 weights except `freq`, which is pattern density. */
export interface CoatLook { fur?: number; scales?: number; stripes?: number; spots?: number; glow?: number; freq?: number; mark?: [number, number, number]; light?: [number, number, number] }
/** Where the skeleton bends, along z: neck start and head, tail start and end; then the height of the neck joint. */
export interface Bones { neck: [from: number, to: number, y: number]; tail: [from: number, to: number] }
export type Setting = 'sea' | 'era' | 'studio';

/*
 * One program animates and dresses every land animal, dinosaur and lab creature.
 * uSwim: x stride or stroke phase, y swimming wave, z turn flex, w wingbeat. uAct: x ability, y jaw, z glow, w crouch. uDir: x gait, y leap stretch, z gallop, w wing tuck.
 */
const ROT = 'mat2 R2(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }\n';
const VHEAD = `uniform vec4 uSwim, uAct, uDir, uBones; uniform vec2 uFrame; attribute vec4 aCol; attribute vec3 aPivA, aPivB; varying vec4 vCol; ${ROT}`;
const LOCAL = `vCol = aCol; float U = uFrame.x, sd = sign(aPart.w), crouch = uAct.w; bool leg = aPart.x > 4.5 && aPart.x < 5.5, wing = aPart.x > .5 && aPart.x < 1.5, jaw = aPart.x > 12.5;
  if (leg) {
    float front = step(aPivA.z, 0.), gal = (1. - front) * 3.6 + sd * .32, ph = uSwim.x + mix(aPart.z, gal, uDir.z), g = uDir.x, sw = sin(ph) * g * mix(.46, .74, uDir.z), up = max(0., cos(ph)) * g; float reach = uDir.y * mix(-1., 1., front) * 1.05;
    if (abs(aPart.w) > 1.5) { float a = -(up * mix(.75, 1.15, uDir.z)) - crouch * .75 - uDir.y * .15; p.yz = R2(a) * (p.yz - aPivB.yz) + aPivB.yz; n.yz = R2(a) * n.yz; }
    float b = sw + up * .25 + crouch * .42 + reach; p.yz = R2(b) * (p.yz - aPivA.yz) + aPivA.yz; n.yz = R2(b) * n.yz;
  } else if (wing) {
    float s = aPart.y, beat = uSwim.w, tk = uDir.w, a1 = sd * (beat * sin(uSwim.x) * .85 + .10 - tk * .30), a2 = sd * (beat * sin(uSwim.x - 1.0) * .70 + .03 * sin(uTime * 2.3 + s * 6.) * s);
    float ox = p.x - aPivB.x; if (ox * sd > 0.) { p.xy = R2(a2) * (p.xy - aPivB.xy) + aPivB.xy; n.xy = R2(a2) * n.xy; }
    float span = abs(p.x - aPivA.x); p.x = aPivA.x + (p.x - aPivA.x) * (1. - .42 * tk); p.z += tk * span * .62;
    p.xy = R2(a1) * (p.xy - aPivA.xy) + aPivA.xy; n.xy = R2(a1) * n.xy;
  } else {
    if (jaw) { float a = -uAct.y * .58; p.yz = R2(a) * (p.yz - aPivB.yz) + aPivB.yz; n.yz = R2(a) * n.yz; }
    float w = clamp((uBones.x - p.z) / max(uBones.x - uBones.y, .001), 0., 1.); w = w * w * (3. - 2. * w);
    if (w > 0.) { vec2 o = vec2(uFrame.y, uBones.x); float a = w * (uAct.x * .34 - crouch * .10 + uDir.x * .05 * sin(uSwim.x * 2. + .6) - uDir.y * .12), y = w * (uSwim.z * .34 + .05 * sin(uTime * .7)); p.yz = R2(a) * (p.yz - o) + o; n.yz = R2(a) * n.yz; p.xz = R2(-y) * (p.xz - vec2(0., o.y)) + vec2(0., o.y); n.xz = R2(-y) * n.xz; }
    float t = clamp((p.z - uBones.z) / max(uBones.w - uBones.z, .001), 0., 1.), L = uBones.w - uBones.z; if (t > 0.) { p.x += t * t * L * (.16 * sin(uSwim.x * .5 - t * 1.8) * (.25 + uDir.x) + .07 * sin(uTime * 1.1 - t * 2.) + .30 * uSwim.z); p.y += t * t * L * (.05 * sin(uSwim.x - t * 2.) * uDir.x + .14 * crouch); }
    if (aCol.a > 3.5) { float h = aPart.y; p += U * .020 * h * h * vec3(sin(uTime * 2.6 + position.z * 9. / U), .5 * sin(uTime * 3.1 + position.x * 11. / U), cos(uTime * 2.1 + position.y * 7. / U)) * (1. + 2. * uDir.x); p.z += U * .05 * h * h * uDir.z; }
  }
  if (uSwim.y > 0.) { float s = clamp(p.z / U + .5, 0., 1.2), g = .06 + .94 * pow(max(s, 1e-5), 1.8), ph = uSwim.x - s * 4.2; p.x += uSwim.y * U * g * sin(ph) + uSwim.z * s * s * U * .16; n.z -= uSwim.y * (1.8 * pow(max(s, 1e-5), .8) * sin(ph) - g * 4.2 * cos(ph)) * n.x; }
  if (!leg) p.y += U * uDir.x * (.012 * sin(uSwim.x * 2.) + uDir.z * .035 * sin(uSwim.x + p.z / U * 2.));`;
const FHEAD = `${ERA_HEAD} ${VEIL} uniform vec4 uCoat, uCoat2, uAct; uniform vec3 uMark, uGlowC, uStudio; uniform vec2 uFrame; varying vec4 vCol;
vec3 cells(vec2 q){ vec2 id = floor(q), f = fract(q), best = vec2(0.); float m = 9., m2 = 9.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(i, j), k = o + .5 + .38 * (fract(sin(vec2(dot(id + o, vec2(127.1, 311.7)), dot(id + o, vec2(269.5, 183.3)))) * 43758.5) - .5) * 2. - f; float d = dot(k, k); if (d < m) { m2 = m; m = d; best = k; } else m2 = min(m2, d); } return vec3(sqrt(m2) - sqrt(m), best); }`;
const FRAG = `vec3 o = vO / uFrame.x, base = vCol.rgb; float kind = vCol.a, fr = uCoat2.z; vec4 n1 = texture(uNoise, o.zy * .8 + o.x * .55), n2 = texture(uNoise, o.zy * 3.1 + o.x * 2.1);
  if (kind < .5) {
    alb = base * (.74 + .52 * n1.r) * (.86 + .28 * n2.r); gloss = .05;
    float st = sin((o.z + o.y * .22) * fr + (n1.r - .5) * 7. + (n2.r - .5) * 1.6), bar = smoothstep(.18, .52, st) * smoothstep(-.17, .03, o.y + (n1.g - .5) * .1); alb = mix(alb, uMark * (.7 + .6 * n2.r), bar * uCoat.z);
    if (uCoat.w > .01) { vec3 k = cells(o.zy * fr * .62 + o.x * 2.); alb = mix(alb, uMark, smoothstep(.30, .20, length(k.yz)) * uCoat.w * smoothstep(-.12, .02, o.y)); }
    if (uCoat.y > .01) { float fade = exp(-distance(vW, cameraPosition) / (uFrame.x * 3.2)), f = 62.; vec3 k = abs(N.y) > .75 ? cells(o.xz * f) : cells(o.zy * f); float e = smoothstep(.02, .20, k.x); alb *= mix(1., .62 + .50 * e, uCoat.y * fade); N = normalize(N + (vec3(0., k.z, k.y)) * -.55 * uCoat.y * fade * (1. - e * .3)); gloss = mix(gloss, .20, uCoat.y); }
    if (uCoat.x > .01) { vec4 h = texture(uNoise, vec2(o.z * 2.2 + o.y * .8, (o.y * 1.1 + o.x) * 11.)); alb *= mix(1., .66 + .66 * h.g, uCoat.x * .8); N = normalize(N + vec3(h.a - .5, (h.b - .5) * 1.4, 0.) * .9 * uCoat.x); sss = .22 * uCoat.x; }
  } else if (kind < 1.5) { alb = base * (.80 + .4 * n2.r); gloss = .34; }
  else if (kind < 2.5) { alb = base; gloss = 1.6; emis += base * uDusk * 1.2; }
  else if (kind < 3.5) { float vein = smoothstep(.60, .74, texture(uNoise, vec2(vUv.x * .33, vUv.y * .5)).g); alb = base * (.8 + .5 * n1.r) * (1. - .45 * vein); sss = 1.5; gloss = .16; N = normalize(N + vec3(n2.b - .5, 0., n2.a - .5) * .4); }
  else { float t = vPart.y; vec4 h = texture(uNoise, vec2(vUv.x * 3. + o.z * 5., t * .7)); alb = base * (.42 + .85 * t) * (.70 + .6 * h.g); sss = .9 * t; gloss = .07; ao = .45 + .55 * t; }
  if (uCoat2.x > .01 && kind < 1.5) { float line = exp(-abs(o.y + .015 + .02 * sin(o.z * 9.)) * 95.), dotz = smoothstep(.84, .93, n2.g) * .9, seg = .5 + .5 * sin(uTime * 2.4 - o.z * 16.); emis += uGlowC * uCoat2.x * (line * (.5 + 1.6 * seg) + dotz * (.7 + .8 * sin(uTime * 1.7 + n1.r * 30.)) + .10 * pow(max(abs(1. - max(dot(N, V), 0.)), 1e-5), 2.)); }
  float nv = max(dot(N, V), 0.); emis += (alb * 1.4 + .04) * uSky[2] * uCoat.x * .30 * pow(max(1. - nv, 1e-5), 3.) * (1. - uDusk * .7);
  emis += uStudio * pow(max(1. - nv, 1e-5), 2.4) * (.35 + .65 * smoothstep(-.3, .6, N.y)) + uStudio.zyx * .55 * pow(max(abs(1. - nv), 1e-5), 2.) * smoothstep(.0, .8, -N.x);
  ${AURA} ${ERA_FRAG}`;

export interface BeastSkin extends Skin { size: number }
export function beastSkin(g: BufferGeometry, bones: Bones, unit: number, look: CoatLook, setting: Setting): BeastSkin {
  const swim = new Vector4(), act = new Vector4(), dir = new Vector4(), veil = new Vector4(), V = (a: [number, number, number]) => new Vector3(...a);
  const m = usePart(seaMaterial({ coat: true,
    side: DoubleSide, vhead: VHEAD, local: LOCAL, fhead: FHEAD, frag: FRAG, fog: setting === 'era' ? 'air(c, vW)' : setting === 'studio' ? 'c' : undefined, noShadow: setting === 'studio',
    uniforms: { ...eraUniforms, uSwim: { value: swim }, uAct: { value: act }, uDir: { value: dir }, uVeil: { value: veil }, uBones: { value: new Vector4(bones.neck[0], bones.neck[1], bones.tail[0], bones.tail[1]) }, uFrame: { value: { x: unit, y: bones.neck[2] } }, uCoat: { value: new Vector4(look.fur ?? 0, look.scales ?? 0, look.stripes ?? 0, look.spots ?? 0) }, uCoat2: { value: new Vector4(look.glow ?? 0, 0, look.freq ?? 34, 0) }, uMark: { value: V(look.mark ?? [0.03, 0.025, 0.02]) }, uGlowC: { value: V(look.light ?? [0.2, 1.6, 1.7]) }, uStudio: { value: setting === 'studio' ? V([0.30, 0.95, 1.25]) : V([0, 0, 0]) } },
  }));
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; return { mesh, swim, act, dir, veil, shadow: unit * 0.26, size: unit };
}
