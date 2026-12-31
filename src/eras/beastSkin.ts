import { DoubleSide, Mesh, Vector3, Vector4, type BufferGeometry } from 'three';
import { seaMaterial, usePart } from '../core/materials';
import { lightFur } from '../creatures/lod';
import type { Skin } from '../creatures/models';
import { AURA, GLOW_LAND, GLOW_SEA, VEIL } from '../creatures/skinkit';
import { ERA_FRAG, ERA_HEAD, eraUniforms } from './shade';

/** How a coat is drawn, all 0..1 weights except `freq`, which is pattern density. */
export interface CoatLook { fur?: number; scales?: number; stripes?: number; spots?: number; glow?: number; freq?: number; mark?: [number, number, number]; light?: [number, number, number]; /** Wet hide: how much it shines. */ wet?: number; /** Which of the octopus's patterns is painted over it in the second colour; 0 is none. */ paint?: number }
/** Where the skeleton bends, along z: neck start and head, tail start and end; then the height of the neck joint. */
export interface Bones { neck: [from: number, to: number, y: number]; tail: [from: number, to: number] }
export type Setting = 'sea' | 'era' | 'studio';

/*
 * One program animates and dresses every land animal, dinosaur and lab creature.
 * uSwim: x stride or stroke phase, y swimming wave, z turn flex, w wingbeat. uAct: x ability, y jaw, z glow, w crouch. uDir: x gait, y leap stretch, z gallop, w wing tuck.
 * uSway: how loose hair lags behind the body: x sideways, y up and down, z back along it, w how far it stands on end.
 * Hair cards (kind 5) keep their root in aPivA and the way they grow in aPivB; eyes (kind 6) keep the colour of their lids in aPivA.
 */
const ROT = 'mat2 R2(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }\n';
const VHEAD = `uniform vec4 uSwim, uAct, uDir, uBones, uSway; uniform vec2 uFrame; uniform float uFurW; attribute vec4 aCol; attribute vec3 aPivA, aPivB; varying vec4 vCol; varying vec3 vAux; ${ROT}`;
const LOCAL = `vCol = aCol; vAux = aPivA; float U = uFrame.x, sd = sign(aPart.w), crouch = uAct.w; bool leg = aPart.x > 4.5 && aPart.x < 5.5, wing = aPart.x > .5 && aPart.x < 1.5, jaw = aPart.x > 12.5, fur = aCol.a > 4.5 && aCol.a < 5.5; float along = fur ? aPivA.z : leg ? aPivA.z : p.z;
  if (leg) {
    float front = step(aPivA.z, 0.), four = 1. - smoothstep(.0, .35, uDir.z), gal = (1. - front) * 3.6 + sd * .32, ph = uSwim.x + mix(aPart.z - (1. - front) * 1.5 * four, gal, uDir.z), g = uDir.x, sw = sin(ph) * g * mix(.42, .78, uDir.z), up = pow(max(cos(ph), 1e-5), 1.25) * g; float reach = uDir.y * mix(-1., 1., front) * 1.05, k = clamp(abs(aPart.w) - 1., 0., 1.);
    if (k > 0.) { float a = -(up * mix(.70, 1.2, uDir.z)) - crouch * .75 - uDir.y * .15; a *= k; p.yz = R2(a) * (p.yz - aPivB.yz) + aPivB.yz; n.yz = R2(a) * n.yz; }
    float b = sw + up * .25 + crouch * .42 + reach; p.yz = R2(b) * (p.yz - aPivA.yz) + aPivA.yz; n.yz = R2(b) * n.yz;
  } else if (wing) {
    float s = aPart.y, beat = uSwim.w, tk = uDir.w, a1 = sd * (beat * sin(uSwim.x) * .85 + .10 - tk * .30), a2 = sd * (beat * sin(uSwim.x - 1.0) * .70 + .03 * sin(uTime * 2.3 + s * 6.) * s);
    float ox = p.x - aPivB.x; if (ox * sd > 0.) { p.xy = R2(a2) * (p.xy - aPivB.xy) + aPivB.xy; n.xy = R2(a2) * n.xy; }
    float span = abs(p.x - aPivA.x); p.x = aPivA.x + (p.x - aPivA.x) * (1. - .42 * tk); p.z += tk * span * .62;
    p.xy = R2(a1) * (p.xy - aPivA.xy) + aPivA.xy; n.xy = R2(a1) * n.xy;
  } else {
    vec3 T = aPivB;
    if (fur) {
      float h = aPart.y, id = aPart.z, L = distance(p, aPivA), h2 = h * (.35 + .65 * h); vec3 S = cross(T, n); S /= max(length(S), 1e-4); p += S * (uv.x - .5) * aPart.w * (uFurW - 1.);
      float gust = .55 + .45 * sin(uTime * .9 + aPivA.z * 3. / U); vec3 w = vec3(sin(uTime * 2.1 + aPivA.z * 9. / U + id * 1.7), .45 * sin(uTime * 2.7 + aPivA.x * 11. / U + id * 2.), .8 * cos(uTime * 1.6 + aPivA.y * 8. / U)) * gust * .10 + vec3(sin(uTime * 23. + id * 3. + aPivA.y * 20. / U), 0., 0.) * uAct.x * uAct.x * .12;
      w += vec3(uSway.x, uSway.y, max(uSway.z, -.35)) * (.75 + .5 * id) + n * uSway.w * (.55 + .4 * id) + vec3(0., .05, .10) * uDir.x * sin(uSwim.x * 2. - h * 1.8 + id * 2.); vec3 q = p + w * L * h2; vec3 D = q - aPivA; float l = length(D); p = aPivA + D * (L / max(l, 1e-5)) * step(1e-5, l); T = normalize(T + w * h);
    }
    if (aPart.x > 10.5 && aPart.x < 11.5) { float a = -clamp(crouch * .55 + uDir.z * .75 + uAct.x * .9 + uDir.y * .5, 0., 1.) * .85 + .10 * pow(max(sin(uTime * 1.3 + aPivA.x * 40. / U), 1e-5), 14.); p.yz = R2(a) * (p.yz - aPivA.yz) + aPivA.yz; n.yz = R2(a) * n.yz; }
    if (jaw) { float a = -uAct.y * .58; p.yz = R2(a) * (p.yz - aPivB.yz) + aPivB.yz; n.yz = R2(a) * n.yz; }
    float w = clamp((uBones.x - along) / max(uBones.x - uBones.y, .001), 0., 1.); w = w * w * (3. - 2. * w);
    if (w > 0.) { vec2 o = vec2(uFrame.y, uBones.x); float a = w * (uAct.x * .34 - crouch * .24 + uDir.x * .05 * sin(uSwim.x * 2. + .6) - uDir.y * .12 - uDir.z * .10), y = w * (uSwim.z * .34 + .05 * sin(uTime * .7)); p.yz = R2(a) * (p.yz - o) + o; n.yz = R2(a) * n.yz; T.yz = R2(a) * T.yz; p.xz = R2(-y) * (p.xz - vec2(0., o.y)) + vec2(0., o.y); n.xz = R2(-y) * n.xz; T.xz = R2(-y) * T.xz; }
    float t = clamp((along - uBones.z) / max(uBones.w - uBones.z, .001), 0., 1.), L = uBones.w - uBones.z; if (t > 0.) { p.x += t * t * L * (.16 * sin(uSwim.x * .5 - t * 1.8) * (.25 + uDir.x) + .07 * sin(uTime * 1.1 - t * 2.) + .05 * sin(uTime * 2.3 - t * 3.4) + .38 * uSwim.z); p.y += t * t * L * (.05 * sin(uSwim.x - t * 2.) * uDir.x + .14 * crouch + .10 * uDir.z); }
    if (aCol.a > 3.5 && aCol.a < 4.5) { float h = aPart.y; p += U * .020 * h * h * vec3(sin(uTime * 2.6 + position.z * 9. / U), .5 * sin(uTime * 3.1 + position.x * 11. / U), cos(uTime * 2.1 + position.y * 7. / U)) * (1. + 2. * uDir.x); p.z += U * .05 * h * h * uDir.z; }
    if (fur) vAux = T; else if (aCol.a < 5.5) vAux = normal; if (!fur && crouch > 0.) p.y += crouch * U * .016 * exp(-pow(max(abs((p.z - uBones.x - .05 * U) / (.07 * U)), 1e-4), 2.)) * step(0., p.y) * (.6 + .4 * sin(uSwim.x * 2.));
  }
  if (uSwim.y > 0.) { float s = clamp(p.z / U + .5, 0., 1.2), g = .06 + .94 * pow(max(s, 1e-5), 1.8), ph = uSwim.x - s * 4.2; p.x += uSwim.y * U * g * sin(ph) + uSwim.z * s * s * U * .16; n.z -= uSwim.y * (1.8 * pow(max(s, 1e-5), .8) * sin(ph) - g * 4.2 * cos(ph)) * n.x; }
  { float z = along / U; p.y += U * uDir.x * (.008 * sin(uSwim.x * 2.) + uDir.z * (.030 * sin(uSwim.x + z * 3.4) + .030 * cos(uSwim.x) * (.5 - 4. * z * z))); } /* the back flexes, and the legs ride on it */`;
const FHEAD = `${ERA_HEAD} ${VEIL} uniform vec4 uCoat, uCoat2, uAct, uDir; uniform vec3 uMark, uGlowC, uStudio; uniform vec2 uFrame; varying vec4 vCol; varying vec3 vAux;
vec3 cells(vec2 q){ vec2 id = floor(q), f = fract(q), best = vec2(0.); float m = 9., m2 = 9.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(i, j), k = o + .5 + .38 * (fract(sin(vec2(dot(id + o, vec2(127.1, 311.7)), dot(id + o, vec2(269.5, 183.3)))) * 43758.5) - .5) * 2. - f; float d = dot(k, k); if (d < m) { m2 = m; m = d; best = k; } else m2 = min(m2, d); } return vec3(sqrt(m2) - sqrt(m), best); }
float hair1(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5); }`;
const FRAG = `vec3 o = vO / uFrame.x, base = vCol.rgb; float kind = vCol.a, fr = uCoat2.z; vec4 n1 = texture(uNoise, o.zy * .8 + o.x * .55), n2 = texture(uNoise, o.zy * 3.1 + o.x * 2.1); bool down = vPart.x > 4.5 && vPart.x < 5.5;
  if (kind < .5) {
    alb = base * (.80 + .40 * n1.r) * (.90 + .20 * n2.r); gloss = mix(.03, .5, uCoat2.w);
    float st = sin((o.z + o.y * .22) * fr + (n1.r - .5) * 7. + (n2.r - .5) * 1.6), bar = smoothstep(.18, .52, st) * smoothstep(-.17, .03, o.y + (n1.g - .5) * .1); alb = mix(alb, uMark * (.7 + .6 * n2.r), bar * uCoat.z);
    #if PAINT > 0
    { vec3 ink = uMark * (.8 + .4 * n2.r); float top = smoothstep(-.16, -.02, o.y + (n1.g - .5) * .08);
      #if PAINT == 1
      float m = smoothstep(.50, .60, texture(uNoise, o.zy * 1.35 + o.x * 1.1).g * .65 + n2.g * .35); alb = mix(alb, ink, m * .85 * (.35 + .65 * top));
      #elif PAINT == 2
      float m = sin(o.z * 38. + o.y * 7. + (n1.r - .5) * 5.), w = fwidth(o.z * 38.) + .12; alb = mix(alb, ink, smoothstep(.12 - w, .12 + w, m) * .92 * top);
      #elif PAINT == 3
      float q = texture(uNoise, o.zy * .42 + o.x * .28 + .13).g + (n2.r - .5) * .05, m = smoothstep(.49, .51, q); alb = mix(alb, ink, m); alb = mix(alb, vec3(.86, .82, .74), smoothstep(.030, .012, abs(q - .50)) * .75);
      #else
      float vein = pow(max(1. - abs(texture(uNoise, o.zy * .9 + o.x * .5).g - .5) * 9., 1e-5), 3.), run = .35 + .65 * pow(max(.5 + .5 * sin(o.z * 7. - uTime * 1.6), 1e-5), 3.); alb = mix(alb, ink, .25 * n1.r); emis += uGlowC * vein * run * .85;
      #endif
    }
    #endif
    if (uCoat.w > .01) { vec3 k = cells(o.zy * fr * .62 + o.x * 2.); alb = mix(alb, uMark, smoothstep(.30, .20, length(k.yz)) * uCoat.w * smoothstep(-.12, .02, o.y)); }
    if (uCoat.y > .01) { /* hide: pebbles, a few larger bosses among them, and creases where it folds */
      float px = distance(vW, cameraPosition) / uFrame.x, near = exp(-px * px * .55); vec3 a = abs(N); vec2 q = a.y > .72 ? o.xz : o.zy + o.x * vec2(.31, .17); vec4 cr = texture(uNoise, q * vec2(2.2, 5.) + n1.ba * .25), lea = texture(uNoise, q * 9.);
      float fold = smoothstep(.50, .74, cr.g), e = 1., e2 = 1.; vec2 tilt = (lea.ba - .5) * 1.1 + (cr.ba - .5) * .8;
      #ifndef LIGHT_FUR
      if (near > .02) { vec3 k = cells(q * 150.), b = cells(q * 46. + 7.); float boss = step(.72, hair1(floor(q * 46. + 7. + b.yz))); e = smoothstep(.02, .24, k.x); e2 = mix(1., smoothstep(.0, .16, b.x), boss); tilt += (k.yz * -.95 * (1. - boss * .7) + b.yz * -.8 * boss) * near; }
      #endif
      alb *= mix(1., (.70 + .34 * e) * (.82 + .20 * e2), uCoat.y * near) * (1. - .30 * fold * uCoat.y) * (.86 + .28 * lea.r); N = normalize(N + (a.y > .72 ? vec3(tilt.x, 0., tilt.y) : vec3(0., tilt.y, tilt.x)) * .50 * uCoat.y); gloss = mix(.006 + .010 * lea.r, .55, uCoat2.w); ao *= 1. - .25 * fold * uCoat.y; }
    if (uCoat.x > .01) { /* short fur: fine strokes lying along the body, or down the limbs, over soft clumps */
      vec3 rn = abs(vAux); bool fore = rn.z + (n2.r - .5) * .5 > .62; vec2 g = down ? vec2(o.y, o.z * 1.2 + o.x) : fore ? vec2(o.y + abs(o.x) * .3, o.x * 1.2) : rn.y > .74 ? vec2(o.z, o.x * 1.1) : vec2(o.z + o.y * .35, o.y * 1.1); g += (n1.rg - .5) * vec2(.30, .045) + (n1.ba - .5) * vec2(.12, .02); vec4 h = texture(uNoise, vec2(g.x * 5., g.y * 31.)), f = texture(uNoise, vec2(g.x * 12., g.y * 78.)), c = texture(uNoise, vec2(g.x * 2.1, g.y * 6.) + n1.r * .2);
      alb *= mix(1., (.66 + .62 * h.g) * (.66 + .62 * f.g) * (.88 + .22 * c.r), uCoat.x); vec2 b = (h.ab - .5) * .55 + (f.ab - .5) * .55 + (c.ab - .5) * .5; N = normalize(N + (down ? vec3(b.x, 0., b.x) : vec3(b.x * .5, b.x, b.y * .5)) * .62 * uCoat.x); sss = .18 * uCoat.x; gloss = mix(gloss, .018, uCoat.x); }
  } else if (kind < 1.5) { alb = base * (.80 + .4 * n2.r); gloss = .22; N = normalize(N + vec3(n2.b - .5, 0., n2.a - .5) * .25); }
  else if (kind < 2.5) { alb = base; gloss = 1.6; emis += base * uDusk * 1.2; }
  else if (kind < 3.5) { /* wing: thin living skin over a web of fine vessels, warm where the sun comes through it */
    vec4 v1 = texture(uNoise, vec2(vUv.x * .33, vUv.y * .5)), v2 = texture(uNoise, vec2(vUv.x * .9 + v1.b * .2, vUv.y * 1.3)); float vein = smoothstep(.60, .74, v1.g) + .5 * smoothstep(.66, .80, v2.g), wr = texture(uNoise, vec2(vUv.x * .8, vUv.y * 5.)).r; alb = base * (.72 + .56 * n1.r) * (.80 + .4 * wr) * (1. - .42 * min(vein, 1.)); sss = 1.5; gloss = .10; N = normalize(N + vec3(n2.b - .5 + (wr - .5) * .6, 0., n2.a - .5) * .4);
    float back = max(dot(-V, uSun), 0.) + .55 * max(-dot(N, uSun), 0.); emis += base * vec3(2.2, .72, .42) * uSky[3] * back * (1. - .75 * min(vein, 1.)) * .42; }
  else if (kind < 4.5) { float t = vPart.y; vec4 h = texture(uNoise, vec2(vUv.x * 3. + o.z * 5., t * .7)); alb = base * (.42 + .85 * t) * (.70 + .6 * h.g); sss = .9 * t; gloss = .07; ao = .45 + .55 * t; }
  else if (kind < 5.5) { /* a card of hair: solid at the skin, parting into separate tapering strands */
    if (!gl_FrontFacing) N = -N; float t = vPart.y, id = vPart.z, across = vUv.x * 7. + id * 31., px = fwidth(across), s = floor(across), r = hair1(vec2(s, floor(id * 997.))), f = abs(fract(across) - .5) * 2., end = .55 + .45 * r, edge = 1. - abs(vUv.x * 2. - 1.);
    float body = 1.25 * (1. - smoothstep(end * .35, end, t)), cut = mix(f, .45, smoothstep(.5, 1.6, px)); float cover = (body - cut) * 2.2 + .15; cover = min(cover, edge * 9. - 3. * t * t + .1); alpha = clamp((cover - .5) / max(fwidth(cover), .02) + .5, 0., 1.); if (alpha < .4 || t > .995) discard;
    vec3 T = vAux / max(length(vAux), 1e-4), S = cross(T, N); N = normalize(N + S * ((fract(across) - .5) * .9 * (1. - smoothstep(.5, 1.6, px)) + (vUv.x - .5) * .8)); alb = base * (.66 + .62 * r) * (.90 + .24 * texture(uNoise, vec2(s * .37 + id, t * .6)).r); ao = .30 + .70 * smoothstep(.0, .75, t); sss = .55 * t; gloss = 0.;
    vec3 H = (uSun + V) / max(length(uSun + V), 1e-4); float th = dot(T + N * (r - .5) * .35, H), sp = pow(max(1. - th * th, 1e-5), 38.), rim = pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.); emis += (alb * 1.1 + .015) * uSky[3] * sp * .34 * ao * smoothstep(-.35, .35, dot(N, uSun)) + alb * uSky[3] * rim * max(dot(-V, uSun), 0.) * .8 * t; }
  else if (kind < 6.5) { /* an eye: lids, a dark wet rim, then iris and pupil */
    vec2 q = vUv; float slit = vPart.z, blink = smoothstep(.985, .995, sin(uTime * .9 + uCoat2.y)) , open = vPart.w * (1. - .9 * blink), hi = open * (.56 - .52 * q.x * q.x) - .07 * q.x - q.y, lo = q.y + open * (.46 - .50 * q.x * q.x) + .05 * q.x, e = min(hi, lo), r = length(q), in_ = smoothstep(-.01, .03, e), rim = smoothstep(.17, .07, abs(e + .05));
    vec4 fb = texture(uNoise, vec2(atan(q.y, q.x) * .9, r * .5)); float pu = mix(length(q) - .19, length(vec2(q.x * 3.6, q.y * .80)) - .27, slit), ir = smoothstep(.56, .50, r); vec3 iris = base * (.55 + .85 * fb.g) * mix(1.25, .40, smoothstep(.20, .54, r)); iris = mix(iris, base * vec3(1.35, 1.2, .8), .5 * smoothstep(.30, .16, r)); vec3 ball = mix(vec3(.10, .065, .045), iris, ir); ball = mix(ball, vec3(.004), smoothstep(.02, -.02, pu)); ball *= .35 + .65 * smoothstep(.0, .22, hi);
    alb = mix(vAux * (.80 + .4 * n2.r) * (.75 + .25 * smoothstep(.0, .4, abs(e))), vec3(.020, .013, .010), rim); alb = mix(alb, ball, in_); gloss = mix(.02, .16, in_); ao = mix(1., .85, in_); emis += (vec3(1.0, .97, .90) * smoothstep(.085, .045, length(q - vec2(-.13, .17))) * 1.5 + vec3(.45, .55, .65) * .35 * smoothstep(.10, .02, length(q - vec2(.15, -.17)))) * in_ * (1. - .4 * uDusk) + iris * ir * in_ * (.05 + uDusk * .5) * smoothstep(.0, .03, pu); }
  else { vec4 k = texture(uNoise, o.zy * 26. + o.x * 19.); alb = base * (.72 + .5 * k.g); N = normalize(N + (vec3(k.b, .5, k.a) - .5) * .8); gloss = .045; }
  if (uCoat2.x > .01 && kind < 1.5) { float line = exp(-abs(o.y + .015 + .02 * sin(o.z * 9.)) * 95.), dotz = smoothstep(.84, .93, n2.g) * .9, seg = .5 + .5 * sin(uTime * 2.4 - o.z * 16.); emis += uGlowC * uCoat2.x * (line * (.5 + 1.6 * seg) + dotz * (.7 + .8 * sin(uTime * 1.7 + n1.r * 30.)) + .10 * pow(max(abs(1. - max(dot(N, V), 0.)), 1e-5), 2.)); }
  float nv = max(dot(N, V), 0.); if (kind < 1.5) emis += (alb * 1.2 + .02) * uSky[2] * uCoat.x * .22 * pow(max(1. - nv, 1e-5), 3.) * (1. - uDusk * .7);
  emis += uStudio * pow(max(1. - nv, 1e-5), 2.4) * (.35 + .65 * smoothstep(-.3, .6, N.y)) + uStudio.zyx * .55 * pow(max(abs(1. - nv), 1e-5), 2.) * smoothstep(.0, .8, -N.x);
  ${AURA}`;

export interface BeastSkin extends Omit<Skin, 'camo' | 'worn'> { size: number; /** How loose hair is lagging: sideways, up, back, and on end. */ sway: Vector4 }
let born = 0;
const EYE_AT = new Vector3();
export function beastSkin(g: BufferGeometry, bones: Bones, unit: number, look: CoatLook, setting: Setting): BeastSkin {
  const swim = new Vector4(), act = new Vector4(), dir = new Vector4(), sway = new Vector4(0, 0, 0, 0), veil = new Vector4(0, 0, 0, 0) /* a bare Vector4 has w = 1, which is an aura at full strength */, V = (a: [number, number, number]) => new Vector3(...a), furW = { value: 1 }, cuts = g.userData.cuts as number[] | undefined;
  const m = usePart(seaMaterial({ coat: true,
    side: DoubleSide, vhead: VHEAD, local: LOCAL, fhead: FHEAD, frag: `${FRAG} ${setting === 'era' ? GLOW_LAND : GLOW_SEA} ${ERA_FRAG}`, fog: setting === 'era' ? 'air(c, vW)' : setting === 'studio' ? 'c' : undefined, noShadow: setting === 'studio',
    uniforms: { ...eraUniforms, uSwim: { value: swim }, uAct: { value: act }, uDir: { value: dir }, uVeil: { value: veil }, uSway: { value: sway }, uFurW: furW, uBones: { value: new Vector4(bones.neck[0], bones.neck[1], bones.tail[0], bones.tail[1]) }, uFrame: { value: { x: unit, y: bones.neck[2] } }, uCoat: { value: new Vector4(look.fur ?? 0, look.scales ?? 0, look.stripes ?? 0, look.spots ?? 0) }, uCoat2: { value: new Vector4(look.glow ?? 0, (born++ * 2.4) % 6.28, look.freq ?? 34, look.wet ?? 0) }, uMark: { value: V(look.mark ?? [0.03, 0.025, 0.02]) }, uGlowC: { value: V(look.light ?? [0.2, 1.6, 1.7]) }, uStudio: { value: setting === 'studio' ? V([0.40, 1.10, 1.40]) : V([0, 0, 0]) } },
  }));
  m.defines.PAINT = String(look.paint ?? 0); if (lightFur()) m.defines.LIGHT_FUR = ''; if (cuts) m.alphaToCoverage = true;
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.rotation.order = 'YXZ';
  /* The further off it is, the fewer and wider the cards of its coat. The geometry is shared, so this is settled afresh before every draw. */
  if (cuts) mesh.onBeforeRender = (_r, _s, cam) => { const n = cuts.length - 1, far = EYE_AT.setFromMatrixPosition(cam.matrixWorld).distanceTo(mesh.position) / (unit * mesh.scale.x), k = Math.min(1, Math.max(0.10, 3.2 / Math.max(far, 0.01))), i = Math.round(n * k); g.setDrawRange(0, cuts[i]); furW.value = Math.min(2.6, 1 / Math.sqrt(k)); m.uniformsNeedUpdate = true; };
  return { mesh, swim, act, dir, veil, sway, shadow: unit * 0.26, size: unit };
}
