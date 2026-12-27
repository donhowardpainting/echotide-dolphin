/* Tiling volume: R perlin fbm, G worley cells, B fine worley, A ridged. */
varying vec2 vUv; uniform float uSlice;
vec3 h3(vec3 p, float per){ p = mod(p, per); p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float worley(vec3 x, float per){ x *= per; vec3 i = floor(x), f = fract(x); float d = 1.;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { vec3 g = vec3(a, b, c), r = g + h3(i + g, per) - f; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
float gn(vec3 x, float per){ x *= per; vec3 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define Q(o) dot(h3(i + o, per) * 2. - 1., f - o)
  return mix(mix(mix(Q(vec3(0,0,0)), Q(vec3(1,0,0)), u.x), mix(Q(vec3(0,1,0)), Q(vec3(1,1,0)), u.x), u.y), mix(mix(Q(vec3(0,0,1)), Q(vec3(1,0,1)), u.x), mix(Q(vec3(0,1,1)), Q(vec3(1,1,1)), u.x), u.y), u.z); }
void main(){ vec3 p = vec3(vUv, uSlice); float a = gn(p, 4.), b = gn(p, 8.), c = gn(p, 16.);
  gl_FragColor = vec4(clamp(.5 + a * .55 + b * .3 + c * .16, 0., 1.), clamp(worley(p, 6.), 0., 1.), clamp(worley(p, 14.), 0., 1.), clamp(1. - abs(a) * 1.5 - abs(b) * .8, 0., 1.)); }
