import { PerspectiveCamera, Vector3 } from 'three';
import { boostOf, type Ctl } from '../core/Input';
import { clamp, damp } from '../core/math';

/** Weighty orbit rig shared by the star, the planet and the atom. */
export class Orbit {
  yaw = 0; pitch = 0; vy = 0; vp = 0; zoom = 1; fov = 45; /** A blow to the lens: kicks in, shakes, and dies away by itself. */ punch = 0; private shiver = 0;
  constructor(readonly cam: PerspectiveCamera, public dist: number, private drift: number, private maxP = 1.1, private gain = 1.3) {}
  step(dt: number, c: Ctl) { const k = this.gain * (1 + 0.9 * boostOf(c)); this.vy = damp(this.vy, c.x * k + this.drift, 2.6, dt); this.vp = damp(this.vp, c.y * k * 0.8, 2.6, dt); this.yaw += this.vy * dt; this.pitch = clamp(this.pitch + this.vp * dt, -this.maxP, this.maxP); this.zoom = damp(this.zoom, 1 - 0.14 * boostOf(c), 2, dt); this.punch = damp(this.punch, 0, 5.5, dt); if (this.punch < 0.002) this.punch = 0; this.shiver += dt; }
  dir(o = new Vector3()) { const c = Math.cos(this.pitch); return o.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }
  apply(aspect: number, shift = 0) { const fit = aspect < 1 ? 1 + (1 / aspect - 1) * 0.62 : 1; this.dir(this.cam.position).multiplyScalar(this.dist * this.zoom * fit * (1 - 0.09 * Math.min(1.6, this.punch))); this.cam.up.set(0, 1, 0); this.cam.lookAt(0, 0, 0); if (this.punch) { const k = this.punch * 0.018, t = this.shiver; this.cam.rotateX(k * Math.sin(t * 71)); this.cam.rotateY(k * Math.cos(t * 59)); this.cam.rotateZ(k * 0.7 * Math.sin(t * 43)); } this.cam.fov = this.fov; this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); this.cam.setViewOffset(aspect * 1000, 1000, shift * 1000 * Math.min(1, aspect), 0, aspect * 1000, 1000); this.cam.updateMatrixWorld(); }
}
/** Unprojected backdrop used by every non-ocean world. */
export const BG_VERT = 'varying vec3 vD; void main(){ gl_Position = vec4(position.xy, .99999, 1.); vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); }';
export const STARS_GLSL = `
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 starfield(vec3 d, float t){ vec3 c = vec3(0.); for (int l = 0; l < 3; l++) { float s = 60. + float(l) * 75.; vec3 q = d * s, id = floor(q), f = fract(q) - .5; float r = h31(id + float(l) * 7.); if (r > .955) { vec3 o = (vec3(h31(id + 1.3), h31(id + 2.7), h31(id + 4.1)) - .5) * .6; float m = pow(max(fract(r * 91.), 1e-5), 6.); c += mix(vec3(1., .80, .58), vec3(.72, .90, 1.), fract(r * 37.)) * (.35 + 3.4 * m) * smoothstep(.13 + .10 * m, 0., length(f - o)) * (.8 + .2 * sin(t * 2. + r * 900.)); } } return c; }`;
