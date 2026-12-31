varying vec3 vW; varying vec2 vQ; varying float vFade, vDeep; uniform vec4 uSplash[6];
void main(){
  vec3 N; float crest; gerstner(vQ, uTime, vFade, N, crest); vec3 V = normalize(cameraPosition - vW); float dist = distance(cameraPosition, vW);
  vec2 q = vQ; float k = exp(-dist * .012);
  vec2 a = texture(uNoise, q * .19 + uTime * vec2(.021, .013)).ba - .5, b = texture(uNoise, q * .47 - uTime * vec2(.03, -.024)).ba - .5, c0 = texture(uNoise, q * .035 + uTime * .004).ba - .5;
  vec2 dn = a * .34 + b * .26 * k + c0 * .30; 
  float foam = smoothstep(.40, .96, crest + (texture(uNoise, q * .06).r - .5) * .9) * .55, ring = 0.;
  for (int i = 0; i < 6; i++) { vec4 s = uSplash[i]; if (s.z < 0. || s.w <= 0.) continue; vec2 e = vW.xz - s.xy; float r = length(e), R = (1.1 + 3.6 * sqrt(s.z)) * s.w, w = .28 + s.z * .4; float g = exp(-pow(max(abs((r - R) / w), 1e-5), 2.)); float life = exp(-s.z * .75); float R2 = R * 1.75, g2 = exp(-pow(max(abs((r - R2) / (w * 1.5)), 1e-5), 2.)) * smoothstep(.15, .8, s.z); ring += (g * 1.4 + g2 * .7 + smoothstep(R, R * .3, r) * .85) * life; dn += normalize(e + 1e-4) * sin((r - R) * 5.) * exp(-abs(r - R) * .8) * life * .45; }
  /* Surf: the wash runs up and back, leaving lace; the swell breaks just outside it. */
  float shore = 0.; if (vDeep < 4.) { float dep = vW.y - groundAt(vW.xz), wn = texture(uNoise, q * .11).r - .5, sw = uTime * .75 + wn * 5.; shore = smoothstep(.34 + .16 * sin(sw), .02, dep) * 1.1; shore = max(shore, .80 * exp(-pow(max(abs((dep - .62 - .34 * sin(sw - 1.1)) * 6.5), 1e-5), 2.))); shore = max(shore, .55 * exp(-pow(max(abs((dep - 1.45 - .4 * sin(uTime * .5 + wn * 7.)) * 3.2), 1e-5), 2.)) * smoothstep(.45, .62, texture(uNoise, q * .05 + uTime * .006).r)); }
  N = normalize(N + vec3(dn.x, 0., dn.y));
  float fn = texture(uNoise, q * .33 + a * .1).g * .6 + texture(uNoise, q * 1.3).g * .4; foam = clamp(foam * smoothstep(.52, .86, fn) + ring * smoothstep(.36, .72, fn) + shore * smoothstep(.30, .62, fn + shore * .22), 0., 1.);
  /* Open water has a grain: lines of old foam laid down the wind, and lace left behind by each crest that breaks. */
  if (uFx.x > .5) { float lace = texture(uNoise, q * .83 + a * .22 + uTime * .008).g, wind = texture(uNoise, vec2(dot(q, vec2(.86, .51)) * .021, dot(q, vec2(-.51, .86)) * .19) + a * .02).r, near = exp(-dist * .011), cap = smoothstep(.58, 1.08, crest + (wind - .5) * .7);
    foam = clamp(foam + (cap * smoothstep(.46, .74, lace) * .75 + smoothstep(.60, .74, wind) * smoothstep(.56, .80, lace) * .26) * near * vFade, 0., 1.); }
  vec3 col; float alpha = 1.;
  if (cameraPosition.y > vW.y || dot(V, vec3(0., 1., 0.)) > 0.) {
    if (dot(N, V) < .02) N = normalize(N + V * (.04 - dot(N, V)));
    float F = .02 + .98 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 5.); F = min(F, .86); vec3 R = reflect(-V, N); R.y = abs(R.y) + .01;
    float th = pow(max(dot(-V, normalize(vec3(uSun.x, .12, uSun.z))), 1e-5), 3.);
    vec3 body = mix(PELAGIC * .85, SURF * .72, clamp(.38 + crest * .42 + (1. - k) * .0, 0., 1.)) + SURF * (max(crest, 0.) * .5 * th + .16 * th) + FOAM * .03 + mix(SURF, FOAM, .22) * .55 * pow(max(crest, 0.), 2.) * pow(max(dot(-V, normalize(vec3(uSun.x, .05, uSun.z))), 1e-5), 2.) * (1. - N.y * .4); /* the sun, through the thin top of a wave */
    vec3 r = sky(R); float rs = max(dot(R, uSun), 0.), gl = pow(max(rs, 1e-5), 420.) * 9. + pow(max(rs, 1e-5), 60.) * .34;
    /* sun shimmer: ripples too small to draw, each catching the sun for a moment */ vec2 e2 = texture(uNoise, q * 1.9 + uTime * vec2(.05, .037)).ba + texture(uNoise, q * 3.7 - uTime * vec2(.041, .06)).ba - 1.; gl += pow(max(dot(normalize(R + vec3(e2.x, 0., e2.y) * .55), uSun), 1e-5), 700.) * 13. * (k * .8 + .2);
    alpha = clamp(mix(.50, 1., F) + smoothstep(12., 90., dist) * .5, 0., 1.); alpha *= mix(.30, 1., smoothstep(.0, 3.2, vDeep + .3 * smoothstep(20., 200., dist)));
    col = mix(body, r, F) + vec3(1., .88, .62) * gl; col = mix(col * mix(vec3(1.), wildLight(vW), .5), vec3(.93, .98, .97) * 1.02 * wildLight(vW) + vec3(.03, .85, 1.0) * uWild[0].x * (.35 + ring), foam); alpha = max(alpha, foam);
    col = mix(col, sky(normalize(vec3(-V.x, .02, -V.z))) * .94, smoothstep(120., 1500., dist) * .82);
  } else {
    vec3 n = -N, d = -V; if (dot(n, V) < .02) n = normalize(n + V * (.04 - dot(n, V)));
    vec3 T = refract(d, n, 1.33); vec3 wl = wildLight(vW), tir = waterCol(reflect(d, n), 3.) * .80 + wl * mix(SURF, FOAM, .3) * (.05 + .34 * pow(max(dot(n, V) * 1.5, 1e-5), 3.)) + wl * mix(SURF, FOAM, .5) * .20 * texture(uCaustic, q * .09 + a * .12).r * smoothstep(.12, .6, dot(n, V));
    float cs = dot(n, V), win = smoothstep(.655, .70, cs); /* Snell's window: everything above the sea, squeezed into 97 degrees */
    float F = pow(max(1. - clamp((cs - .66) / .34, 0., 1.), 1e-5), 4.); vec3 s = sky(normalize(vec3(T.x, abs(T.y) + .001, T.z)));
    col = mix(tir, s * mix(vec3(.62, .97, .98), vec3(1.), .5) * 1.12 * (1. - F * .5), win) + FOAM * .20 * wildLight(vW) * exp(-pow(max(abs((cs - .665) * 26.), 1e-5), 2.));
    if (uFx.x > .5) { /* the rim of the window splits white light, and crests seen from below hold a little of it */ vec3 e = (vec3(cs) - vec3(.652, .665, .678)) * 30.; col += exp(-e * e) * vec3(.30, .22, .30) * wildLight(vW) * (.6 + .8 * texture(uCaustic, q * .11).rgb) + SURF * .16 * max(crest, 0.) * win; }
    col = mix(col, (FOAM * .62 + SURF * .2) * wildLight(vW), foam * .7); col = submerge(col, vec3(vW.x, min(vW.y, -.01), vW.z));
  }
  if (uSonarK > .002) col += sonarLit(vW, N, V, vec3(.2)) * .35;
  gl_FragColor = vec4(col, alpha);
}
