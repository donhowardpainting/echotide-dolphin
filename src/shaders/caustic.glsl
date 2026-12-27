/* Tiling caustic net, baked once per frame then sampled with mips everywhere: seabed, bodies, light shafts. */
varying vec2 vUv; uniform float uTime;
float net(vec2 uv, float s){
  vec2 p = mod(uv * 6.28318, 6.28318) - 250., i = p; float c = 1.; const float inten = .005;
  for (int n = 0; n < 5; n++) { float t = (uTime * .42 + s) * (1. - 3.5 / float(n + 1)); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten))); }
  c = 1.17 - pow(c / 5., 1.4); return pow(abs(c), 8.);
}
void main(){ float a = net(vUv * 2., 0.), b = net(vUv, 23.); gl_FragColor = vec4(min(a, 4.), min(b, 4.), min(net(vUv * 2. + .013, 0.), 4.), 1.); }
