/* Two scales at once: the smaller world opens as a lens inside the larger one. */
varying vec2 vUv; uniform sampler2D tA, tB, tShaft, tAO, uNoise; uniform vec2 uC; uniform float uR, uP, uAsp, uOn, uTime, uShA, uShB, uAO; uniform vec3 uRim, uShTint;
vec2 mir(vec2 u){ return 1. - abs(1. - mod(u, 2.)); }
vec3 A(vec2 u){ return sane(tA, u) * (uAO > 0. ? mix(1., texture(tAO, u).r, uAO) : 1.) + texture(tShaft, u).rgb * uShA * uShTint; }
vec3 B(vec2 u){ return sane(tB, u) + texture(tShaft, u).rgb * uShB * uShTint; }
void main(){
  if (uOn < .5) { gl_FragColor = vec4(A(vUv), 1.); return; }
  vec2 p = (vUv - uC) * vec2(uAsp, 1.); float r = length(p), an = atan(p.y, p.x); vec2 dir = p / max(r, 1e-4);
  float wob = .014 * sin(an * 5. + uTime * 4.) + .008 * sin(an * 11. - uTime * 6.) + .10 * (texture(uNoise, vec2(cos(an), sin(an)) * .22 + uTime * .03).r - .5);
  float R = uR * (1. + wob * smoothstep(0., .5, uR)), e = r / max(R, 1e-4), Z = exp(uP * uP * 2.1);
  /* larger world rushes outward, smeared along the dive */
  vec2 ou = (vUv - uC) / Z; float push = exp(-pow(max(abs(max(e - 1., 0.) * 4.), 1e-5), 2.)) * .07 * min(R, 1.); vec3 outer = vec3(0.); float bl = uP * (1. - uP) * .34;
  for (int i = 0; i < 6; i++) outer += A(mir(uC + ou * (1. - bl * float(i) / 6.) - dir * push / vec2(uAsp, 1.))); outer /= 6.;
  float fit = max(1., .62 * min(1., uAsp) / max(R, 1e-3)), bulge = 1. + .5 * pow(max(min(e, 1.), 1e-5), 5.) * smoothstep(1.6, .4, R);
  vec2 iu = mix(vec2(.5), uC, smoothstep(.4, 1.3, R)) + p * fit * bulge / vec2(uAsp, 1.); vec3 inner = B(mir(iu));
  float soft = .05 + .12 * smoothstep(.2, 1.4, R), in01 = smoothstep(1. + soft * .3, 1. - soft, e) * smoothstep(0., .06, uP);
  vec3 c = mix(outer, inner, in01); float vis = smoothstep(0., .08, uP) * smoothstep(1.9, .8, R);
  c += uRim * vis * (.95 * exp(-pow(max(abs((e - .985) * 26.), 1e-5), 2.)) + .20 * exp(-abs(e - 1.) * 6.));
  gl_FragColor = vec4(c, 1.);
}
