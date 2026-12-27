import { G } from '../core/globals';

/** Uniforms every land-era material needs on top of the shared sea set. */
export const eraUniforms = { uAir: G.uAir, uEcho: G.uEcho, uEchoK: G.uEchoK, uDusk: G.uDusk };
/** Land air instead of sea fog, and the picture a bat's echo paints on whatever it touches. */
export const ERA_HEAD = `uniform vec4 uAir, uEcho; uniform float uEchoK, uDusk;
vec3 air(vec3 c, vec3 wp){
  if (cameraPosition.y < 0. || wp.y < -.25) return submerge(c, wp);
  vec3 r = wp - cameraPosition; float L = length(r); vec3 d = r / max(L, .001); float low = exp(-max(min(wp.y, cameraPosition.y), 0.) * .045);
  float s = max(dot(d, uSun), 0.); vec3 hz = mix(uAir.rgb, sky(normalize(vec3(d.x, max(d.y, .03), d.z))), .38) + uSky[3] * .20 * pow(max(s, 1e-5), 8.) * (1. - uDusk);
  return mix(hz, c, exp(-L * uAir.w * mix(.45, 1.15, low)));
}
vec3 echoed(vec3 wp, vec3 N, vec3 V, vec3 alb){
  if (uEchoK < .004) return vec3(0.); float d = distance(wp, uEcho.xyz), f = uEcho.w - d; if (f < 0.) return vec3(0.);
  float front = exp(-f * f * .9), wake = exp(-f * .030) * uEchoK, range = smoothstep(.90, .995, sin(d * 4.2)), topo = smoothstep(.93, 1., abs(sin(wp.y * 5.5))), edge = pow(max(abs(1. - max(dot(N, V), 0.)), 1e-5), 2.);
  return mix(BIO, vec3(.42, .28, 1.), smoothstep(6., 70., d)) * (front * 2.4 * uEchoK + wake * (range * .62 + topo * .42 + edge * .60 + .06 + .35 * alb.g));
}`;
export const ERA_FRAG = 'emis += echoed(vW, N, V, alb);';
