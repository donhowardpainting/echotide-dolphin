/* Half-res march through the light shafts, stopping at scene depth. The pattern is the real caustic net, blurred. */
varying vec2 vUv; uniform sampler2D tDepth, uCaustic; uniform mat4 uInv; uniform vec3 uCam, uSunW; uniform float uTime, uSteps;
void main(){
  float z = texture(tDepth, vUv).r; vec4 h = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 p = h.xyz / h.w, d = p - uCam; float L = length(d); d /= L; L = min(L, 58.);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); float s = 0., wt = 0.;
  for (float i = 0.; i < uSteps; i++) {
    float f = (i + j) / uSteps, t = L * f * f, dt = L * 2. * f / uSteps; vec3 q = uCam + d * t; if (q.y > 0.) continue;
    vec2 u = q.xz - uSunW.xz / uSunW.y * q.y;
    float a = textureLod(uCaustic, u * .034, 2.8).g, b = textureLod(uCaustic, u * .021 + .31, 2.2).r;
    s += min(pow(max(a * .8 + b * .8 - .36, 0.), 1.25), 1.6) * exp(q.y * .052 - t * .035) * dt;
  }
  float m = max(dot(d, uSunW), 0.); gl_FragColor = vec4(vec3(s * (.080 + .40 * m * m * m)), 1.);
}
