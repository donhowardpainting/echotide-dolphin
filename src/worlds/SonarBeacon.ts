import { AdditiveBlending, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { G } from '../core/globals';

const HOLD = 14;
/** What a ping leaves behind: a shell of sound growing out from the dolphin, and a light standing over whatever answered. */
export class SonarBeacon {
  private readonly group = new Group(); private readonly shell: Mesh; private readonly k = { value: 0 }; private readonly s = { value: 1 }; private t = 0; private wave = -1; readonly at = new Vector3(); private readonly parts: Mesh[];
  constructor(root: Object3D) {
    const mat = (vs: string, fs: string) => new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uK: this.k, uS: this.s }, vertexShader: vs, fragmentShader: fs });
    const pillar = new Mesh(new CylinderGeometry(0.35, 1.1, 26, 20, 1, true), mat('varying vec2 u; varying vec3 n, w; void main(){ u = uv; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * q; }', 'uniform float uTime, uK; varying vec2 u; varying vec3 n, w; void main(){ vec3 V = normalize(cameraPosition - w); float f = pow(abs(dot(normalize(n), V)), 1.6), d = distance(w, cameraPosition); gl_FragColor = vec4(mix(vec3(.25, .95, 1.), vec3(1., .78, .36), .35 + .35 * sin(uTime * 3.)) * f * pow(1. - u.y, 1.3) * smoothstep(0., .1, u.y) * uK * (.55 + .25 * sin(u.y * 34. - uTime * 7.)) * smoothstep(4., 16., d), 1.); }')); pillar.position.y = 13;
    const ring = new Mesh(new PlaneGeometry(2, 2), mat('varying vec2 q; varying float d; void main(){ q = position.xy; vec4 v = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); d = -v.z; v.xy += position.xy * (1.6 + d * .075); gl_Position = projectionMatrix * v; }', 'uniform float uTime, uK; varying vec2 q; varying float d; void main(){ float r = length(q), t = fract(uTime * .7), a = smoothstep(.05, .0, abs(r - t * .95)) * (1. - t) + smoothstep(.05, .0, abs(r - fract(t + .5) * .95)) * (1. - fract(t + .5)) + smoothstep(.14, .04, r) * .9 + .3 * smoothstep(.04, .0, abs(r - .30)); gl_FragColor = vec4(mix(vec3(.42, .96, 1.), vec3(1., .80, .42), smoothstep(.0, .5, r)) * a * uK * smoothstep(3., 10., d), 1.); }'));
    this.shell = new Mesh(new SphereGeometry(1, 40, 20), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uS: this.s }, vertexShader: 'varying vec3 n, w, o; void main(){ o = position; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * q; }', fragmentShader: 'uniform float uS; varying vec3 n, w, o; void main(){ float f = pow(1. - abs(dot(normalize(n), normalize(cameraPosition - w))), 3.), b = pow(max(1. - abs(o.y) * 5., 0.), 2.); gl_FragColor = vec4(vec3(.30, .92, 1.) * (f * .35 + b * .8) * uS, 1.); }' }));
    this.parts = [pillar, ring]; for (const m of [...this.parts, this.shell]) { m.frustumCulled = false; m.renderOrder = 30; m.visible = false; } this.group.add(pillar, ring); root.add(this.group, this.shell);
  }
  get lit() { return this.t > 0; }
  /** Light up what answered; null when nothing did, and only the sound is seen. */
  fire(from: Vector3, to: Vector3 | null) { this.wave = 0; this.shell.position.copy(from); if (to) { this.at.copy(to); this.group.position.copy(to); this.t = HOLD; } }
  clear() { this.t = 0; this.wave = -1; this.show(); }
  step(dt: number) { this.t = Math.max(0, this.t - dt); if (this.wave >= 0) { this.wave += dt; if (this.wave > 2.6) this.wave = -1; } this.show(); }
  private show() { const w = this.wave; this.k.value = Math.min(1, this.t / 2.5, (HOLD - this.t) * 2 + 0.05); for (const m of this.parts) m.visible = this.t > 0; this.shell.visible = w >= 0; if (w >= 0) { this.shell.scale.setScalar(1.5 + w * 30); this.s.value = Math.max(0, 1 - w / 2.6) ** 1.5; } }
}
