/** Small GLSL building blocks every animal skin is assembled from. */

/** Part ids shared by geometry and shaders. */
export const BODY = 0, PEC = 1, DORSAL = 2, FLUKE = 3, EYE = 4, LEG = 5, CLAW = 6, DACTYL = 7, STALK = 8, ARM = 9, WEB = 10;

export interface SkinDef { local: string; frag: string; shadow: number; /** Lace wings: blended, but still writes depth. */ clear?: boolean; doubleSide?: boolean }

/** Spine wave: amplitude grows tailward, normals follow the slope. `ax` = axis of the beat. */
export const spine = (z0: number, L: number, ax: 'x' | 'y', k: string, amp: string) => `
  { float s = clamp((p.z - ${z0.toFixed(3)}) / ${L.toFixed(3)}, 0., 1.15), A = uSwim.y * ${amp} * ${L.toFixed(3)}, ph = uSwim.x - s * ${k}; float g = .05 + .95 * pow(max(s, 1e-5), 2.1); float o = A * g * sin(ph) , sl = A * (2. * pow(max(s, 1e-5), 1.1) * sin(ph) - g * ${k} * cos(ph)) / ${L.toFixed(3)};
    p.${ax} += o; n.z -= sl * n.${ax}; float tb = uSwim.z * s * s * ${(L * 0.16).toFixed(3)}; p.x += tb; n.z -= uSwim.z * s * .32 * n.x; }`;
/** uSwim: x phase, y amplitude, z turn flex, w bank. uAct: x ability 0..1, y snap, jaw or wing tuck, z energised, w wetness (crab: stride). */
export const HEAD = `uniform vec4 uSwim; uniform vec4 uAct;`;
export const flap = (up: string) => `if (aPart.x > .5 && aPart.x < 1.5) { float s = aPart.y; ${up} }`;
/** uVeil: x how far the body has taken on the colours behind it, y the sheen of a well-known animal. */
export const VEIL = 'uniform vec4 uVeil;';
export const AURA = `if (uVeil.x > .001) { vec4 q = texture(uNoise, vW.xz * .23 + vW.y * .31), q2 = texture(uNoise, vO.zy * 2.7 + vO.x * 1.3); vec3 reef = mix(vec3(.50, .38, .24), vec3(.12, .24, .20), smoothstep(.36, .64, q.r)); reef = mix(reef, vec3(.62, .55, .44), smoothstep(.58, .72, q2.g)) * (.7 + .6 * q2.r); alb = mix(alb, reef, uVeil.x * .94); emis = mix(emis, reef * .10, uVeil.x) + vec3(.55, .42, .22) * uVeil.x * (.10 + .10 * sin(uTime * 5. + vW.y * 14.)) * pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.); gloss *= 1. - uVeil.x * .8; }
  if (uVeil.y > .001) { float rim = 1. - max(dot(N, V), 0.); emis += (.5 + .5 * cos(6.283 * (vec3(.0, .33, .67) + rim * 1.2 + uTime * .09))) * uVeil.y * .55 * pow(max(rim, 1e-5), 2.6); }
  emis += mix(BIO, SOLAR, .5 + .5 * sin(vW.y * 9. + uTime * 3.)) * uAct.z * (1. - uVeil.x * .94) * (.10 + 1.1 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 2.6));`;
export const EYES = `if (vPart.x > 3.5 && vPart.x < 4.5) { alb = vec3(.012, .010, .012); gloss = 2.2; sss = 0.; }`;
/** A body fresh out of the sea: a running film of water with bright beads in it. */
export const WET = `if (uAct.w > .01) { vec4 run = texture(uNoise, vO.zy * vec2(1.1, .35) + vec2(uTime * .16, uTime * .07) + vO.x * .3); float bead = smoothstep(.70, .84, texture(uNoise, vO.zy * 3.1 + vO.x * 1.7).g); N = normalize(N + vec3(run.b - .5, 0., run.a - .5) * .07 * uAct.w); gloss = mix(gloss, 1.25, uAct.w); alb *= mix(1., .86, uAct.w);
  float sheen = pow(max(dot(N, (uSun + V) / max(length(uSun + V), 1e-4)), 1e-5), 34.); emis += uSky[3] * uAct.w * (sheen * .55 + bead * (.04 + sheen * 1.6) + .16 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.)); }`;
