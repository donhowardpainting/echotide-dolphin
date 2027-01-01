import { BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, LatheGeometry, Mesh, SphereGeometry, TubeGeometry, Vector2, Vector3, CatmullRomCurve3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { matter, WOBBLE } from './matter';
import { microbe, type MicrobeId } from './forms';

/** A rod that points along +z. */ export const rod = (r: number, l: number, seg = 10) => new CapsuleGeometry(r, l, 6, seg).rotateX(Math.PI / 2);
/** Bent a little, as a vibrio is. */ function comma(g: BufferGeometry, k: number) { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, p.getY(i) + k * z * z); } g.computeVertexNormals(); return g; }
/** One corkscrew tail, trailing from the back. */
const tail = (len: number, r: number, turns: number, off: number, seg: number) => new TubeGeometry(new CatmullRomCurve3(Array.from({ length: seg }, (_, i) => { const k = i / (seg - 1), a = k * turns * Math.PI * 2 + off, w = r * Math.min(1, k * 4); return new Vector3(Math.cos(a) * w, Math.sin(a) * w, -k * len); })), seg * 2, 0.022, 5);
/** A nucleus in lobes, joined like beads. */ const lobes = (r: number) => mergeGeometries([[-0.24, 0.05, 0.05], [0.02, -0.12, -0.1], [0.24, 0.08, 0.04]].map(([x, y, z]) => new SphereGeometry(r, 12, 9).translate(x, y, z)))!;
/** Two plates of armour with a groove round the middle, and a pair of horns. */
const dino = () => { const g = new LatheGeometry([[0.001, -0.62], [0.05, -0.5], [0.2, -0.36], [0.36, -0.17], [0.4, -0.045], [0.34, 0], [0.4, 0.045], [0.35, 0.2], [0.2, 0.38], [0.07, 0.56], [0.001, 0.72]].map(([x, y]) => new Vector2(x, y)), 18).rotateX(Math.PI / 2), horn = (x: number) => new CylinderGeometry(0.005, 0.06, 0.34, 6).rotateX(-Math.PI / 2 - 0.0).translate(x, 0, -0.52); return mergeGeometries([g, horn(-0.17), horn(0.17)])!; };

/** The outer skin and the lit-up inside, each in one piece, for whoever follows you about. */
export const bodyGeo = (id: MicrobeId) => (id === 'bacterium' ? comma(rod(0.21, 0.62), 0.16) : id === 'phytoplankton' ? dino() : new IcosahedronGeometry(0.52, 4));
export const skin = (id: MicrobeId) => {
  const c = `vec3(${new Color(microbe(id).color).toArray().map((v) => v.toFixed(3)).join()})`; return id === 'leukocyte'
    ? matter({ clear: true, vert: WOBBLE(0.045, 4.2), frag: `alb = mix(${c}, vec3(.78, .62, 1.), fres * .5); float g = texture(uNoise, vO.xy * 1.1 + vO.z * .7).r; emis = vec3(.75, .5, 1.) * (pow(fres, 2.) * .8 + smoothstep(.62, .8, g) * .22); alpha = .34 + .6 * pow(fres, 1.4) + smoothstep(.6, .8, g) * .25;` })
    : id === 'phytoplankton' ? matter({ frag: `float a = atan(vO.x, vO.y), rib = smoothstep(.1, .0, abs(fract(a * 1.9099 + .5) - .5)) + smoothstep(.12, .0, abs(fract(vO.z * 5.) - .5)); float n = texture(uNoise, vO.xz * 2.3 + vO.y).r; alb = mix(vec3(.36, .52, .12), vec3(.95, .66, .16), smoothstep(.4, .7, n)); alb = mix(alb, ${c}, clamp(rib, 0., 1.) * .8); gloss = .8; emis = ${c} * (rib * .16 + pow(fres, 2.) * .6) + vec3(.2, .7, 1.) * smoothstep(.09, .0, abs(vO.z)) * (.7 + .4 * sin(uT * 3. + a * 2.));` })
      : matter({ clear: true, vert: WOBBLE(0.006, 5), frag: `float d = texture(uNoise, vO.xz * 2.1 + vO.y).r; alb = ${c}; gloss = .95; emis = ${c} * (pow(fres, 1.8) * 1.15 + .10 + .22 * smoothstep(.55, .75, d)); alpha = .30 + .7 * pow(fres, 1.3);` });
};

/** One microbe, alive. It looks along +z and is about one unit long. */
export class Body {
  readonly root = new Group(); private readonly spin = new Group(); private readonly parts: Mesh[] = []; private t = 0;
  constructor(readonly id: MicrobeId) {
    const M = microbe(id), add = (g: BufferGeometry, m: ReturnType<typeof matter>, to: Group = this.root) => { const o = new Mesh(g, m); o.frustumCulled = false; this.parts.push(o); to.add(o); return o; }, core = (tint: string, k: number) => matter({ glow: true, frag: `emis = vec3(${new Color(tint).toArray().map((v) => v.toFixed(3)).join()}) * (${k.toFixed(2)} * (.55 + .45 * pow(1. - fres, 1.5)) * (.85 + .15 * sin(uT * 2.3 + vO.z * 9.)));` });
    if (id === 'bacterium') { add(comma(rod(0.105, 0.5, 8), 0.16), core('#b8ffe4', 0.85)); const m = matter({ frag: 'alb = vec3(.55, 1., .85); emis = vec3(.25, .9, .7) * .55;' }); this.spin.position.set(0, 0.03, -0.42); for (let i = 0; i < 3; i++) add(tail(1.15 + i * 0.16, 0.1 + i * 0.03, 2.6, i * 2.1, 26), m, this.spin); this.root.add(this.spin); }
    else if (id === 'phytoplankton') { /* one tail behind, and a ribbon that runs round the groove */ this.spin.position.z = -0.5; add(tail(0.95, 0.09, 2, 0, 22), matter({ frag: 'alb = vec3(.8, .95, .5); emis = alb * .4;' }), this.spin); this.root.add(this.spin); } else { add(lobes(0.17), matter({ frag: 'alb = vec3(.52, .22, .9); emis = vec3(.42, .16, .85) * .5; gloss = .6;' })).renderOrder = 1; }
    const s = add(bodyGeo(id), skin(id)); s.renderOrder = 3; this.root.userData.size = M.size;
  }
  /** `drive` is how hard it is swimming, 0..1 and over. */
  step(dt: number, drive: number) { this.t += dt; this.spin.rotation.z += dt * (5 + 26 * drive); const k = 1 + 0.12 * drive; this.root.children.forEach((c) => { if (c !== this.spin) c.scale.set(1 / Math.sqrt(k), 1 / Math.sqrt(k), k); }); }
  dispose() { for (const m of this.parts) { m.geometry.dispose(); (m.material as ReturnType<typeof matter>).dispose(); } }
}

/** Dimpled in the middle, as they are in a whale. */
export const redCell = (seg: number) => new LatheGeometry([[0, -0.13], [0.3, -0.17], [0.62, -0.3], [0.88, -0.28], [1, -0.08], [1, 0.08], [0.88, 0.28], [0.62, 0.3], [0.3, 0.17], [0, 0.13]].map(([x, y]) => new Vector2(Math.max(0.0001, x), y)), seg);
/** A Y, of two heavy chains and two light ones. */
export const antibody = () => mergeGeometries([new CapsuleGeometry(0.085, 0.42, 3, 7).translate(0, -0.27, 0), ...[-1, 1].flatMap((s) => [new CapsuleGeometry(0.085, 0.4, 3, 7).translate(0, 0.25, 0).rotateZ(s * 0.75), new CapsuleGeometry(0.06, 0.24, 3, 6).translate(s * 0.13, 0.33, 0).rotateZ(s * 0.75)])])!;
/** A rod with bristles. */
export const germ = () => { const g: BufferGeometry[] = [new CapsuleGeometry(0.34, 0.5, 4, 10)]; for (let i = 0; i < 16; i++) { const a = i * 2.4, y = -0.45 + (i / 15) * 0.9; g.push(new CylinderGeometry(0.012, 0.04, 0.34, 4).translate(0, 0.46, 0).rotateZ(-Math.PI / 2).rotateY(a).translate(0, y, 0)); } return mergeGeometries(g.map((k) => k.index ? k.toNonIndexed() : k))!; };
/** A leaf-shaped plate standing on its stalk, for gills. */
export function plate(wide: number, high: number, nx: number, ny: number) {
  const p: number[] = [], uv: number[] = [], ix: number[] = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, w = wide * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.8)) ** 0.6 * (1 - v * 0.25); p.push((u - 0.5) * w, v * high, 0.22 * Math.sin(u * Math.PI) * high * 0.3 * v); uv.push(u, v); if (i < nx && j < ny) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
