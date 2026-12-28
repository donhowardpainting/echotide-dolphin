import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial, type Scene } from 'three';
import { G } from '../core/globals';
import { SEA, seaUniforms } from '../core/materials';
import { clamp, type Rng } from '../core/math';

/** Specks wrapped round the lens in a box, so there is always something to feel speed against however far you swim. */
function cloud(n: number, rnd: Rng, box: number, glow: boolean, size: string, colour: string) {
  const p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = rnd(); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3));
  const m = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: glow ? AdditiveBlending : NormalBlending, uniforms: seaUniforms({ uPx: G.uPx, uBox: { value: box } }),
    vertexShader: `uniform float uTime, uPx, uBox; varying float vA, vS; varying vec3 vW; void main(){
      vec3 p = position * uBox + vec3(sin(uTime * .3 + position.y * 40.) * .15, -uTime * (.02 + .04 * position.x), cos(uTime * .24 + position.x * 31.) * .12); p = mod(p - cameraPosition, uBox) - .5 * uBox + cameraPosition;
      vW = p; vS = position.x * 7.3 + position.z * 3.1; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float d = length(v.xyz);
      vA = smoothstep(uBox * .5, uBox * .25, d) * smoothstep(uBox * .01, uBox * .05, d) * step(p.y, -.1); gl_PointSize = clamp(${size}, 1., 13.); }`,
    fragmentShader: `#define NO_SHADOW\n${SEA} varying float vA, vS; varying vec3 vW; void main(){ float r = length(gl_PointCoord * 2. - 1.); ${colour} }`,
  })); m.frustumCulled = false; m.renderOrder = 19; return m;
}

/** Marine snow everywhere, thicker with depth, and below the reach of the sun the living sparks of plankton. */
export class Drift {
  private readonly snow: Points; private readonly motes: Points;
  constructor(scene: Scene, rnd: Rng) {
    this.snow = cloud(1500, rnd, 14, false, '(.0011 * uBox + .0009 * uBox * position.x) * uPx * .55 / d', 'float deep = smoothstep(4., 26., -vW.y); gl_FragColor = vec4(mix(SURF, FOAM, .75) * (.50 + caustic(vW, 2.) * .8) * wildLight(vW), vA * smoothstep(1., .2, r) * mix(.30, .62, deep) * mix(.6, 1.1, clamp(uMood.z - .5, 0., 1.)));');
    this.motes = cloud(520, rnd, 26, true, '(.034 + .060 * position.y * position.y) * uPx / d', 'float tw = pow(max(.5 + .5 * sin(uTime * (.7 + fract(vS) * 1.3) + vS * 9.), 1e-5), 3.), deep = max(smoothstep(7., 24., -vW.y), uWild[0].x * 1.5) * mix(1., .25, uWild[0].z); vec3 c = mix(BIO, mix(vec3(.35, .55, 1.), vec3(1., .25, .9), uWild[0].x * step(.7, fract(vS * 3.1))), fract(vS * 1.7)); gl_FragColor = vec4(c * vA * deep * uMood.z * (pow(max(1. - r, 1e-5), 2.4) + .5 * smoothstep(.3, .0, r)) * (.30 + 1.9 * tw), 1.);');
    scene.add(this.snow, this.motes);
  }
  /** `room` is the water between lens and seabed: a crab sees finer specks than a whale. */
  prepare(under: boolean, room: number, depth: number) { this.snow.visible = under; this.motes.visible = under && (depth > 4 || G.uWild.value[0].x > 0.01); (this.snow.material as ShaderMaterial).uniforms.uBox.value = clamp(room * 3.5, 3.5, 16); }
}
