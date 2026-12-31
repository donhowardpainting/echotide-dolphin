/** Small GLSL building blocks every animal skin is assembled from. */

/** Part ids shared by geometry and shaders. */
export const BODY = 0, PEC = 1, DORSAL = 2, FLUKE = 3, EYE = 4, LEG = 5, CLAW = 6, DACTYL = 7, STALK = 8, ARM = 9, WEB = 10;

export interface SkinDef { local: string; frag: string; shadow: number; /** Lace wings: blended, but still writes depth. */ clear?: boolean; doubleSide?: boolean; /** Uses `aPivA` and `aPivB`. */ pivots?: boolean; /** GLSL functions for the vertex stage. */ vfn?: string }

/**
 * Tools for painting skin. `bumpy` turns a height in metres into a leaning normal and fades out before `feat`, the size of the
 * detail, gets smaller than the pixels. `cells` is a Voronoi pattern: distance to the nearest edge, the way out from the middle
 * of the cell, and a number of its own. `ball` paints an eye on a black bead: q runs -1..1 across it. `lids` is the skin round it.
 */
export const KIT = `
vec3 bumpy(vec3 N, float h, float feat){ vec3 dx = dFdx(vW), dy = dFdy(vW), a = cross(dy, N), b = cross(N, dx); float det = dot(dx, a), k = 1. - smoothstep(.18, .60, max(length(dx), length(dy)) / feat); if (abs(det) < 1e-14 || k <= 0.) return N; vec3 g = (dFdx(h) * a + dFdy(h) * b) / det; float l = length(g); g *= min(1., .55 / max(l, 1e-5)) * (1. - smoothstep(.8, 1.7, l)); /* a cliff is the edge of a scale, not a slope */ return normalize(N - g * k); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
vec4 cells(vec2 p){ vec2 id = floor(p), f = p - id, m = vec2(0.), w = vec2(0.); float d = 9., e = 9.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(i, j), k = o + .15 + .70 * vec2(h21(id + o), h21(id + o + 57.3)) - f; float q = dot(k, k); if (q < d) { e = d; d = q; m = k; w = id + o; } else if (q < e) e = q; } return vec4(sqrt(e) - sqrt(d), -m, h21(w + 9.1)); }
/* overlapping scallops, tips towards +y: height in x, shaft in y, distance to the hem in z, a number of its own in w */
vec4 scallop(vec2 p){ vec4 o = vec4(0., 0., 1., 0.); float row = floor(p.y); for (int i = 1; i >= 0; i--) { float r = row - float(i), x = p.x + .5 * mod(r, 2.), c = floor(x), u = x - c - .5, v = p.y - r, hem = 1.36 - 1.7 * u * u - v; if (hem > 0.) { o = vec4(min(1., v * .75) * (1. - .8 * u * u) - .0 * hem, u, hem, h21(vec2(c, r))); break; } } return o; }
void ball(vec2 q, vec3 iris, float pupil, float slit, inout vec3 alb, inout float gloss, inout vec3 emis){ float r = length(q), pu = length(q * vec2(slit, 1.)); float a = atan(q.y, q.x + 1e-5); alb = iris * (.55 + .6 * texture(uNoise, vec2(a * .8, r * .12)).r) * (1. - .55 * smoothstep(.42, .74, r)); alb = mix(vec3(.004), alb, smoothstep(pupil, pupil + .09, pu)); alb = mix(alb, vec3(.006), smoothstep(.70, .82, r)); gloss = .8; emis += vec3(1., .98, .94) * (smoothstep(.17, .07, length(q - vec2(-.26, .30))) * .85 + smoothstep(.10, .04, length(q - vec2(.24, -.26))) * .18); }
void lids(vec2 q, vec3 skin, vec3 ring, inout vec3 alb, inout vec3 N, inout float ao){ float r = length(q * vec2(.92, 1.08)); alb = mix(alb, skin, smoothstep(2.3, 1.5, r)); alb = mix(alb, ring, smoothstep(1.42, 1.18, r)); ao *= 1. - .45 * smoothstep(1.7, 1.05, r); }
/* fine scratches running along x */ float rakes(vec2 p){ vec4 n = texture(uNoise, p * vec2(.13, .9)); return smoothstep(.70, .78, n.g) * smoothstep(.45, .6, texture(uNoise, p * .37 + .4).r); }`;

/** Spine wave: amplitude grows tailward, normals follow the slope. `ax` = axis of the beat. */
export const spine = (z0: number, L: number, ax: 'x' | 'y', k: string, amp: string) => `
  { float s = clamp((p.z - ${z0.toFixed(3)}) / ${L.toFixed(3)}, 0., 1.15), A = uSwim.y * ${amp} * ${L.toFixed(3)}, ph = uSwim.x - s * ${k}; float g = .05 + .95 * pow(max(s, 1e-5), 2.1); float o = A * g * sin(ph) , sl = A * (2. * pow(max(s, 1e-5), 1.1) * sin(ph) - g * ${k} * cos(ph)) / ${L.toFixed(3)};
    p.${ax} += o; n.z -= sl * n.${ax}; float tb = uSwim.z * s * s * ${(L * 0.16).toFixed(3)}; p.x += tb; n.z -= uSwim.z * s * .32 * n.x; }`;
/** uSwim: x phase, y amplitude, z turn flex, w bank. uAct: x ability 0..1, y snap, jaw or wing tuck, z energised, w wetness (crab: stride). */
export const HEAD = `uniform vec4 uSwim; uniform vec4 uAct;`;
export const flap = (up: string) => `if (aPart.x > .5 && aPart.x < 1.5) { float s = aPart.y; ${up} }`;
/** uVeil: x how far the body has taken on the colours behind it, y the sheen of a well-known animal, z which aura is worn (1 tidal, 2 ember, 3 biolume, 4 starlight, 5 compass; and ten times the colour of skin on top: 1 coral, 2 midnight, 3 pearl, 4 gold) and w how strongly. */
export const VEIL = 'uniform vec4 uVeil;';
export const AURA = `if (uVeil.x > .001) { vec4 q = texture(uNoise, vW.xz * .23 + vW.y * .31), q2 = texture(uNoise, vO.zy * 2.7 + vO.x * 1.3); vec3 reef = mix(vec3(.50, .38, .24), vec3(.12, .24, .20), smoothstep(.36, .64, q.r)); reef = mix(reef, vec3(.62, .55, .44), smoothstep(.58, .72, q2.g)) * (.7 + .6 * q2.r); alb = mix(alb, reef, uVeil.x * .94); emis = mix(emis, reef * .10, uVeil.x) + vec3(.55, .42, .22) * uVeil.x * (.10 + .10 * sin(uTime * 5. + vW.y * 14.)) * pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.); gloss *= 1. - uVeil.x * .8; }
  if (uVeil.y > .001) { float rim = 1. - max(dot(N, V), 0.); emis += (.5 + .5 * cos(6.283 * (vec3(.0, .33, .67) + rim * 1.2 + uTime * .09))) * uVeil.y * .55 * pow(max(rim, 1e-5), 2.6); }
  if (uVeil.z > 9.5) { float sk = floor(uVeil.z * .1 + .01), lum = dot(alb, vec3(.30, .59, .11)), rim = pow(max(1. - max(dot(N, V), 0.), 1e-5), 2.4), keep = 1. - uVeil.x * .94; vec3 tint = sk < 1.5 ? vec3(1.15, .36, .38) : sk < 2.5 ? vec3(.10, .13, .42) : sk < 3.5 ? .82 + .22 * cos(6.283 * (vec3(.0, .33, .67) + rim + vO.z * .6)) : vec3(1.25, .74, .14);
    alb = mix(alb, tint * (.16 + .80 * lum), .78 * keep); emis += tint * rim * (sk > 3.5 ? .26 : .18) * keep; gloss = mix(gloss, max(gloss, sk > 2.5 ? .85 : .5), keep); }
  if (uVeil.w > .001) { float ed = 1. - max(dot(N, V), 0.), rm = pow(max(ed, 1e-5), 2.1), fl = texture(uNoise, vO.zy * .8 + vec2(uTime * .06, vO.x)).g; vec3 au = vec3(0.); float az = mod(uVeil.z, 10.);
    if (az < 1.5) au = vec3(.16, .92, 1.) * (rm * .8 + .30 * smoothstep(.62, .82, fl)) * (.8 + .3 * sin(uTime * 1.4 + vW.x * 3.));
    else if (az < 2.5) au = mix(vec3(1.3, .22, .03), vec3(1.4, .85, .18), fl) * (rm * 1.1 + .55 * smoothstep(.66, .86, fl)) * (.8 + .25 * sin(uTime * 7. + vW.y * 9.));
    else if (az < 3.5) au = mix(vec3(1., .22, .80), vec3(.20, .90, 1.), .5 + .5 * sin(uTime * 1.1 + vO.x * 6. + vO.y * 4.)) * (rm + .45 * smoothstep(.58, .74, fl)) * (.45 + .85 * pow(max(.5 + .5 * sin(uTime * 2.6), 1e-5), 3.));
    else if (az > 4.5) { float an = atan(vO.x, vO.z) + uTime * .35, pt = pow(max(.5 + .5 * cos(an * 4.), 1e-5), 9.), ln = smoothstep(.90, .98, sin((vO.z + vO.y * .4) * 7. - uTime * 1.1)); au = mix(vec3(.05, .62, .58), vec3(1.25, .86, .32), clamp(pt + ln, 0., 1.)) * (rm * .95 + .55 * pt * (.3 + ed) + .22 * ln); }
    else { au = (.5 + .5 * cos(6.283 * (vec3(.0, .33, .67) + ed * 1.5 + uTime * .13))) * rm * 1.25; au += vec3(1., .96, .86) * smoothstep(.86, .95, texture(uNoise, vO.zy * 5.3 + vO.x * 3.1).g) * (.5 + .5 * sin(uTime * 5. + vO.x * 90.)) * 1.6; }
    emis += au * uVeil.w * (1. - uVeil.x * .94); }`;
/** A body charged with energy. In the sea it burns cyan and gold; on land it is only a warm light along the edges. */
export const GLOW_SEA = `emis += mix(BIO, SOLAR, .5 + .5 * sin(vW.y * 9. + uTime * 3.)) * uAct.z * (1. - uVeil.x * .94) * (.10 + 1.1 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 2.6));`;
export const GLOW_LAND = `emis += vec3(1., .72, .38) * uAct.z * (1. - uVeil.x * .94) * (.03 + .55 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.2));`;
export const EYES = `if (vPart.x > 3.5 && vPart.x < 4.5) { alb = vec3(.012, .010, .012); gloss = 2.2; sss = 0.; }`;
/** A body fresh out of the sea: a running film of water with bright beads in it. */
export const WET = `if (uAct.w > .01) { vec4 run = texture(uNoise, vO.zy * vec2(1.1, .35) + vec2(uTime * .16, uTime * .07) + vO.x * .3); float bead = smoothstep(.70, .84, texture(uNoise, vO.zy * 3.1 + vO.x * 1.7).g); N = normalize(N + vec3(run.b - .5, 0., run.a - .5) * .07 * uAct.w); gloss = mix(gloss, 1.25, uAct.w); alb *= mix(1., .86, uAct.w);
  float sheen = pow(max(dot(N, (uSun + V) / max(length(uSun + V), 1e-4)), 1e-5), 34.); emis += uSky[3] * uAct.w * (sheen * .55 + bead * (.04 + sheen * 1.6) + .16 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 3.)); }`;
