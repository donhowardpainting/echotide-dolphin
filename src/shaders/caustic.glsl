/* Tiling caustic net, baked once per frame then sampled with mips everywhere: seabed, bodies, surface.
   RGB: a fine web seen through a prism, one sample per colour. A: a slower, broader web for the second layer. */
varying vec2 vUv; uniform float uTime;
const float TAU = 6.2831853;
vec2 h2(vec2 p, float per){ p = mod(p, per); return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
/* Light gathers where the gaps between drifting lenses are narrow. The warp bends straight cell walls into wavering filaments. */
float web(vec2 uv, float per, float t){
  vec2 w = vec2(sin(TAU * (uv.y * 2. + uv.x) + t * .9) + .5 * sin(TAU * uv.y * 5. - t * 1.3), cos(TAU * (uv.x * 2. - uv.y) - t * .8) + .5 * cos(TAU * uv.x * 5. + t * 1.1));
  vec2 x = uv * per + w * .24, i = floor(x), f = fract(x); float a = 8., b = 8.;
  for (int m = -1; m <= 1; m++) for (int n = -1; n <= 1; n++) { vec2 g = vec2(m, n), o = .5 + .40 * sin(t + TAU * h2(i + g, per)); g += o - f; float d = dot(g, g); if (d < a) { b = a; a = d; } else b = min(b, d); }
  float e = sqrt(b) - sqrt(a), c = sqrt(a); return exp(-e * 17.) * (.7 + 2.1 * c * c) + exp(-e * 5.) * .24 + .05;
}
void main(){
  float t = uTime * 1.05; vec2 d = vec2(.0024, .0012);
  gl_FragColor = vec4(web(vUv + d, 7., t), web(vUv, 7., t), web(vUv - d, 7., t), web(vUv, 5., t * .62 + 9.));
}
