/* Grade: bloom, wet lens after a breach, neutral highlight roll-off, grain. */
varying vec2 vUv; uniform sampler2D tC, tBloom; uniform float uExp, uWet, uTime, uAsp, uBloom, uRush, uLook; uniform vec3 uLow, uHigh; uniform float uGrade;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 lens(vec2 uv, float sc){
  vec2 g = uv * vec2(uAsp, 1.) * sc, id = floor(g), f = fract(g) - .5; float n = h21(id), n2 = h21(id + 7.1), life = fract(uTime * (.14 + .2 * n) + n2);
  vec2 c = (vec2(n2, n) - .5) * .5; c.y += (.24 - life * .5) * step(.5, n); vec2 d = f - c; d.y *= .8; float rad = (.05 + .13 * n * n2) * smoothstep(1., .7, life) * step(1. - uWet * .7, fract(n * 7.7)), l = length(d), m = rad > .004 ? 1. - smoothstep(rad * .7, rad, l) : 0.;
  return vec3(-d / max(rad, .001) * m, m);
}
vec3 neutral(vec3 c){ const float s = .78, d = .15; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o * .5; float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float k = 1. - s, np = 1. - k * k / (p + k - s); c *= np / p; return mix(c, vec3(np), 1. - 1. / (d * (p - np) + 1.)); }
vec3 toned(vec3 c, float l, float sat, float con){ return max((mix(vec3(l), c, sat) - .18) * con + .18, 0.); }
/* Photo Mode's looks: 1 vivid blue, 2 golden, 3 silver with living light left in, 4 neon. */
vec3 look(vec3 c, float rr){
  float l = dot(c, vec3(.2126, .7152, .0722)), hi = smoothstep(.10, .62, l);
  if (uLook < 1.5) return toned(c * mix(vec3(.80, .98, 1.16), vec3(1.05, 1.02, 1.0), hi), l, 1.42, 1.14);
  if (uLook < 2.5) return toned(c, l, .96, 1.16) * mix(vec3(1.04, .80, .60), vec3(1.46, 1.10, .62), hi) + vec3(.030, .012, .0) * (1. - hi);
  if (uLook < 3.5) { float cool = smoothstep(.02, .22, max(c.b, c.g) - c.r) * smoothstep(.16, .5, max(c.b, c.g)); vec3 g = vec3(max((l - .12) * 1.55 + .10, 0.)) * vec3(.92, .98, 1.06); return mix(g, c * vec3(.5, 1.25, 1.35), cool * .75) * (1. - .7 * rr); }
  vec3 n = mix(vec3(.040, .010, .115), vec3(.05, .78, 1.0), smoothstep(.10, .52, l) * .85); n = mix(n, vec3(1.0, .20, .80), smoothstep(.44, .74, l) * .9); n = mix(n, vec3(1., .92, .98), smoothstep(.74, .97, l)); return mix(toned(c, l, 1.5, 1.15), n, .74);
}
void main(){
  vec2 uv = vUv; if (uWet > .01) { vec3 a = lens(uv, 7.), b = lens(uv + .37, 14.); uv += (a.xy * .05 + b.xy * .03) * vec2(1. / uAsp, 1.); }
  vec2 q = uv - .5; float rr = dot(q, q); vec3 c = texture(tC, uv).rgb;
  if (uRush > .02) { vec3 s = c; for (int i = 1; i < 5; i++) s += texture(tC, uv - q * rr * uRush * .10 * float(i)).rgb; c = s / 5.; }
  c = sane(c) + sane(texture(tBloom, uv).rgb) * uBloom; c *= uExp * (1. - .55 * rr);
  c = neutral(max(c, 0.)); float l = dot(c, vec3(.2126, .7152, .0722));
  /* graded like film: cool in the shadows, warm in the lights, the paler colours lifted more than the strong ones, and a soft shoulder at each end */
  vec3 tint = mix(uLow, uHigh, smoothstep(.04, .62, l)); c *= mix(vec3(1.), tint, uGrade); float dull = 1. - clamp((max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) * 1.6, 0., 1.); c = max(mix(vec3(l), c, 1.09 + .13 * dull * uGrade), 0.); vec3 k01 = min(c, vec3(1.)); c = mix(c, k01 * k01 * (3. - 2. * k01), .11 * uGrade); if (uLook > .5) c = min(look(c, rr), vec3(1.));
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (h21(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .012;
  gl_FragColor = vec4(clamp(sane(c), 0., 1.), 1.);
}
