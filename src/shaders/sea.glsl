/* Shared optics: one sky, one body of water, one light model. Needs palette constants. */
uniform float uTime, uEnergy; uniform vec3 uSun, uSunW;
uniform sampler2D uNoise, uCaustic, uShadow; uniform mat4 uShadowM;
uniform vec4 uPulse[4], uPulseC[4], uBlob[10], uLandK, uMood; uniform vec3 uSky[4], uAbsorb, uLand[3]; uniform float uCloud;
#define HAS_SEA
/* What the other scales are doing: [bio, night, abyss, storm], [ember, ice, tropic, aurora], [moon, quake, flash, how much of the living light is plankton: blue, and in the water, not on the rock]. All zero on an ordinary day. */
uniform vec4 uWild[3], uSonar, uSwell; /* x: 0 plain, 1 full, 2 everything. Every extra texture read hides behind it, so a phone pays nothing for them. */ uniform vec4 uFx; uniform float uSonarK;

/* Weather, ash, ice, night and the aurora, laid over whatever sky this place has. */
vec3 wildSky(vec3 c, vec3 d, float h){
  float ice = uWild[1].y, trop = uWild[1].z, storm = uWild[0].w, ember = uWild[1].x, night = uWild[0].y, aur = uWild[1].w, moon = uWild[2].x; vec2 q = d.xz / (h + .22);
  c = mix(c, mix(vec3(.72, .84, .95), vec3(.34, .52, .76), pow(max(h, 1e-5), .6)), ice * .82);
  c = mix(c, c * vec3(1.05, 1.02, .92) + vec3(.34, .13, .10) * exp(-h * 4.5), trop * .85);
  if (storm > .003) { float sp = texture(uNoise, q * .11 + uTime * vec2(.012, .007)).r * .6 + texture(uNoise, q * .33 - uTime * .015).g * .4; c = mix(c, mix(vec3(.035, .048, .060), vec3(.24, .29, .32), smoothstep(.32, .78, sp)) * (.75 + .5 * exp(-h * 5.)), storm * .95); }
  if (ember > .003) { float as = texture(uNoise, q * .09 + uTime * .006).r; c = mix(c, mix(vec3(.10, .025, .015), vec3(.52, .13, .03), smoothstep(.35, .7, as)) + vec3(1.1, .34, .05) * exp(-h * 5.), ember * .88); }
  float dim = max(night, aur * .86); if (dim > .003) { c *= mix(vec3(1.), vec3(.030, .055, .125), dim); vec2 g = d.xz / max(h + .4, .05) * 46., id = floor(g); float r = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5); c += vec3(.8, .9, 1.2) * smoothstep(.11, .0, length(fract(g) - .5)) * step(.95, r) * dim * smoothstep(.04, .3, h) * (1. - storm); }
  if (aur > .003) { for (int i = 0; i < 3; i++) { float k = float(i); vec2 w = q * (.34 + .13 * k) + vec2(k * 3.7, uTime * .010 * (k + 1.)); float n = texture(uNoise, w * .13).r + .30 * (texture(uNoise, w * .31 + uTime * .004).r - .5), ed = abs(n - .5) * (15. - 2. * k), band = pow(max(1. - ed, 1e-5), 1.6), rays = .45 + .75 * texture(uNoise, vec2(dot(q, vec2(.8, .6)) * 1.3 + k, uTime * .02)).g; c += mix(vec3(.10, 1.25, .62), mix(vec3(.62, .22, 1.35), vec3(1.4, .85, .22), step(1.5, k)), smoothstep(.10, .75, h)) * band * rays * smoothstep(.02, .16, h) * aur * 1.15; } }
  if (moon > .02) { vec3 m = normalize(vec3(.30, .40, -.86)); float md = dot(d, m), sz = mix(.9996, .982, moon), disc = smoothstep(sz, sz + (1. - sz) * .10, md); vec3 mp = (d - m * md) * 9.; float cr = texture(uNoise, mp.xy * .35 + mp.z * .2 + .3).r; c = mix(c, vec3(.96, .95, .90) * (.55 + .75 * cr), disc * (1. - storm * .7)); c += vec3(.40, .55, .75) * .35 * moon * pow(max(md, 1e-5), 60.); }
  c += vec3(.75, .85, 1.1) * uWild[2].z * (.35 + .65 * exp(-h * 2.));
  return c * mix(1., .006, uWild[0].z);
}
/* The same moods, on whatever the light falls on. */
vec3 wildLight(vec3 wp){
  vec3 k = mix(vec3(1.), vec3(.090, .155, .34), max(uWild[0].y, uWild[1].w * .62)); k *= mix(vec3(1.), vec3(.46, .54, .60), uWild[0].w); k *= mix(vec3(1.), vec3(1.05, .56, .36), uWild[1].x * .85); k *= mix(vec3(1.), vec3(.90, 1.0, 1.14), uWild[1].y); k *= mix(vec3(1.), vec3(1.12, 1.04, .92), uWild[1].z);
  return (k + vec3(.8, .9, 1.1) * uWild[2].z * .8) * mix(1., .012, uWild[0].z);
}
/* A sound in the dark, painting what it touches: a bright front, then contour lines fading behind it. */
vec3 sonarLit(vec3 wp, vec3 N, vec3 V, vec3 alb){
  if (uSonar.w < 0. || uSonarK < .002) return vec3(0.); float d = distance(wp, uSonar.xyz), f = uSonar.w - d; if (f < -.5) return vec3(0.);
  float front = exp(-f * f * .55), wake = exp(-max(f, 0.) * .034) * uSonarK; vec3 a = abs(N), g = abs(fract(wp * .5) - .5) * 2., wd = fwidth(wp) * 1.6 + .035, l = smoothstep(1. - wd, vec3(1.), g) * (1. - smoothstep(.35, .9, wd));
  float wire = max(max(l.x * (1. - a.x), l.z * (1. - a.z)), l.y * (1. - a.y)), rings = smoothstep(.90, .99, sin(d * 3.1)) * .55, edge = pow(max(abs(1. - max(dot(N, V), 0.)), 1e-5), 2.2);
  return mix(vec3(.16, 1.15, 1.25), vec3(.46, .26, 1.35), smoothstep(8., 62., d)) * (max(front, 0.) * 2.6 * uSonarK + wake * (wire * 1.15 + rings + edge * .85 + .07 + .30 * alb.g));
}

vec3 sky(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uSky[1], uSky[0], pow(max(h, 1e-5), .5));
  c = mix(c, uSky[2], .42 * exp(-h * 9.));
  vec2 q = d.xz / (h + .16);
  float n = texture(uNoise, q * .055 + uTime * .0006).r * .62 + texture(uNoise, q * .17 - uTime * .0009).r * .38;
  float n2 = texture(uNoise, q * .055 + uSun.xz * .012 + uTime * .0006).r;
  float cl = smoothstep(.485, .66, n + uCloud + .05 * exp(-h * 5.)) * smoothstep(.01, .10, h);
  c = mix(c, mix(uSky[1] * vec3(.88, .85, .88) + vec3(.10, .05, .03), vec3(1.12, 1.08, 1.) * mix(vec3(1.), uSky[3] / 1.42, .55), clamp(.62 + (n - n2) * 4.5, 0., 1.)), cl * .92);
  /* high ice cloud, combed out by the wind */
  if (uFx.x > .5) { float ci = texture(uNoise, vec2(dot(q, vec2(.86, .51)) * .016, dot(q, vec2(-.51, .86)) * .085) + uTime * vec2(.0004, .0001)).r * .7 + texture(uNoise, q * .021 + .3).g * .3; c = mix(c, mix(uSky[1], vec3(1.14, 1.10, 1.04) * mix(vec3(1.), uSky[3] / 1.42, .6), .6), smoothstep(.50, .78, ci) * smoothstep(.04, .30, h) * (1. - cl) * .46); }
  float s = max(dot(d, uSun), 0.);
  /* air: a pale band where it is thickest, warmed on the side the sun is on, and a wide soft glow round the sun itself */
  float thick = exp(-h * 15.), side = s * s; c += uSky[2] * thick * (.035 + .15 * side * side) + uSky[3] * vec3(1., .80, .54) * .075 * side * side * (.4 + .6 * exp(-h * 2.4));
  c += vec3(1., .82, .52) * mix(vec3(1.), uSky[3] / 1.45, .6) * (.32 * pow(max(s, 1e-5), 9.) + .5 * pow(max(s, 1e-5), 80.)) + vec3(1., .94, .8) * 26. * smoothstep(.99935, .9997, s);
  if (dot(uWild[0], vec4(1.)) + dot(uWild[1], vec4(1.)) + uWild[2].x + uWild[2].z > .002) c = wildSky(c, d, h);
  return c;
}

float waterLen(vec3 p, vec3 c){
  float L = distance(p, c); if (c.y <= 0. && p.y <= 0.) return L; if (c.y > 0. && p.y > 0.) return 0.;
  float t = abs(p.y) / (abs(p.y) + abs(c.y) + 1e-4); return L * (p.y < 0. ? t : 1. - t);
}
/* In-scattered light looking along d from a given depth. */
vec3 waterCol(vec3 d, float depth){
  float up = d.y * .5 + .5;
  /* Three waters: turquoise under the surface, sapphire below it, and a moody blue-black beyond the light. */
  float sun = exp(-depth * .048 / uMood.w), deep = 1. - exp(-depth * .030 / uMood.w);
  vec3 low = mix(ABYSS * .95, PELAGIC * .55, sun), mid = mix(PELAGIC * vec3(.62, .80, 1.12), mix(PELAGIC * 1.2, SURF * .62, .42), sun), high = mix(PELAGIC * 1.05, SURF * 1.02, sun);
  vec3 c = mix(low, mid, smoothstep(.0, .5, up)); c = mix(c, high, smoothstep(.44, .97, up));
  float s = max(dot(d, uSunW), 0.); c += (SURF * .60 * pow(max(s, 1e-5), 3.5) + mix(SURF, FOAM, .55) * .70 * pow(max(s, 1e-5), 20.)) * (.30 + .70 * sun);
  c *= mix(1.08, .46, deep) * (1. + uEnergy * .16); vec4 a = uWild[0], b = uWild[1]; if (dot(a, vec4(1.)) + dot(b, vec4(1.)) + uWild[2].z < .002) return c;
  /* Colder and greener under ice, warmer in bloom, brown with ash, and by night lit from within. */
  c = mix(c, dot(c, vec3(.3, .5, .2)) * vec3(.62, 1.12, 1.30), b.y * .72); c = mix(c, c * vec3(.80, 1.24, 1.08) + vec3(.02, .07, .05) * up, b.z * .75); c = mix(c, c * vec3(.52, .58, .58) + vec3(.004, .010, .012), a.w * .85); c = mix(c, c * vec3(.62, .42, .34) + vec3(.10, .022, .004) * up, b.x * .7);
  c *= mix(vec3(1.), vec3(.055, .12, .34), max(a.y, b.w * .5)); if (a.x > .003) { float n = texture(uNoise, d.xz * .7 + d.y * .4 + uTime * .006).r; c += mix(vec3(.004, .070, .110), mix(vec3(.055, .012, .120), vec3(.003, .035, .150), uWild[2].w), smoothstep(.42, .62, n)) * a.x * (.45 + .75 * up); }
  c += vec3(.010, .13, .09) * b.w * smoothstep(.45, 1., up) * (.7 + .5 * sin(uTime * .5 + d.x * 5.)); return (c + vec3(.10, .14, .18) * uWild[2].z * up) * mix(1., .006, a.z);
}
vec3 submerge(vec3 col, vec3 wp){
  float L = waterLen(wp, cameraPosition); vec3 d = normalize(wp - cameraPosition);
  if (cameraPosition.y > 0.) {
    vec3 T = exp(-L * vec3(.115, .042, .036)); vec3 c = mix(SURF * .62, PELAGIC * .9, smoothstep(5., 34., -wp.y)); col = mix(c, col, T);
    if (wp.y > -.5) col = mix(sky(normalize(vec3(d.x, .05, d.z))) * .92, col, exp(-distance(wp, cameraPosition) * .0016));
    return col;
  }
  /* Beer-Lambert: red goes first, and faster in dim water, so distance turns turquoise, then blue, then dark. */
  vec3 T = exp(-L * uAbsorb / mix(1., uMood.w, .6) * (1. + .35 * smoothstep(4., 40., -.5 * (wp.y + cameraPosition.y)))); return col * T + waterCol(d, max(0., -cameraPosition.y)) * (1. - T);
}
/* Two drifting nets of light, each colour focused a little differently. They sharpen where they cross and soften with depth. */
vec3 caustic3(vec3 wp, float lod){
  vec2 q = wp.xz - uSunW.xz / uSunW.y * wp.y; float blur = lod + smoothstep(3., 26., -wp.y) * 1.6;
  vec3 a = texture(uCaustic, q * .135 + uTime * vec2(.0040, -.0026), blur).rgb; float b = texture(uCaustic, vec2(q.x * .8 - q.y * .6, q.x * .6 + q.y * .8) * .088 + .37 - uTime * vec2(.0022, .0034), blur).a;
  float patchy = .62 + .76 * smoothstep(.36, .64, texture(uNoise, q * .021 + uTime * .003).r); /* the swell gathers light in some places and thins it in others */
  vec3 net = a * (.42 + 1.5 * b) * patchy + b * .34;
  /* a third, quicker web close under the surface: threads of light where two nets cross, split into their colours */
  if (uFx.x > .5) { vec3 f = texture(uCaustic, vec2(q.y, -q.x) * .29 + uTime * vec2(-.0065, .0048), blur + .5).rgb; net = net * .88 + (a * f * 1.9 + f * f * .16) * exp(min(wp.y, 0.) * .085); }
  return net * uMood.y * mix(1., .30, smoothstep(9., 36., -wp.y)) * smoothstep(.2, -1.2, wp.y);
}
float caustic(vec3 wp, float lod){
  vec2 q = wp.xz - uSunW.xz / uSunW.y * wp.y;
  float a = texture(uCaustic, q * .135, lod).g, b = texture(uCaustic, vec2(q.x * .8 - q.y * .6, q.x * .6 + q.y * .8) * .088 + .37, lod).a;
  return (a * (.42 + 1.5 * b) + b * .34) * uMood.y * mix(1., .35, smoothstep(9., 34., -wp.y)) * smoothstep(.2, -1.2, wp.y);
}
float shadowAt(vec3 wp, vec3 N){
  float s = 1.;
#ifndef NO_SHADOW
  vec4 q = uShadowM * vec4(wp + N * .22, 1.); vec3 u = q.xyz * .5 + .5;
  if (u.x > .004 && u.y > .004 && u.x < .996 && u.y < .996 && u.z < 1.) { float a = 0.; for (int i = 0; i < 6; i++) { float t = float(i) * 1.047 + .4; a += step(u.z - .0017, texture(uShadow, u.xy + vec2(cos(t), sin(t)) * (i % 2 == 0 ? .0011 : .0021)).r); } s = mix(.14, 1., a / 6.); }
#endif
  return s;
}
float blobShadow(vec3 wp){
  float s = 1.;
  for (int i = 0; i < 10; i++) { vec4 b = uBlob[i]; if (b.w <= 0.) continue; float h = b.y - wp.y; if (h < 0.) continue; vec2 c = b.xz - uSunW.xz / uSunW.y * h; float r = b.w + h * .05, d = length(wp.xz - c) / r; s *= 1. - .62 * (b.w / r) * smoothstep(1., .25, d) * exp(-h * .06); }
  return s;
}
/* gloss 0..1, sss = light bleeding through thin tissue */
#ifndef COAT
#define COAT 1.
#endif
vec3 light(vec3 alb, vec3 N, vec3 V, vec3 wp, float gloss, float sss, float sh, float ao){
  float depth = max(-wp.y, 0.); vec3 c; bool wild = dot(uWild[0], vec4(1.)) + dot(uWild[1], vec4(1.)) + uWild[2].z > .002;
  if (wild && wp.y > -.02) { float top = smoothstep(.35, .80, N.y); alb = mix(alb, vec3(.80, .88, .96), uWild[1].y * (.18 + .72 * top) * COAT); alb = mix(alb, alb * vec3(.92, 1.30, .74) + vec3(.0, .012, .0), uWild[1].z * .7 * COAT); alb = mix(alb, vec3(.085, .070, .064), uWild[1].x * (.25 + .5 * top) * COAT); }
  if (wp.y > -.02) {
    vec3 L = uSun; float nl = max(dot(N, L), 0.); vec3 H = (L + V) / max(length(L + V), 1e-4); float F = pow(max(1. - max(dot(N, V), 0.), 1e-5), 5.);
    c = alb * (uSky[3] * nl * mix(sh, 1., .3) + mix(vec3(.22, .30, .30), uSky[0] * .45 + uSky[1] * .42 + vec3(.09, .06, .05), N.y * .5 + .5) * ao + sss * vec3(.5, .42, .3) * max(dot(-V, L), 0.));
#ifdef SKIN
    { float fr = clamp(1. - dot(N, V), 0., 1.), wetk = smoothstep(.10, .45, gloss); c *= mix(.88, 1.05, N.y * .5 + .5); c += wetk * (uSky[1] * .16 * pow(max(fr, 1e-5), 3.) + uSky[3] * alb * .22 * pow(max(dot(-V, L), 1e-5), 3.) * fr); }
#endif
    c += gloss * (sky(reflect(-V, N)) * (.05 + .75 * F) + vec3(1., .94, .82) * pow(max(dot(N, H), 1e-5), 180.) * 5.);
  } else {
    vec3 at = exp(-depth * vec3(.030, .0115, .0082) / uMood.w); vec3 L = uSunW; float nl = dot(N, L); float wrap = max((nl + sss * .5) / (1. + sss * .5), 0.);
    vec3 ck = caustic3(wp, 0.); float k = ck.g; vec3 sun = uSky[3] * vec3(1.045, .958, .833) * at * sh;
    vec3 amb = mix(mix(PELAGIC * 1.3, SAND * .34, exp(-depth * .05)), mix(SURF, FOAM, .52) * .80, N.y * .5 + .5) * at * (.72 + .28 * sh);
    c = alb * (sun * wrap * (.42 + ck * 1.5 * (.4 + .6 * clamp(N.y + .3, 0., 1.))) + amb * ao);
    c += alb * SURF * sss * .6 * pow(max(dot(-V, L), 1e-5), 2.) * sh;
    vec3 H = (L + V) / max(length(L + V), 1e-4); float F = pow(max(1. - max(dot(N, V), 0.), 1e-5), 4.);
    /* wet skin: light wraps thin edges and the bright water above rims the back */
    float fr = clamp(1. - dot(N, V), 0., 1.), skin = smoothstep(.12, .45, gloss); c += skin * (mix(SURF, FOAM, .35) * .34 * pow(max(fr, 1e-5), 2.6) * (.30 + .70 * smoothstep(-.35, .8, N.y)) + alb * SURF * .5 * pow(max(dot(-V, L), 1e-5), 3.) * fr) * at * (.4 + .6 * sh);
#ifdef SKIN
    /* a living skin: darker beneath, a breath of colour along its edge, and light coming through where it is thin */
    vec3 iris = .5 + .5 * cos(6.2832 * (fr * 1.15 + vec3(.02, .30, .58))); c *= mix(.86, 1.06, N.y * .5 + .5);
    c += at * (.35 + .65 * sh) * (skin * iris * mix(SURF, FOAM, .45) * .15 * pow(max(fr, 1e-5), 3.2) + alb * mix(SURF, FOAM, .5) * .30 * pow(max(dot(-V, L), 1e-5), 2.) * fr * fr + skin * alb * sun * ck * .22 * max(N.y, 0.));
#endif
    c += gloss * (vec3(1., .97, .88) * at * sh * (pow(max(dot(N, H), 1e-5), 60.) * .55 + pow(max(dot(N, H), 1e-5), 320.) * 1.6) * (.5 + k) + waterCol(reflect(-V, N), depth) * (.06 + .55 * F));
  }
  if (wild) {
    c *= wildLight(wp);
    if (uWild[0].x > .003 && wp.y < .2) { /* every living surface with a light of its own: coral, weed, rock and the backs of animals */
      float n = texture(uNoise, wp.xz * .19 + wp.y * .11).r, v = texture(uNoise, wp.xz * .83 + wp.y * .61 + uTime * .010).g, hue = texture(uNoise, wp.zx * .057 + .3).r, sat = max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b)); vec3 neon = mix(mix(vec3(.05, .95, 1.10), vec3(.20, 1.20, .42), smoothstep(.50, .58, hue)), vec3(1.05, .16, .92), smoothstep(.50, .42, hue));
      neon = mix(neon, vec3(.012, .17, .66), uWild[2].w); c += neon * uWild[0].x * mix(.45, 1., step(.9, COAT)) * (smoothstep(.62, .84, v) * (.30 + 1.5 * sat) + sat * .85 * smoothstep(.40, .62, n) + sss * .16 + .55 * smoothstep(.55, .72, n) * pow(max(1. - max(dot(N, V), 0.), 1e-5), 2.)) * (.72 + .28 * sin(uTime * 1.3 + n * 21.)) * exp(-depth * .012); }
    c += sonarLit(wp, N, V, alb);
  }
  for (int i = 0; i < 4; i++) { vec4 p = uPulse[i]; if (p.w < 0.) continue; float d = distance(wp, p.xyz) - p.w, w = .10 * p.w + .14; float b = exp(-d * d / (w * w)) + .16 * smoothstep(0., -w * 5., d) * smoothstep(-w * 22., -w * 3., d); c += uPulseC[i].rgb * uPulseC[i].a * b * (.22 + alb * .8) * (.45 + .55 * max(dot(N, normalize(p.xyz - wp)), 0.)); }
  return c;
}
