/* Half-res march through the sunbeams, stopping at scene depth. Beams start as bright gaps in the swell and follow the refracted sun down,
   leaning and wandering as the waves above them move. */
varying vec2 vUv; uniform sampler2D tDepth, uCaustic, uNoise; uniform mat4 uInv; uniform vec3 uCam, uSunW; uniform float uTime, uSteps, uBeam;
void main(){
  float z = texture(tDepth, vUv).r; vec4 h = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 p = h.xyz / h.w, d = p - uCam; float L = length(d); d /= max(L, 1e-4); L = min(L, 64.);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); float s = 0.;
  for (float i = 0.; i < uSteps; i++) {
    float f = (i + j) / uSteps, t = L * f * f, dt = L * 2. * f / uSteps; vec3 q = uCam + d * t; if (q.y > 0.) continue;
    vec2 u = q.xz - uSunW.xz / uSunW.y * q.y; u += (1. - exp(q.y * .16)) * .55 * vec2(sin(uTime * .52 + u.y * .21), cos(uTime * .43 + u.x * .17));
    float wide = textureLod(uNoise, u * .017 + uTime * vec2(.0021, -.0013), 1.).r, slim = textureLod(uNoise, u * .052 - uTime * vec2(.0032, .0026), 1.).r, fine = textureLod(uCaustic, u * .05, 3.).a;
    float beam = smoothstep(.50, .70, wide * .5 + slim * .5); s += beam * beam * (.62 + 1.5 * fine) * exp(q.y * .056 - t * .026) * smoothstep(.6, 3.2, t) * dt;
  }
  /* brightest looking up toward the sun, never quite gone looking across it */
  float m = max(dot(d, uSunW), 0.), up = smoothstep(-.75, .55, d.y); gl_FragColor = vec4(sane(vec3(s * uBeam * (.030 + .040 * up + .13 * m * m * m))), 1.);
}
