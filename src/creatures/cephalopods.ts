import type { BufferGeometry } from 'three';
import { TAU } from '../core/math';
import { Geo, mirror, type Section, type Station } from './Geo';
import { ARM, BODY, EYE, PEC, WEB, type SkinDef } from './skinkit';

/**
 * Octopus, squid and giant squid. All three face -z with the mantle and trail their arms along +z. Arms are stored as straight
 * unit tubes (x, y = cross-section, z = 0..1 along the arm) and bent entirely in the vertex shader, so one set of curves covers
 * streaming, flaring, walking and curling. aPart for an arm = (ARM, 0..1 along it, angle round the mouth, length in metres).
 */
type Ceph = 'octopus' | 'squid' | 'giant-squid';
interface Plan { /** Mantle and head profile. */ body: Station[]; tip: number; /** Where the head begins, and where the arms leave it. */ neck: number; mouth: number; ring: number; arm: number; thick: number; tentacle: number; eye: [x: number, y: number, z: number, r: number]; fin?: Section[] }

const PLAN: Record<Ceph, Plan> = {
  octopus: {
    tip: -0.50, neck: -0.07, mouth: 0.08, ring: 0.060, arm: 0.86, thick: 0.047, tentacle: 0, eye: [0.094, 0.056, 0.000, 0.033],
    body: [[-0.50, 0.012, 0.012, 0.012, 0.02], [-0.485, 0.062, 0.060, 0.055, 0.02], [-0.42, 0.122, 0.122, 0.104, 0.030], [-0.31, 0.160, 0.158, 0.128, 0.026], [-0.20, 0.150, 0.146, 0.118, 0.014], [-0.11, 0.114, 0.110, 0.094, 0.002], [-0.03, 0.106, 0.102, 0.088, 0], [0.04, 0.100, 0.092, 0.086, 0], [0.09, 0.078, 0.074, 0.074, 0], [0.12, 0.020, 0.020, 0.020, 0]],
  },
  squid: {
    tip: -0.80, neck: 0.03, mouth: 0.20, ring: 0.040, arm: 0.40, thick: 0.017, tentacle: 0.78, eye: [0.070, 0.004, 0.105, 0.032],
    body: [[-0.80, 0.004, 0.004, 0.004], [-0.77, 0.024, 0.022, 0.022], [-0.66, 0.062, 0.056, 0.056], [-0.48, 0.098, 0.090, 0.090], [-0.26, 0.116, 0.108, 0.108], [-0.06, 0.112, 0.106, 0.106], [0.015, 0.104, 0.098, 0.098], [0.032, 0.070, 0.064, 0.064], [0.07, 0.074, 0.060, 0.060], [0.11, 0.078, 0.060, 0.060], [0.17, 0.062, 0.052, 0.052], [0.22, 0.040, 0.038, 0.038], [0.24, 0.010, 0.010, 0.010]],
    fin: [[[0.050, 0.012, -0.745], [0.092, 0.012, -0.300], 0.016], [[0.140, 0.012, -0.660], [0.150, 0.012, -0.355], 0.012], [[0.235, 0.012, -0.575], [0.225, 0.012, -0.440], 0.007], [[0.285, 0.012, -0.520], [0.282, 0.012, -0.500], 0.002]],
  },
  'giant-squid': {
    tip: -4.6, neck: 0.10, mouth: 1.05, ring: 0.22, arm: 3.3, thick: 0.135, tentacle: 7.0, eye: [0.44, 0.03, 0.50, 0.235],
    body: [[-4.6, 0.02, 0.02, 0.02], [-4.48, 0.11, 0.10, 0.10], [-3.9, 0.32, 0.29, 0.29], [-2.9, 0.52, 0.48, 0.48], [-1.7, 0.64, 0.60, 0.60], [-0.5, 0.62, 0.58, 0.58], [0.04, 0.57, 0.54, 0.54], [0.12, 0.38, 0.35, 0.35], [0.30, 0.42, 0.35, 0.35], [0.52, 0.46, 0.36, 0.36], [0.82, 0.38, 0.32, 0.32], [1.08, 0.24, 0.23, 0.23], [1.18, 0.05, 0.05, 0.05]],
    fin: [[[0.20, 0.06, -4.40], [0.46, 0.06, -2.55], 0.08], [[0.62, 0.06, -4.05], [0.74, 0.06, -2.80], 0.06], [[1.05, 0.06, -3.70], [1.03, 0.06, -3.15], 0.035], [[1.26, 0.06, -3.48], [1.25, 0.06, -3.40], 0.008]],
  },
};

function build(p: Plan): BufferGeometry {
  const g = new Geo(), octo = !p.tentacle, big = p.tip < -2; g.loft(p.body, big ? 96 : 72, big ? 44 : 36, [BODY, 0, 0, 0]);
  if (p.fin) g.foil(p.fin, 22, 10, [PEC, 0, 0, 1]).foil(mirror(p.fin), 22, 10, [PEC, 0, 0, -1]);
  const [ex, ey, ez, er] = p.eye; for (const s of [-1, 1]) { g.blob([s * ex * 0.9, ey, ez], [er * 1.12, er * 1.3, er * 1.3], 12, 16, [BODY, 0.5, 0, 0]); g.blob([s * ex, ey, ez], [er * 1.22, er, er], 16, 20, [EYE, 0, 0, s]); }
  const along = (n: number, r: (s: number) => number): [[number, number, number][], number[]] => { const pts: [number, number, number][] = [], rad: number[] = []; for (let i = 0; i <= n; i++) { const s = i / n; pts.push([0, 0, s]); rad.push(p.thick * r(s)); } return [pts, rad]; };
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, [pts, rad] = along(34, (s) => Math.pow(1 - s, octo ? 0.85 : 0.75) * 0.97 + 0.03); g.tube(pts, rad, 10, [ARM, 0, a, p.arm * (octo ? 1 : 0.88 + 0.12 * Math.cos(i * 2.1))]); }
  if (p.tentacle) for (const a of [0.12, Math.PI - 0.12]) { const [pts, rad] = along(64, (s) => (s < 0.82 ? 0.52 - 0.12 * s : 0.42 + 0.62 * Math.sin(Math.PI * Math.min(1, (s - 0.82) / 0.175)) ** 0.8)); g.tube(pts, rad, 10, [ARM, 0, a, p.tentacle]); }
  if (octo) { // the web: a skirt between the arms, stored as (angle, 0, s) and bent along with them; both faces are drawn
    const seg = 64, rows = 9, at = g.n; for (let i = 0; i < rows; i++) for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, s = (i / (rows - 1)) * (0.27 - 0.08 * Math.cos(a * 8)); g.v(0, 0, s, j / seg, i / (rows - 1), [WEB, s, a, p.arm]); }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) { const a = at + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; g.idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  }
  return g.build();
}
export const CEPH_GEO: Record<Ceph, () => BufferGeometry> = { octopus: () => build(PLAN.octopus), squid: () => build(PLAN.squid), 'giant-squid': () => build(PLAN['giant-squid']) };

const f = (v: number) => v.toFixed(4);
/**
 * uSwim: x stroke phase, y mantle squeeze 0..1, z turn flex, w bank. uAct: x ability, y stance (0 streaming, 1 arms on the ground),
 * z energised, w stride. uDir.x: speed over cruise. vBend carries distance along an arm in metres to the fragment stage.
 */
const local = (p: Plan) => `
  if (aPart.x > 8.5) {
    float s = aPart.y, len = aPart.w, st = uAct.y, id = aPart.z * 2.7, tent = step(${f(p.arm * 1.05)}, len), web = step(9.5, aPart.x), run = clamp(uDir.x, 0., 1.4);
    float az = aPart.z + st * uAct.w * .20 * sin(uSwim.x + id * 2.) * (1. - web); vec3 R = vec3(cos(az), sin(az), 0.), B = vec3(-sin(az), cos(az), 0.), Z = vec3(0., 0., 1.);
    vec3 C = R * ${f(p.ring)} * mix(1., .55, tent) + Z * ${f(p.mouth)}, T = Z, Nr = R, Bn = B; float flare = mix(.62, .13, clamp(run, 0., 1.)) * (1. - uSwim.y * .75);
    for (int i = 0; i <= 14; i++) { float q = i == 14 ? s : (float(i) + .5) / 14. * s;
      float swell = sin(uSwim.x - q * 5.5 + id), idle = sin(uTime * .8 + id * 3. - q * 4.);
      float b0 = mix(flare * (1.15 - 1.5 * q) + (.10 * swell + .16 * idle * (1. - .6 * run)) * smoothstep(0., .4, q), .03 + .07 * sin(uSwim.x * .5 - q * 7. + id) + .05 * idle, tent);
      float b1 = mix(.45, 1.60, smoothstep(0., .24, q)) + .26 * uAct.w * sin(uSwim.x + id * 2. - q * 4.) * q + .05 * idle * q + pow(max(q, 1e-5), 4.) * (.9 + 1.5 * (.5 + .5 * sin(id * 5. + uTime * .45)));
      float g0 = .10 * idle * q, g1 = (.55 * sin(id * 7.) + .35 * idle + .3 * uAct.w * swell) * q; float be = mix(b0, b1, st), ga = mix(g0, g1, st) * (1. - web);
      vec3 O = cos(ga) * R + sin(ga) * B; T = cos(be) * Z + sin(be) * O; Nr = -sin(be) * Z + cos(be) * O; Bn = -sin(ga) * R + cos(ga) * B; if (i < 14) C += T * (len * s / 14.); }
    C.x += uSwim.z * (1. - st) * s * s * len * .34; vBend = s * len;
    if (web > .5) { p = C; n = Nr; } else { vec2 q = p.xy; vec3 m = n; p = C - Bn * q.x + Nr * q.y; n = -Bn * m.x + Nr * m.y + T * m.z; }
  } else {
    float tipZ = ${f(p.tip)}, neck = ${f(p.neck)}, u = clamp((p.z - tipZ) / (neck - tipZ), 0., 1.), bag = sin(3.1416 * pow(max(u, 1e-5), .8)) * step(p.z, neck);
    if (aPart.x < .5 || aPart.x > 3.5) p.xy *= 1. + bag * (.10 - .24 * uSwim.y + .025 * sin(uTime * 1.9)); 
    if (aPart.x > .5 && aPart.x < 1.5) { float d = aPart.y; float wv = sin(uSwim.x * 1.3 + p.z * ${f(5 / Math.abs(p.tip))} * 2.) ; p.y += d * d * ${f(Math.abs(p.tip) * 0.13)} * wv; n.z -= d * .5 * cos(uSwim.x * 1.3 + p.z * ${f(10 / Math.abs(p.tip))}); }
    float back = max(0., neck - p.z); p.x += uSwim.z * back * back * ${f(0.10 / Math.abs(p.tip))} * -1.;
    if (uAct.y > .001 && p.z < neck) { float a = -uAct.y * .92 * smoothstep(0., .16, back), c = cos(a), s = sin(a); vec2 q = vec2(p.y, p.z - neck); q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y); p.y = q.x; p.z = q.y + neck; n.yz = vec2(c * n.y + s * n.z, -s * n.y + c * n.z); }
  }`;

/** Suckers: two rows of pale rings down the inside of every arm. Sets `inner` (0..1) and `cup` (0..1). */
const suckers = (p: Plan, per: number) => `float rad = ${f(p.thick)} * (pow(max(1. - vPart.y, 1e-5), .8) + .04); float inner = smoothstep(.15, .62, -vO.y / rad), cup = 0.; if (vPart.x < 9.5) { vec2 c = vec2(abs(vO.x / rad) - .42, fract(vBend * ${f(per)}) - .5); c.y *= .9; float r = length(c); cup = smoothstep(.40, .33, r) * inner; alb = mix(alb, PALE, inner * .85); alb = mix(alb, PALE * 1.12, cup); alb *= 1. - .55 * smoothstep(.17, .10, r) * inner - .30 * smoothstep(.05, .0, abs(r - .40)) * inner; }`;
/** An eye with a real iris. `pupil` is an expression over q (y up the head, x along the body), true size 1 at the rim. */
const iris = (p: Plan, colour: string, pupil: string, extra = '') => `if (vPart.x > 3.5 && vPart.x < 4.5) { vec2 q = vec2(vO.z - ${f(p.eye[2])}, vO.y - ${f(p.eye[1])}) / ${f(p.eye[3])}; float r = length(q); alb = mix(${colour}, ${colour} * .35, smoothstep(.45, .85, r)) * (.8 + .4 * texture(uNoise, vec2(atan(q.y, q.x) * .5, r * .2)).r); alb = mix(alb, vec3(.012), max(${pupil}, smoothstep(.84, .92, r))); gloss = .8; sss = 0.; emis += vec3(1., .98, .94) * smoothstep(.20, .10, length(q - vec2(-.30, .34))) * .8; ${extra} } else if (vPart.x < .5) { vec2 q = vec2(vO.z - ${f(p.eye[2])}, vO.y - ${f(p.eye[1])}) / ${f(p.eye[3])}; float r = length(q); if (abs(vO.x) > ${f(p.eye[0] * 0.55)}) { alb *= 1. - .65 * smoothstep(1.55, 1.05, r); ao *= 1. - .3 * smoothstep(1.6, 1.0, r); } }`;

export const CEPH_SKIN: Record<Ceph, SkinDef> = {
  octopus: { shadow: 0.42, local: `p = mix(aPivA, p, uCamo[1].w * (.90 + .10 * sin(uTime * 1.7 + position.z * 30.))); ${local(PLAN.octopus)}`,
    frag: `const vec3 PALE = vec3(.93, .74, .62); vec2 uvA = vPart.x > 8.5 ? vec2(vBend * 1.6 + vPart.z, vO.x * 9.) : vec2(atan(abs(vO.x), vO.y - .02) * .26, vO.z * 1.7); vec4 n1 = texture(uNoise, uvA * 1.7), n2 = texture(uNoise, uvA * 7.1 + .3); vec3 brick = vec3(.46, .085, .040), orange = vec3(.88, .31, .105);
      alb = mix(brick, orange, smoothstep(.30, .68, n1.r * .7 + n2.g * .35)); alb = mix(alb, vec3(.24, .045, .035), smoothstep(.58, .74, n1.g) * .6); alb = mix(alb, PALE, smoothstep(.74, .84, n2.g) * .55); N = normalize(N + (vec3(n2.b, n2.r, n2.a) - .5) * .75);
      if (vPart.x > 8.5) { ${suckers(PLAN.octopus, 24)} } if (vPart.x > 9.5) { alb = mix(alb, orange * 1.05, .4); sss = .7; }
      /* startled skin blanches, then darkens */ alb = mix(alb, mix(vec3(.10, .025, .03), PALE, smoothstep(.45, .6, n1.r)), clamp(uAct.x, 0., 1.) * .8);
      { /* papillae and chromatophores: warts that catch the light, ringed with dark ink and gold */ vec4 k = cells(uvA * vec2(17., vPart.x > 8.5 ? 3.2 : 17.)); float in_ = 0.; if (vPart.x > 8.5) in_ = smoothstep(.0, .4, -vO.y / .047); float wart = smoothstep(.42, .10, length(k.yz)) * (.35 + .65 * k.w) * (1. - in_), net = smoothstep(.10, .02, k.x) * (1. - in_); alb = mix(alb, alb * vec3(.38, .26, .30), net * .55); alb = mix(alb, vec3(.95, .60, .34), wart * step(.72, k.w) * .55); N = bumpy(N, (.0034 * (.35 + .9 * uCamo[1].w)) * wart * (1. - .75 * uCamo[0].w * (1. - uCamo[1].w)) + .0008 * n2.g, .008);
        if (uCamo[0].w > .001) { /* what it has chosen to be: two colours, and a pattern to lay one on the other with */ vec3 A = uCamo[0].rgb, B = uCamo[1].rgb; vec4 W = uCamo[2]; vec4 m1 = texture(uNoise, uvA * 1.15 + .17), m2 = texture(uNoise, uvA * 4.3 + .6); float mott = smoothstep(.44, .58, m1.g * .6 + m2.r * .4), run = vPart.x > 8.5 ? vBend * 26. : vO.z * 42. + 1.6 * sin(vO.x * 16.), stripe = smoothstep(-.18, .22, sin(run + 1.5 * (m1.r - .5))), slab = smoothstep(.50, .53, m1.r * .72 + m1.b * .28 + .10 * sin(uvA.x * 5.)), ring = vPart.x > 8.5 ? fract(vBend * 7.) : length(fract(uvA * vec2(7., 7.)) - .5) * 1.5, spot = smoothstep(.09, .03, abs(ring - .42));
          float two = mott * W.x + stripe * W.y + slab * W.z + spot * W.w; vec3 c = mix(A, B, clamp(two, 0., 1.)); c *= .80 + .38 * n2.r; c = mix(c, c * .55, smoothstep(.02, .10, W.z) * smoothstep(.030, .0, abs(m1.r * .72 + m1.b * .28 + .10 * sin(uvA.x * 5.) - .50)) * .8); c = mix(c, c * 1.35 + .02, wart * .5); c = mix(c, c * .55, net * .35); alb = mix(alb, c, uCamo[0].w * (1. - in_ * .45)); float beat_ = pow(max(.5 + .5 * sin(uTime * 5.5 - (vPart.x > 8.5 ? vBend * 11. : vO.z * 14.)), 1e-5), 2.); emis += (mix(B, vec3(.12, .75, 1.), .45) * spot * (.35 + 1.5 * beat_) + A * .05) * W.w * uCamo[0].w; } }
      gloss = .40 + .16 * n2.r; sss = max(sss, .22); ao = .82 + .18 * n2.g; ${iris(PLAN.octopus, 'vec3(.95, .62, .14)', 'smoothstep(.30, .22, abs(q.x)) * smoothstep(.72, .62, abs(q.y))')}` },
  squid: { shadow: 0.40, local: local(PLAN.squid),
    frag: `const vec3 PALE = vec3(.96, .88, .86); vec2 uvA = vPart.x > 8.5 ? vec2(vBend * 2. + vPart.z, vO.x * 14.) : vec2(vO.z * 1.2, atan(abs(vO.x), vO.y) * .13); vec4 n1 = texture(uNoise, uvA * 1.1), n2 = texture(uNoise, uvA * 7.3); float back = smoothstep(-.6, .7, vTop);
      vec3 rose = vec3(.80, .30, .27), pearl = vec3(.92, .80, .79); alb = mix(pearl, rose, back * (.55 + .45 * n1.r)); /* chromatophores */ alb = mix(alb, vec3(.42, .055, .075), smoothstep(.60, .74, n2.g) * (.35 + .55 * back)); 
      { vec4 k = cells(uvA * vec2(34., vPart.x > 8.5 ? 5. : 34.)); float r = length(k.yz), open = .13 + .17 * k.w + .05 * sin(uTime * 1.7 + k.w * 40.); float dotc = smoothstep(open, open - .08, r) * (.25 + .75 * back); alb = mix(alb, mix(vec3(.36, .035, .06), vec3(.62, .20, .06), step(.6, fract(k.w * 7.))), dotc * .72); }
      if (vPart.x > .5 && vPart.x < 1.5) { alb = mix(alb, pearl, .45 + .4 * vPart.y); sss = .85; } if (vPart.x > 8.5) { ${suckers(PLAN.squid, 46)} }
      float irid = pow(max(abs(1. - max(dot(N, V), 0.)), 1e-5), 2.); emis += vec3(.10, .34, .36) * irid * .32; float band = pow(max(.5 + .5 * sin(vPart.x > 8.5 ? vBend * 30. - uTime * 16. : vO.z * 26. + uTime * 16.), 1e-5), 3.); emis += mix(BIO, vec3(1., .35, .75), band) * band * uAct.x * 1.1; alb = mix(alb, PALE, uAct.x * .5);
      emis += mix(vec3(.10, .42, .34), vec3(.42, .16, .30), n1.r) * pow(max(dot(N, V), 1e-5), 5.) * .10; N = bumpy(N, .0008 * n2.g, .006); gloss = .60 + .20 * n1.g; sss = max(sss, .40); ${iris(PLAN.squid, 'vec3(.62, .84, .80)', 'smoothstep(.56, .48, r)')}` },
  'giant-squid': { shadow: 2.1, local: local(PLAN['giant-squid']),
    frag: `const vec3 PALE = vec3(.66, .47, .46); vec2 uvA = vPart.x > 8.5 ? vec2(vBend * .32 + vPart.z, vO.x * 2.4) : vec2(vO.z * .22, atan(abs(vO.x), vO.y) * .13); vec4 n1 = texture(uNoise, uvA * 1.1), n2 = texture(uNoise, uvA * 5.1); float back = smoothstep(-.8, .6, vTop);
      vec3 wine = vec3(.150, .014, .026), rust = vec3(.40, .055, .042); alb = mix(rust * 1.25, wine, back * .75); alb = mix(alb, rust, smoothstep(.45, .7, n1.r) * .6); alb = mix(alb, vec3(.62, .42, .40), smoothstep(.66, .80, n2.g * .6 + n1.g * .4) * .40); N = normalize(N + (vec3(n2.b, n2.r, n2.a) - .5) * .45);
      if (vPart.x > 8.5) { ${suckers(PLAN['giant-squid'], 5.5)} } if (vPart.x > .5 && vPart.x < 1.5) sss = .5;
      /* photophores: rows of cold light down the mantle, beads along each arm, brighter with every stroke */
      float beat = .55 + .45 * sin(uTime * 1.6 - (vPart.x > 8.5 ? vBend * 1.4 : -vO.z * 1.4)), lamp = 0.; if (vPart.x < .5 && vO.z < .05) { float a = atan(vO.y, vO.x) * 2.5465; vec2 c = vec2(abs(fract(a) - .5) * length(vO.xy) * .3927, (fract(vO.z * 2.6 + .5 * step(.5, fract(a * .5))) - .5) / 2.6); float r = length(c); float on = step(.52, fract(sin(dot(vec2(floor(a), floor(vO.z * 2.6 + .5 * step(.5, fract(a * .5)))), vec2(12.98, 78.23))) * 43758.5)); lamp = (smoothstep(.034, .014, r) + .22 * smoothstep(.13, .0, r)) * on * (.4 + .6 * back); }
      if (vPart.x > 8.5) { float rd = .135 * (pow(max(1. - vPart.y, 1e-5), .75) + .05); vec2 c = vec2(vO.x / rd, (fract(vBend * 2.2) - .5) * 3.); float r = length(c); lamp = (smoothstep(.34, .16, r) + .25 * smoothstep(.8, .0, r)) * smoothstep(.2, .7, vO.y / rd) * .55; }
      if (vPart.x > .5 && vPart.x < 1.5) lamp = .40 * smoothstep(.80, .99, vPart.y); emis += BIO * lamp * (.55 + .65 * beat + 1.6 * uAct.x + .9 * uSwim.y); float rim = pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.); emis += vec3(.03, .20, .24) * rim * (.7 + 1.5 * uAct.x);
      { float rk = rakes(uvA * vec2(1.6, 3.)); alb = mix(alb, vec3(.60, .40, .38), rk * .45); N = bumpy(N, .010 * n2.g + .006 * n1.g - .004 * rk, .06); } gloss = .50 + .25 * n2.r; sss = max(sss, .16); ${iris(PLAN['giant-squid'], 'vec3(.55, .66, .52)', 'smoothstep(.60, .52, r)', 'emis += BIO * smoothstep(.12, .0, abs(r - .70)) * .8;')}` },
};
