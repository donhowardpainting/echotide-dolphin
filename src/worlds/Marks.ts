import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three';
import { G } from '../core/globals';
import { GLSL_PALETTE } from '../core/palette';

export const WARN = 0, CROWN = 1, BOND = 2, COUNTER = 3; const N = 12;
/** Light drawn round an animal, always facing the lens: a wind-up closing, a Nemesis and its crown, a bonded friend, an opening. */
export class Marks {
  private readonly pool: Mesh<PlaneGeometry, ShaderMaterial>[] = []; private i = 0; /** One mark is drawn at no size on the first frame, so the first wind-up never waits for its shader. */ private cold = true;
  constructor(scene: Scene) {
    const g = new PlaneGeometry(2, 2); for (let i = 0; i < N; i++) { const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uKind: { value: 0 }, uK: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${GLSL_PALETTE} uniform float uTime, uKind, uK; varying vec2 q; float band(float r, float at, float w){ return exp(-pow(max(abs((r - at) / w), 1e-5), 2.)); }
        void main(){ float r = length(q), an = atan(q.y, q.x); if (r > 1.) discard; vec3 c = vec3(0.);
          if (uKind < .5) { /* closing: a fixed rim, a front falling onto it, and four jaws that shut */ vec3 hot = mix(vec3(1.4, .62, .08), vec3(1.9, .10, .05), uK); float in1 = mix(.98, .46, uK); c = hot * (band(r, .46, .020) * 1.1 + band(r, in1, .030) * (.7 + 1.2 * uK)); float j = abs(fract(an / 1.5708 + .5) - .5) * 1.5708; c += hot * step(j, .30 * uK + .05) * band(r, .56, .035) * 1.5; c += hot * smoothstep(.46, .1, r) * .10 * (1. + sin(uTime * 34.) * uK); c *= smoothstep(0., .12, uK); }
          else if (uKind < 1.5) { float fl = .75 + .25 * sin(uTime * 3.1 + an * 3.), rays = .5 + .5 * sin(an * 11. + sin(uTime * .8) * 2.); vec3 red = vec3(1.35, .13, .06), gold = vec3(1.5, .86, .16); c = mix(red, gold, .35 + .35 * sin(an * 2. + uTime)) * (band(r, .60, .055) * .50 + band(r, .60, .16) * .22 * rays) * fl; vec2 k = vec2(q.x, q.y - .80) / .12; /* a band and three points, with a cut between band and points */ float w = abs(k.x), top = -.1 + 1.0 * abs(fract(k.x) * 2. - 1.) + .2 * step(w, .5); if (w < 1.) c += gold * (smoothstep(.06, .0, abs(k.y + .55) - .12) + smoothstep(top, top - .1, k.y) * smoothstep(-.34, -.28, k.y) * (.55 + .5 * smoothstep(-.3, .9, k.y))) * (.8 + .4 * fl); c += gold * exp(-dot(k, k) * .9) * .35; }
          else if (uKind < 2.5) { c = (BIO * .7 + SURF * .3) * (band(r, .55, .022) * .7 + band(r, fract(uTime * .5) * .5 + .45, .03) * .45 * (1. - fract(uTime * .5))) ; }
          else { vec3 gold = vec3(1.4, .92, .25); float s = abs(fract(an / 3.14159 + uTime * .35) - .5) * 2.; c = gold * (band(r, .5, .025) * step(uK, 1.) * step(abs(an) / 3.14159, uK) * 1.7 + band(r, .62, .03) * step(.72, s) * .9); }
          gl_FragColor = vec4(c * smoothstep(1., .9, r), 1.); }` })); m.visible = false; m.frustumCulled = false; m.renderOrder = 40; scene.add(m); this.pool.push(m); }
  }
  begin() { this.i = 0; }
  add(kind: number, at: Vector3, r: number, k = 1) { const m = this.pool[this.i]; if (!m) return; this.i++; m.position.copy(at); m.scale.setScalar(r); m.material.uniforms.uKind.value = kind; m.material.uniforms.uK.value = k; m.visible = true; }
  /** Drop whatever was not asked for this time, and face the rest to the lens. */
  end(cam: PerspectiveCamera) { if (this.cold) { this.cold = false; if (!this.i) this.add(WARN, cam.position, 1e-5, 0); } this.pool.forEach((m, i) => { if (i >= this.i) m.visible = false; else m.quaternion.copy(cam.quaternion); }); }
}
