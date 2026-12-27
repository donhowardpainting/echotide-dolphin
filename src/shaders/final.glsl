/* Grade: bloom, wet lens after a breach, neutral highlight roll-off, grain. */
varying vec2 vUv; uniform sampler2D tC, tBloom; uniform float uExp, uWet, uTime, uAsp, uBloom, uRush;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 lens(vec2 uv, float sc){
  vec2 g = uv * vec2(uAsp, 1.) * sc, id = floor(g), f = fract(g) - .5; float n = h21(id), n2 = h21(id + 7.1), life = fract(uTime * (.14 + .2 * n) + n2);
  vec2 c = (vec2(n2, n) - .5) * .5; c.y += (.24 - life * .5) * step(.5, n); vec2 d = f - c; d.y *= .8; float rad = (.05 + .13 * n * n2) * smoothstep(1., .7, life) * step(1. - uWet * .7, fract(n * 7.7)), l = length(d), m = rad > .004 ? 1. - smoothstep(rad * .7, rad, l) : 0.;
  return vec3(-d / max(rad, .001) * m, m);
}
vec3 neutral(vec3 c){ const float s = .78, d = .15; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o * .5; float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float k = 1. - s, np = 1. - k * k / (p + k - s); c *= np / p; return mix(c, vec3(np), 1. - 1. / (d * (p - np) + 1.)); }
void main(){
  vec2 uv = vUv; if (uWet > .01) { vec3 a = lens(uv, 7.), b = lens(uv + .37, 14.); uv += (a.xy * .05 + b.xy * .03) * vec2(1. / uAsp, 1.); }
  vec2 q = uv - .5; float rr = dot(q, q); vec3 c = texture(tC, uv).rgb;
  if (uRush > .02) { vec3 s = c; for (int i = 1; i < 5; i++) s += texture(tC, uv - q * rr * uRush * .10 * float(i)).rgb; c = s / 5.; }
  c = sane(c) + sane(texture(tBloom, uv).rgb) * uBloom; c *= uExp * (1. - .55 * rr);
  c = neutral(max(c, 0.)); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.09), 0.);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (h21(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .012;
  gl_FragColor = vec4(clamp(sane(c), 0., 1.), 1.);
}
