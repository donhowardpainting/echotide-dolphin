/* Half-res march through the sunbeams, stopping at scene depth. Beams start as bright gaps in the swell and follow the refracted sun down,
   leaning and wandering as the waves above them move. Over the water, the same pass draws the light that pours past clouds and ice. */
varying vec2 vUv; uniform sampler2D tDepth, tScene, uCaustic, uNoise; uniform mat4 uInv; uniform vec3 uCam, uSunW, uSunS; uniform float uTime, uSteps, uBeam, uAir; uniform vec4 uFx;
void main(){
  float z = texture(tDepth, vUv).r, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.;
  if (uAir > .5) { /* from here toward the sun, how much bright open sky lies on the way */
    vec2 st = (uSunS.xy - vUv) * .82 / 14.; float w = 1., n = 0.; for (float i = 0.; i < 14.; i++) { vec2 u = vUv + st * (i + j); if (u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1. && texture(tDepth, u).r > .9999) { vec3 c = sane(texture(tScene, u).rgb); s += w * smoothstep(.75, 2.6, dot(c, vec3(.3, .5, .2))); } n += w; w *= .93; }
    gl_FragColor = vec4(vec3(s / n * uSunS.z * exp(-length((uSunS.xy - vUv) * vec2(1.3, 1.)) * 1.5)), 1.); return;
  }
  vec4 h = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 p = h.xyz / h.w, d = p - uCam; float L = length(d); d /= max(L, 1e-4); L = min(L, 64.); bool rich = uFx.x > .5;
  for (float i = 0.; i < uSteps; i++) {
    float f = (i + j) / uSteps, t = L * f * f, dt = L * 2. * f / uSteps; vec3 q = uCam + d * t; if (q.y > 0.) continue;
    vec2 u = q.xz - uSunW.xz / uSunW.y * q.y; u += (1. - exp(q.y * .16)) * .55 * uFx.y * vec2(sin(uTime * .52 + u.y * .21), cos(uTime * .43 + u.x * .17));
    float wide = textureLod(uNoise, u * .017 + uTime * vec2(.0021, -.0013), 1.).r, slim = textureLod(uNoise, u * .052 - uTime * vec2(.0032, .0026), 1.).r, fine = textureLod(uCaustic, u * .05, 3.).a;
    float gap = wide * .5 + slim * .5, beam = smoothstep(.50, .70, gap); beam *= beam; if (rich) beam = beam * .78 + .95 * pow(smoothstep(.55, .74, gap), 3.) * (.35 + 1.4 * textureLod(uCaustic, u * .13, 2.).g); /* a bright thread down the heart of each */
    s += beam * (.62 + 1.5 * fine) * exp(q.y * .056 - t * .026) * smoothstep(.6, 3.2, t) * dt;
  }
  /* brightest looking up toward the sun, never quite gone looking across it */
  float m = max(dot(d, uSunW), 0.), up = smoothstep(-.75, .55, d.y), m3 = m * m * m; gl_FragColor = vec4(sane(vec3(s * uBeam * (.030 + .040 * up + .13 * m3 + .05 * m3 * m3 * m3))), 1.);
}
