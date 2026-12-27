/* Shared optics: one sky, one body of water, one light model. Needs palette constants. */
uniform float uTime, uEnergy; uniform vec3 uSun, uSunW;
uniform sampler2D uNoise, uCaustic, uShadow; uniform mat4 uShadowM;
uniform vec4 uPulse[4], uPulseC[4], uBlob[10], uLandK, uMood; uniform vec3 uSky[4], uAbsorb, uLand[3]; uniform float uCloud;

vec3 sky(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uSky[1], uSky[0], pow(max(h, 1e-5), .5));
  c = mix(c, uSky[2], .42 * exp(-h * 9.));
  vec2 q = d.xz / (h + .16);
  float n = texture(uNoise, q * .055 + uTime * .0006).r * .62 + texture(uNoise, q * .17 - uTime * .0009).r * .38;
  float n2 = texture(uNoise, q * .055 + uSun.xz * .012 + uTime * .0006).r;
  float cl = smoothstep(.485, .66, n + uCloud + .05 * exp(-h * 5.)) * smoothstep(.01, .10, h);
  c = mix(c, mix(uSky[1] * vec3(.88, .85, .88) + vec3(.10, .05, .03), vec3(1.12, 1.08, 1.) * mix(vec3(1.), uSky[3] / 1.42, .55), clamp(.62 + (n - n2) * 4.5, 0., 1.)), cl * .92);
  float s = max(dot(d, uSun), 0.);
  return c + vec3(1., .82, .52) * mix(vec3(1.), uSky[3] / 1.45, .6) * (.32 * pow(max(s, 1e-5), 9.) + .5 * pow(max(s, 1e-5), 80.)) + vec3(1., .94, .8) * 26. * smoothstep(.99935, .9997, s);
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
  return c * mix(1.08, .46, deep) * (1. + uEnergy * .16);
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
  return (a * (.42 + 1.5 * b) * patchy + b * .34) * uMood.y * mix(1., .30, smoothstep(9., 36., -wp.y)) * smoothstep(.2, -1.2, wp.y);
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
vec3 light(vec3 alb, vec3 N, vec3 V, vec3 wp, float gloss, float sss, float sh, float ao){
  float depth = max(-wp.y, 0.); vec3 c;
  if (wp.y > -.02) {
    vec3 L = uSun; float nl = max(dot(N, L), 0.); vec3 H = (L + V) / max(length(L + V), 1e-4); float F = pow(max(1. - max(dot(N, V), 0.), 1e-5), 5.);
    c = alb * (uSky[3] * nl * mix(sh, 1., .3) + mix(vec3(.22, .30, .30), uSky[0] * .45 + uSky[1] * .42 + vec3(.09, .06, .05), N.y * .5 + .5) * ao + sss * vec3(.5, .42, .3) * max(dot(-V, L), 0.));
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
    c += gloss * (vec3(1., .97, .88) * at * sh * (pow(max(dot(N, H), 1e-5), 60.) * .55 + pow(max(dot(N, H), 1e-5), 320.) * 1.6) * (.5 + k) + waterCol(reflect(-V, N), depth) * (.06 + .55 * F));
  }
  for (int i = 0; i < 4; i++) { vec4 p = uPulse[i]; if (p.w < 0.) continue; float d = distance(wp, p.xyz) - p.w, w = .10 * p.w + .14; float b = exp(-d * d / (w * w)) + .16 * smoothstep(0., -w * 5., d) * smoothstep(-w * 22., -w * 3., d); c += uPulseC[i].rgb * uPulseC[i].a * b * (.22 + alb * .8) * (.45 + .55 * max(dot(N, normalize(p.xyz - wp)), 0.)); }
  return c;
}
